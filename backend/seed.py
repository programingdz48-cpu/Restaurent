import os
import sys

_base_dir = os.path.dirname(os.path.abspath(__file__))
if _base_dir not in sys.path:
    sys.path.insert(0, _base_dir)

from app import app, _ensure_sqlite_indexes
from models import db, User, Category, Dish, Order, OrderItem, RestaurantTable, AppSetting


def seed_database():
    print("Seeding database...")
    db.drop_all()
    db.create_all()
    _ensure_sqlite_indexes()

    # 1. Create Users with hashed passwords
    users = [
        User(username='manager', role='Manager', name='Sakib Mahamud'),
        User(username='cashier', role='Cashier', name='John Cashier'),
        User(username='chef', role='Chef', name='Chef Pierre')
    ]
    for u in users:
        u.set_password('123')
        db.session.add(u)

    # 2. Create Categories with station routing
    categories = {
        'Steak': Category(name_en='Steak', name_ar='ستيك', name_fr='Steak', station='kitchen'),
        'Salad': Category(name_en='Salad', name_ar='سلطة', name_fr='Salade', station='kitchen'),
        'Pizza': Category(name_en='Pizza', name_ar='بيتزا', name_fr='Pizza', station='kitchen'),
        'Noodle': Category(name_en='Noodle', name_ar='نودلز', name_fr='Nouilles', station='kitchen'),
        'Fruits': Category(name_en='Fruits', name_ar='فواكه', name_fr='Fruits', station='bar'),
        'Drinks': Category(name_en='Drinks', name_ar='مشروبات', name_fr='Boissons', station='bar'),
        'Pasta': Category(name_en='Pasta', name_ar='باستا', name_fr='Pâtes', station='kitchen')
    }
    for c in categories.values():
        db.session.add(c)
    db.session.commit()

    # 3. Create Dishes (compressed WebP)
    dishes = [
        Dish(name_en='Beef Steak', name_ar='ستيك لحم بقر', name_fr='Steak de Bœuf', price=62.00, image_url='/images/beef_steak.webp', category_id=categories['Steak'].id),
        Dish(name_en='Fresh Garden Salad', name_ar='سلطة الحديقة الطازجة', name_fr='Salade Verte du Jardin', price=24.99, image_url='/images/garden_salad.webp', category_id=categories['Salad'].id),
        Dish(name_en='Jalapeno Pizza 12"', name_ar='بيتزا هالبينو ١٢ بوصة', name_fr='Pizza Jalapeno 12"', price=28.00, image_url='/images/jalapeno_pizza.webp', category_id=categories['Pizza'].id),
        Dish(name_en='Chicken Chow Mein', name_ar='تشاو مين دجاج', name_fr='Chow Mein au Poulet', price=22.00, image_url='/images/chicken_chow_mein.webp', category_id=categories['Noodle'].id),
        Dish(name_en='Mix Fruits', name_ar='فواكه مشكلة', name_fr='Salade de Fruits Mixte', price=19.00, image_url='/images/mix_fruits.webp', category_id=categories['Fruits'].id)
    ]
    for d in dishes:
        db.session.add(d)
    db.session.commit()

    # 4. Create Tables
    for num, cap in [(1, 4), (2, 2), (3, 6), (4, 4), (5, 2), (6, 8), (7, 4), (8, 4)]:
        db.session.add(RestaurantTable(table_number=num, capacity=cap, status='Available'))

    # 5. Default Printer Settings
    AppSetting.set_val('kitchen_printer_ip', '192.168.123.100')
    AppSetting.set_val('kitchen_printer_port', '9100')
    AppSetting.set_val('kitchen_printer_enabled', 'true')

    # 6. Demo Orders
    order_01 = Order(
        order_number='F0951',
        status='Preparing',
        order_type='Dine in',
        total_amount=81.99,
        tax=0.00,
        discount=5.00,
        payment_method=None
    )
    db.session.add(order_01)
    db.session.flush()
    db.session.add(OrderItem(order_id=order_01.id, dish_id=dishes[0].id, quantity=1, price=62.00))
    db.session.add(OrderItem(order_id=order_01.id, dish_id=dishes[1].id, quantity=1, price=24.99))

    order_02 = Order(
        order_number='F0952',
        status='Pending',
        order_type='Take away',
        total_amount=50.00,
        tax=0.00,
        discount=0.00,
        payment_method=None
    )
    db.session.add(order_02)
    db.session.flush()
    db.session.add(OrderItem(order_id=order_02.id, dish_id=dishes[2].id, quantity=1, price=28.00))
    db.session.add(OrderItem(order_id=order_02.id, dish_id=dishes[3].id, quantity=1, price=22.00))

    order_03 = Order(
        order_number='F0953',
        status='Served',
        order_type='Dine in',
        total_amount=111.98,
        tax=0.00,
        discount=0.00,
        payment_method='Cash'
    )
    db.session.add(order_03)
    db.session.flush()
    db.session.add(OrderItem(order_id=order_03.id, dish_id=dishes[0].id, quantity=1, price=62.00))
    db.session.add(OrderItem(order_id=order_03.id, dish_id=dishes[1].id, quantity=2, price=24.99))

    db.session.commit()
    print("Database seeded successfully!")


if __name__ == '__main__':
    with app.app_context():
        seed_database()
