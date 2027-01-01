import gzip
import io
import os
import shutil
import sys
import tempfile
import unittest
from PIL import Image

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import create_app, db
from models import User, Category, Dish, RestaurantTable
import routes


class RestoFlowApiTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()
        self.tmp_db = os.path.join(self.tmp_dir, 'test.db')
        self.upload_dir = os.path.join(self.tmp_dir, 'uploads')
        os.makedirs(self.upload_dir, exist_ok=True)

        routes._login_failures.clear()
        self.app = create_app({
            'SQLALCHEMY_DATABASE_URI': f'sqlite:///{self.tmp_db}',
            'UPLOAD_FOLDER': self.upload_dir,
            'TESTING': True,
        })

        with self.app.app_context():
            db.create_all()
            mgr = User(username='manager', role='Manager', name='Manager One')
            mgr.set_password('123')
            cas = User(username='cashier', role='Cashier', name='Cashier One')
            cas.set_password('123')
            chf = User(username='chef', role='Chef', name='Chef One')
            chf.set_password('123')
            db.session.add_all([mgr, cas, chf])

            cat = Category(name_en='Steak', name_ar='ستيك', name_fr='Steak', station='kitchen')
            cat_bar = Category(name_en='Drinks', name_ar='مشروبات', name_fr='Boissons', station='bar')
            db.session.add_all([cat, cat_bar])
            db.session.flush()

            d1 = Dish(
                name_en='Beef Steak',
                name_ar='ستيك لحم',
                name_fr='Steak de Boeuf',
                price=50.0,
                image_url='/images/beef_steak.webp',
                is_available=True,
                category_id=cat.id,
            )
            d2 = Dish(
                name_en='Sold Out Salad',
                name_ar='سلطة غير متاحة',
                name_fr='Salade Indisponible',
                price=20.0,
                image_url='/images/garden_salad.webp',
                is_available=False,
                category_id=cat.id,
            )
            d3 = Dish(
                name_en='Orange Juice',
                name_ar='عصير برتقال',
                name_fr="Jus d'Orange",
                price=15.0,
                image_url='/images/mix_fruits.webp',
                is_available=True,
                category_id=cat_bar.id,
            )
            db.session.add_all([d1, d2, d3])

            t1 = RestaurantTable(table_number=1, capacity=4, status='Available')
            db.session.add(t1)
            db.session.commit()

            self.dish_id = d1.id
            self.unavailable_dish_id = d2.id
            self.bar_dish_id = d3.id

        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def _login(self, username, password='123'):
        return self.client.post('/api/auth/login', json={'username': username, 'password': password})

    def test_requires_authentication(self):
        for path in [
            '/api/categories', '/api/dishes', '/api/orders', '/api/reports',
            '/api/users', '/api/ingredients', '/api/tables', '/api/settings',
            '/api/server-info', '/api/auth/me'
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 401, path)

    def test_httponly_cookie_login_me_logout(self):
        res = self._login('manager', '123')
        self.assertEqual(res.status_code, 200)
        set_cookie = res.headers.get('Set-Cookie', '')
        self.assertIn('restoflow_session=', set_cookie)
        self.assertIn('HttpOnly', set_cookie)

        me = self.client.get('/api/auth/me')
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.get_json()['user']['username'], 'manager')

        out = self.client.post('/api/auth/logout')
        self.assertEqual(out.status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)

    def test_login_rate_limiting(self):
        for _ in range(routes.LOGIN_RATE_LIMIT_MAX):
            r = self._login('manager', 'wrong')
            self.assertEqual(r.status_code, 401)
        blocked = self._login('manager', '123')
        self.assertEqual(blocked.status_code, 429)

    def test_rbac_permissions(self):
        self._login('cashier', '123')
        self.assertEqual(self.client.get('/api/reports').status_code, 403)
        self.assertEqual(self.client.get('/api/users').status_code, 403)
        self.assertEqual(self.client.get('/api/ingredients').status_code, 403)
        self.assertEqual(self.client.post('/api/dishes', json={'name_en': 'x'}).status_code, 403)
        self.assertEqual(self.client.post('/api/tables', json={'table_number': 9}).status_code, 403)

        self._login('chef', '123')
        self.assertEqual(
            self.client.post('/api/orders', json={'items': [{'dish_id': self.dish_id, 'quantity': 1}]}).status_code,
            403,
        )

    def test_users_crud_and_change_password(self):
        self._login('manager', '123')
        created = self.client.post(
            '/api/users',
            json={'username': 'waiter1', 'name': 'Ali', 'role': 'Cashier', 'password': 'abc'},
        )
        self.assertEqual(created.status_code, 201)
        uid = created.get_json()['id']

        updated = self.client.put(f'/api/users/{uid}', json={'name': 'Ali Updated', 'role': 'Chef'})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()['role'], 'Chef')

        me_id = self.client.get('/api/auth/me').get_json()['user']['id']
        self.assertEqual(self.client.delete(f'/api/users/{me_id}').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/users/{uid}').status_code, 200)

        ch = self.client.post('/api/auth/change-password', json={'current_password': '123', 'new_password': '456'})
        self.assertEqual(ch.status_code, 200)
        self.client.post('/api/auth/logout')
        self.assertEqual(self._login('manager', '456').status_code, 200)

    def test_order_server_recalculation_delivery_tables_and_kds_flow(self):
        self._login('cashier', '123')
        # Unavailable dish rejected
        bad = self.client.post(
            '/api/orders',
            json={'items': [{'dish_id': self.unavailable_dish_id, 'quantity': 1}]},
        )
        self.assertEqual(bad.status_code, 400)

        # Delivery without phone rejected
        bad_del = self.client.post(
            '/api/orders',
            json={'order_type': 'Delivery', 'items': [{'dish_id': self.dish_id, 'quantity': 1}]},
        )
        self.assertEqual(bad_del.status_code, 400)

        # Non-existent table_number rejected
        bad_tbl = self.client.post(
            '/api/orders',
            json={'order_type': 'Dine in', 'table_number': 9999, 'items': [{'dish_id': self.dish_id, 'quantity': 1}]},
        )
        self.assertEqual(bad_tbl.status_code, 400)

        # Tampered client total ignored (50 * 2 - 5 = 95.0), table 1 linked -> Occupied
        res = self.client.post(
            '/api/orders',
            json={
                'order_type': 'Dine in',
                'table_number': 1,
                'items': [
                    {'dish_id': self.dish_id, 'quantity': 2},
                    {'dish_id': self.bar_dish_id, 'quantity': 1},
                ],
                'discount': 5,
                'total_amount': 0.01,
                'payment_method': 'Card',
            },
        )
        self.assertEqual(res.status_code, 201)
        order = res.get_json()['order']
        self.assertEqual(order['tax'], 0.0)
        self.assertEqual(order['total_amount'], 110.0)  # (50*2 + 15) - 5 = 110
        self.assertEqual(order['table_number'], 1)
        stations = {i['dish_id']: i['station'] for i in order['items']}
        self.assertEqual(stations[self.dish_id], 'kitchen')
        self.assertEqual(stations[self.bar_dish_id], 'bar')

        # Table #1 became Occupied
        tbls = self.client.get('/api/tables').get_json()
        self.assertEqual(tbls[0]['status'], 'Occupied')

        # Chef updates status -> Served -> Table #1 becomes Served
        self._login('chef', '123')
        kds = self.client.get('/api/orders?status=Pending,Preparing,Ready&limit=200')
        self.assertEqual(kds.status_code, 200)
        self.assertEqual(len(kds.get_json()), 1)

        st = self.client.put(f"/api/orders/{order['id']}/status", json={'status': 'Served'})
        self.assertEqual(st.status_code, 200)

        tbls_after = self.client.get('/api/tables').get_json()
        self.assertEqual(tbls_after[0]['status'], 'Served')

    def test_inventory_recipes_stock_deduction_and_settings(self):
        self._login('manager', '123')
        # Create ingredient
        ing_res = self.client.post(
            '/api/ingredients',
            json={
                'name_en': 'Beef',
                'name_ar': 'لحم',
                'name_fr': 'Boeuf',
                'stock': 10.0,
                'unit': 'kg',
                'min_threshold': 2.0,
                'purchase_price': 1500.0,
            },
        )
        self.assertEqual(ing_res.status_code, 201)
        ing_id = ing_res.get_json()['id']

        # Link 0.5 kg per Beef Steak
        rec_res = self.client.post(
            f'/api/recipes/dish/{self.dish_id}',
            json={'ingredient_id': ing_id, 'quantity': 0.5},
        )
        self.assertEqual(rec_res.status_code, 200)

        # Place order for 3 steaks -> deducts 1.5 kg -> remaining 8.5 kg
        ord_res = self.client.post(
            '/api/orders',
            json={'order_type': 'Take away', 'items': [{'dish_id': self.dish_id, 'quantity': 3}]},
        )
        self.assertEqual(ord_res.status_code, 201)

        summary = self.client.get('/api/inventory/daily-summary').get_json()
        self.assertEqual(summary['ingredients'][0]['stock'], 8.5)
        self.assertEqual(summary['ingredients'][0]['used_today'], 1.5)
        self.assertEqual(summary['total_daily_cost'], 2250.0)

        ing_list = self.client.get('/api/ingredients?tz_offset=0')
        self.assertEqual(ing_list.status_code, 200)
        self.assertEqual(self.client.get('/api/ingredients?tz_offset=bad').status_code, 400)

        # Printer & Firebase settings save & validation
        set_res = self.client.post(
            '/api/settings',
            json={
                'kitchen_printer_ip': '192.168.1.55',
                'kitchen_printer_port': '9100',
                'kitchen_printer_enabled': False,
                'firebase_sync_enabled': False,
                'firebase_db_url': 'https://demo-restoflow-default-rtdb.firebaseio.com/',
                'firebase_branch_id': 'branch #1',
            },
        )
        self.assertEqual(set_res.status_code, 200)
        set_json = set_res.get_json()
        self.assertEqual(set_json['kitchen_printer_ip'], '192.168.1.55')
        self.assertEqual(set_json['kitchen_printer_enabled'], 'false')
        self.assertEqual(set_json['firebase_db_url'], 'https://demo-restoflow-default-rtdb.firebaseio.com')
        self.assertEqual(set_json['firebase_branch_id'], 'branch1')

        self.assertEqual(
            self.client.post('/api/settings', json={'firebase_db_url': 'not-a-url'}).status_code,
            400,
        )
        self.client.post('/api/settings', json={'firebase_db_url': ''})
        self.assertEqual(self.client.post('/api/firebase/sync-now', json={}).status_code, 400)

        # Deleting a dish linked to existing orders returns 409 instead of FK 500
        del_used_dish = self.client.delete(f'/api/dishes/{self.dish_id}')
        self.assertEqual(del_used_dish.status_code, 409)

        # Creating & deleting an extra table linked to an order works after clearing
        t_res = self.client.post('/api/tables', json={'table_number': 99, 'capacity': 4})
        self.assertEqual(t_res.status_code, 201)
        t99_id = t_res.get_json()['id']
        self.client.post('/api/orders', json={'order_type': 'Dine in', 'table_number': 99, 'items': [{'dish_id': self.dish_id, 'quantity': 1}]})
        self.assertEqual(self.client.delete(f'/api/tables/{t99_id}').status_code, 400)
        self.assertEqual(self.client.put(f'/api/tables/{t99_id}/status', json={'status': 'Available'}).status_code, 200)
        self.assertEqual(self.client.delete(f'/api/tables/{t99_id}').status_code, 200)

        # Server-info endpoint returns valid interfaces list, respects ?port=5173, excludes VirtualBox
        srv_res = self.client.get('/api/server-info?port=5173')
        self.assertEqual(srv_res.status_code, 200)
        srv_json = srv_res.get_json()
        self.assertTrue(len(srv_json['interfaces']) >= 1)
        self.assertTrue(srv_json['frontend_url'].endswith(':5173'))
        self.assertTrue(all(i['ip'] != '192.168.56.1' for i in srv_json['interfaces']))

    def test_reports_periods_image_upload_and_gzip(self):
        self._login('manager', '123')
        for p in ('today', 'week', 'month', 'all'):
            r = self.client.get(f'/api/reports?period={p}')
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.get_json()['period'], p)
        self.assertEqual(self.client.get('/api/reports?period=invalid').status_code, 400)
        self.assertEqual(self.client.get('/api/reports?month=2026-99').status_code, 400)

        # Create 12 dishes + order all 12 to confirm product_consumption returns > 10 items
        created_ids = []
        for i in range(12):
            d_res = self.client.post('/api/dishes', json={
                'name_en': f'Extra Dish {i}',
                'name_ar': f'طبق إضافي {i}',
                'name_fr': f'Plat Extra {i}',
                'price': 15.0 + i,
                'category_id': 1,
            })
            self.assertEqual(d_res.status_code, 201)
            created_ids.append(d_res.get_json()['id'])

        ord_items = [{'dish_id': did, 'quantity': 1} for did in created_ids]
        self.assertEqual(
            self.client.post('/api/orders', json={'order_type': 'Take away', 'items': ord_items}).status_code,
            201,
        )

        from datetime import datetime, timezone
        cur_month = datetime.now(timezone.utc).strftime('%Y-%m')
        rep = self.client.get(f'/api/reports?month={cur_month}&tz_offset=0')
        self.assertEqual(rep.status_code, 200)
        rep_json = rep.get_json()
        self.assertEqual(len(rep_json['best_sellers']), 10)
        self.assertEqual(len(rep_json['product_consumption']), 12)
        self.assertEqual(rep_json['summary']['total_items_sold'], 12)
        self.assertTrue(len(rep_json['daily_breakdown']) >= 1)
        self.assertEqual(rep_json['daily_breakdown'][0]['orders_count'], 1)
        self.assertEqual(rep_json['daily_breakdown'][0]['items_sold'], 12)

        inv_month = self.client.get(f'/api/inventory/daily-summary?month={cur_month}&tz_offset=0')
        self.assertEqual(inv_month.status_code, 200)
        self.assertEqual(inv_month.get_json()['period'], 'month')

        # Valid image upload -> WebP
        buf = io.BytesIO()
        Image.new('RGB', (120, 120), color='green').save(buf, format='PNG')
        buf.seek(0)
        up = self.client.post('/api/uploads', data={'file': (buf, 'dish.png')}, content_type='multipart/form-data')
        self.assertEqual(up.status_code, 201)
        self.assertTrue(up.get_json()['image_url'].endswith('.webp'))

        gz_res = self.client.get('/api/dishes', headers={'Accept-Encoding': 'gzip'})
        self.assertEqual(gz_res.status_code, 200)
        self.assertEqual(gz_res.headers.get('Content-Encoding'), 'gzip')
        self.assertGreater(len(gzip.decompress(gz_res.data)), len(gz_res.data))


if __name__ == '__main__':
    unittest.main()
