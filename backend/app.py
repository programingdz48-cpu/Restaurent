import base64
import io
import gzip
import logging
import os
import secrets
import socket
import sys
import uuid
from flask import Flask, request
from flask_cors import CORS
from PIL import Image, UnidentifiedImageError
from sqlalchemy import event, text

base_dir = os.path.dirname(os.path.abspath(__file__))
if base_dir not in sys.path:
    sys.path.insert(0, base_dir)

from models import db, User, Dish, Category, RestaurantTable, AppSetting
from routes import api_bp


def _load_or_create_secret_key():
    env_key = os.environ.get('RESTOFLOW_SECRET_KEY')
    if env_key:
        return env_key
    key_file = os.path.join(base_dir, '.secret_key')
    if os.path.exists(key_file):
        with open(key_file, 'r', encoding='utf-8') as f:
            key = f.read().strip()
            if key:
                return key
    key = secrets.token_hex(32)
    with open(key_file, 'w', encoding='utf-8') as f:
        f.write(key)
    return key


def create_app(test_config=None):
    flask_app = Flask(__name__)

    cors_env = os.environ.get('CORS_ORIGINS')
    if cors_env:
        origins = [o.strip() for o in cors_env.split(',') if o.strip()]
    else:
        origins = [
            r"http://localhost:\d+",
            r"http://127\.0\.0\.1:\d+",
            r"http://192\.168\.\d+\.\d+:\d+",
            r"http://10\.\d+\.\d+\.\d+:\d+"
        ]
    CORS(
        flask_app,
        supports_credentials=True,
        resources={r"/api/*": {"origins": origins}},
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    )

    db_path = os.path.join(base_dir, 'restoflow.db')
    upload_dir = os.path.join(base_dir, 'uploads')

    flask_app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
    flask_app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    flask_app.config['SECRET_KEY'] = _load_or_create_secret_key()
    flask_app.config['UPLOAD_FOLDER'] = upload_dir
    flask_app.config['MAX_CONTENT_LENGTH'] = 5 * 1024 * 1024  # 5 MB

    if test_config:
        flask_app.config.update(test_config)

    os.makedirs(flask_app.config['UPLOAD_FOLDER'], exist_ok=True)

    db.init_app(flask_app)
    flask_app.register_blueprint(api_bp)

    @flask_app.after_request
    def compress_response(response):
        accept_encoding = request.headers.get('Accept-Encoding', '')
        if (
            'gzip' not in accept_encoding.lower()
            or response.direct_passthrough
            or response.status_code < 200
            or response.status_code >= 300
            or 'Content-Encoding' in response.headers
            or not response.mimetype.startswith(('application/json', 'text/'))
        ):
            return response

        data = response.get_data()
        if len(data) < 512:
            return response

        compressed = gzip.compress(data, compresslevel=6)
        if len(compressed) >= len(data):
            return response

        response.set_data(compressed)
        response.headers['Content-Encoding'] = 'gzip'
        response.headers['Content-Length'] = len(compressed)
        vary = response.headers.get('Vary')
        response.headers['Vary'] = f"{vary}, Accept-Encoding" if vary else 'Accept-Encoding'
        return response

    with flask_app.app_context():
        @event.listens_for(db.engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        db.create_all()
        _run_schema_migrations()
        _ensure_sqlite_indexes()
        _migrate_plaintext_passwords()
        _migrate_base64_images(flask_app.config['UPLOAD_FOLDER'])
        _migrate_dish_image_extensions()
        if not flask_app.config.get('TESTING'):
            _ensure_default_users_and_menu()
            _ensure_default_settings_and_tables()

    return flask_app


def _run_schema_migrations():
    """Safely add any missing columns and repair legacy foreign keys on pre-existing SQLite databases."""
    alter_statements = [
        "ALTER TABLE categories ADD COLUMN station VARCHAR(20) DEFAULT NULL",
        "ALTER TABLE dishes ADD COLUMN station VARCHAR(20) DEFAULT NULL",
        "ALTER TABLE ingredients ADD COLUMN purchase_price REAL NOT NULL DEFAULT 0.0",
        "ALTER TABLE orders ADD COLUMN table_number INTEGER DEFAULT NULL",
        "ALTER TABLE orders ADD COLUMN phone VARCHAR(30) DEFAULT NULL",
        "ALTER TABLE orders ADD COLUMN address VARCHAR(255) DEFAULT NULL",
        "ALTER TABLE orders ADD COLUMN customer_name VARCHAR(100) DEFAULT NULL",
    ]
    for stmt in alter_statements:
        try:
            db.session.execute(text(stmt))
            db.session.commit()
        except Exception:
            db.session.rollback()

    _migrate_legacy_orders_fk()


def _migrate_legacy_orders_fk():
    """Rebuild legacy `orders` table if `orders.table_id` still references obsolete `tables(id)`."""
    row = db.session.execute(
        text("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'")
    ).fetchone()
    if not row or not row[0]:
        return

    ddl = row[0]
    if 'REFERENCES tables' not in ddl and 'REFERENCES "tables"' not in ddl:
        return

    db.session.commit()
    raw_conn = db.engine.raw_connection()
    try:
        cur = raw_conn.cursor()
        cur.execute("PRAGMA foreign_keys=OFF")
        cur.execute("BEGIN IMMEDIATE")
        cur.execute(
            """
            CREATE TABLE orders_new (
                id INTEGER NOT NULL,
                table_id INTEGER,
                table_number INTEGER,
                order_number VARCHAR(20) NOT NULL,
                status VARCHAR(20),
                order_type VARCHAR(20),
                phone VARCHAR(30),
                address VARCHAR(255),
                customer_name VARCHAR(100),
                total_amount FLOAT NOT NULL,
                tax FLOAT NOT NULL,
                discount FLOAT NOT NULL,
                payment_method VARCHAR(20),
                created_at DATETIME,
                PRIMARY KEY (id),
                FOREIGN KEY(table_id) REFERENCES restaurant_tables (id),
                UNIQUE (order_number)
            )
            """
        )
        cur.execute(
            """
            INSERT INTO orders_new (
                id, table_id, table_number, order_number, status, order_type,
                phone, address, customer_name, total_amount, tax, discount, payment_method, created_at
            )
            SELECT
                id,
                CASE WHEN table_id IN (SELECT id FROM restaurant_tables) THEN table_id ELSE NULL END,
                table_number, order_number, status, order_type,
                phone, address, customer_name, total_amount, tax, discount, payment_method, created_at
            FROM orders
            """
        )
        cur.execute("DROP TABLE orders")
        cur.execute("ALTER TABLE orders_new RENAME TO orders")
        cur.execute("COMMIT")
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()
    except Exception:
        try:
            raw_conn.rollback()
        except Exception:
            pass
        raise
    finally:
        raw_conn.close()


def _ensure_sqlite_indexes():
    """Ensure performance indexes exist on pre-existing SQLite databases."""
    statements = [
        "CREATE INDEX IF NOT EXISTS ix_dishes_category_id ON dishes (category_id)",
        "CREATE INDEX IF NOT EXISTS ix_recipes_dish_id ON recipes (dish_id)",
        "CREATE INDEX IF NOT EXISTS ix_recipes_ingredient_id ON recipes (ingredient_id)",
        "CREATE INDEX IF NOT EXISTS ix_orders_status ON orders (status)",
        "CREATE INDEX IF NOT EXISTS ix_orders_created_at ON orders (created_at)",
        "CREATE INDEX IF NOT EXISTS ix_orders_status_created_at ON orders (status, created_at)",
        "CREATE INDEX IF NOT EXISTS ix_order_items_order_id ON order_items (order_id)",
        "CREATE INDEX IF NOT EXISTS ix_order_items_dish_id ON order_items (dish_id)",
        "CREATE INDEX IF NOT EXISTS ix_inventory_logs_ingredient_id ON inventory_logs (ingredient_id)",
        "CREATE INDEX IF NOT EXISTS ix_inventory_logs_created_at ON inventory_logs (created_at)",
    ]
    for stmt in statements:
        db.session.execute(text(stmt))
    db.session.commit()


def _migrate_plaintext_passwords():
    """Upgrade any legacy plaintext user passwords in SQLite to salted hashes."""
    users = User.query.all()
    changed = False
    for user in users:
        if not user.is_password_hashed():
            user.set_password(user.password)
            changed = True
    if changed:
        db.session.commit()


def _migrate_base64_images(upload_dir):
    """Extract legacy Base64 data URLs from dishes.image_url into optimized WebP files."""
    dishes = Dish.query.filter(Dish.image_url.like('data:image/%')).all()
    changed = False
    for dish in dishes:
        try:
            _, b64_data = dish.image_url.split(',', 1)
            raw_bytes = base64.b64decode(b64_data)
            img = Image.open(io.BytesIO(raw_bytes))
            if img.mode not in ('RGB', 'RGBA'):
                img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
            img.thumbnail((800, 800), Image.Resampling.LANCZOS)
            filename = f"{uuid.uuid4().hex}.webp"
            save_path = os.path.join(upload_dir, filename)
            img.save(save_path, format='WEBP', quality=82, method=6)
            dish.image_url = f'/api/uploads/{filename}'
            changed = True
        except (ValueError, UnidentifiedImageError, OSError):
            continue
    if changed:
        db.session.commit()


def _migrate_dish_image_extensions():
    """Update legacy seeded PNG image paths in dishes to compressed WebP paths."""
    legacy_map = {
        '/images/beef_steak.png': '/images/beef_steak.webp',
        '/images/garden_salad.png': '/images/garden_salad.webp',
        '/images/jalapeno_pizza.png': '/images/jalapeno_pizza.webp',
        '/images/chicken_chow_mein.png': '/images/chicken_chow_mein.webp',
        '/images/mix_fruits.png': '/images/mix_fruits.webp',
    }
    dishes = Dish.query.filter(Dish.image_url.in_(list(legacy_map.keys()))).all()
    if dishes:
        for dish in dishes:
            dish.image_url = legacy_map[dish.image_url]
        db.session.commit()


def _ensure_default_users_and_menu():
    """Seed starter users, categories, and sample dishes if database is completely empty."""
    if User.query.count() > 0:
        return

    starter_users = [
        ('manager', 'Manager', 'Sakib Mahamud'),
        ('cashier', 'Cashier', 'John Cashier'),
        ('chef', 'Chef', 'Chef Pierre'),
    ]
    for uname, role, full_name in starter_users:
        u = User(username=uname, role=role, name=full_name)
        u.set_password('123')
        db.session.add(u)

    if Category.query.count() == 0:
        cat_defs = [
            ('Steak', 'ستيك', 'Steak', 'kitchen'),
            ('Salad', 'سلطة', 'Salade', 'kitchen'),
            ('Pizza', 'بيتزا', 'Pizza', 'kitchen'),
            ('Noodle', 'نودلز', 'Nouilles', 'kitchen'),
            ('Fruits', 'فواكه', 'Fruits', 'bar'),
            ('Drinks', 'مشروبات', 'Boissons', 'bar'),
            ('Pasta', 'باستا', 'Pâtes', 'kitchen'),
        ]
        cats = {}
        for en, ar, fr, st in cat_defs:
            cat = Category(name_en=en, name_ar=ar, name_fr=fr, station=st)
            db.session.add(cat)
            cats[en] = cat
        db.session.flush()

        if Dish.query.count() == 0:
            starter_dishes = [
                ('Beef Steak', 'ستيك لحم بقر', 'Steak de Bœuf', 62.00, '/images/beef_steak.webp', cats['Steak'].id),
                ('Fresh Garden Salad', 'سلطة الحديقة الطازجة', 'Salade Verte du Jardin', 24.99, '/images/garden_salad.webp', cats['Salad'].id),
                ('Jalapeno Pizza 12"', 'بيتزا هالبينو ١٢ بوصة', 'Pizza Jalapeno 12"', 28.00, '/images/jalapeno_pizza.webp', cats['Pizza'].id),
                ('Chicken Chow Mein', 'تشاو مين دجاج', 'Chow Mein au Poulet', 22.00, '/images/chicken_chow_mein.webp', cats['Noodle'].id),
                ('Mix Fruits', 'فواكه مشكلة', 'Salade de Fruits Mixte', 19.00, '/images/mix_fruits.webp', cats['Fruits'].id),
            ]
            for en, ar, fr, price, img, cat_id in starter_dishes:
                db.session.add(Dish(
                    name_en=en, name_ar=ar, name_fr=fr,
                    price=price, image_url=img, category_id=cat_id
                ))

    db.session.commit()


def _ensure_default_settings_and_tables():
    """Ensure default tables, bar stations, and printer settings exist without overwriting user data."""
    if RestaurantTable.query.count() == 0:
        for num, cap in [(1, 4), (2, 2), (3, 6), (4, 4), (5, 2), (6, 8), (7, 4), (8, 4)]:
            db.session.add(RestaurantTable(table_number=num, capacity=cap, status='Available'))
        db.session.commit()

    # Backfill NULL stations cleanly (Drinks/Fruits -> bar, others -> kitchen)
    unset_cats = Category.query.filter(
        (Category.station.is_(None)) | (Category.station == '')
    ).all()
    if unset_cats:
        for cat in unset_cats:
            if (cat.name_en in ('Drinks', 'Fruits')) or (cat.name_ar in ('مشروبات', 'فواكه')):
                cat.station = 'bar'
            else:
                cat.station = 'kitchen'
        db.session.commit()

    defaults = {
        'kitchen_printer_ip': '192.168.123.100',
        'kitchen_printer_port': '9100',
        'kitchen_printer_enabled': 'true',
        'firebase_sync_enabled': 'false',
        'firebase_db_url': '',
        'firebase_auth_token': '',
        'firebase_branch_id': 'main',
    }
    for k, v in defaults.items():
        if AppSetting.get_val(k) is None:
            AppSetting.set_val(k, v)


def _is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.25)
        return s.connect_ex(('127.0.0.1', port)) == 0


app = create_app()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', os.environ.get('RESTOFLOW_PORT', '5000')))
    debug_mode = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'

    if not debug_mode and _is_port_in_use(port):
        print(
            f"[ERROR] Port {port} is already in use by another process (e.g. another backend or restoflow-server.exe).",
            flush=True
        )
        sys.exit(1)

    if debug_mode:
        app.run(host='0.0.0.0', port=port, debug=True, threaded=True)
    else:
        try:
            from waitress import create_server
            logging.basicConfig(level=logging.INFO, format='[%(levelname)s] %(message)s')
            logging.getLogger('waitress').setLevel(logging.INFO)
            server = create_server(app, host='0.0.0.0', port=port, threads=8)
            print(f"[READY] RestoFlow API running with Waitress (8 threads)", flush=True)
            print(f"  Local:   http://127.0.0.1:{port}/api", flush=True)
            print(f"  Bind:    http://0.0.0.0:{port}/api", flush=True)
            server.run()
        except ImportError:
            print(f"[READY] RestoFlow API running with Flask server on http://127.0.0.1:{port}/api", flush=True)
            app.run(host='0.0.0.0', port=port, debug=False, threaded=True)
        except OSError as exc:
            print(f"[ERROR] Failed to bind port {port}: {exc}", flush=True)
            sys.exit(1)
