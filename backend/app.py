from flask import Flask
from flask_cors import CORS
import os
from models import db
from routes import api_bp

app = Flask(__name__)
# Enable CORS for frontend communication
CORS(app)

# SQLite database configuration
db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'restoflow.db')
app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = 'restoflow_secret_key_123'

db.init_app(app)

# Register API Blueprint
app.register_blueprint(api_bp)


def auto_seed_if_empty():
    """
    Safe auto-seed: only inserts data if tables are empty.
    NEVER drops or deletes existing data.
    This runs every time the backend starts to ensure default data exists.
    """
    from models import User, Category, Dish, RestaurantTable

    # ── 1. DEFAULT USERS ─────────────────────────────────────────────────────
    if User.query.count() == 0:
        default_users = [
            User(username='abdou',   password='abdou2026djilali', role='Manager',  name='Abdou'),
            User(username='cashier', password='123',              role='Cashier',  name='John Cashier'),
            User(username='chef',    password='123',              role='Chef',     name='Chef Pierre'),
        ]
        for u in default_users:
            db.session.add(u)
        db.session.commit()
        print("[OK] Auto-seeded 3 default users.")
    else:
        print(f"[--] Users already exist ({User.query.count()} users). Skipping user seed.")

    # ── 2. DEFAULT CATEGORIES ─────────────────────────────────────────────────
    if Category.query.count() == 0:
        default_categories = [
            Category(name_en='Steak',  name_ar='ستيك',     name_fr='Steak'),
            Category(name_en='Salad',  name_ar='سلطة',     name_fr='Salade'),
            Category(name_en='Pizza',  name_ar='بيتزا',    name_fr='Pizza'),
            Category(name_en='Noodle', name_ar='نودلز',    name_fr='Nouilles'),
            Category(name_en='Fruits', name_ar='فواكه',    name_fr='Fruits'),
            Category(name_en='Drinks', name_ar='مشروبات',  name_fr='Boissons'),
            Category(name_en='Pasta',  name_ar='باستا',    name_fr='Pâtes'),
        ]
        for c in default_categories:
            db.session.add(c)
        db.session.commit()
        print("[OK] Auto-seeded 7 default categories.")

    # ── 3. DEFAULT DISHES ────────────────────────────────────────────────────
    if Dish.query.count() == 0:
        cats = {c.name_en: c.id for c in Category.query.all()}
        default_dishes = [
            Dish(name_en='Beef Steak',         name_ar='ستيك لحم بقر',            name_fr='Steak de Bœuf',           price=62.00,  image_url='/images/beef_steak.png',       is_available=True, category_id=cats.get('Steak', 1)),
            Dish(name_en='Fresh Garden Salad', name_ar='سلطة الحديقة الطازجة',    name_fr='Salade Verte du Jardin',  price=24.99,  image_url='/images/garden_salad.png',     is_available=True, category_id=cats.get('Salad', 2)),
            Dish(name_en='Jalapeno Pizza 12"', name_ar='بيتزا هالبينو ١٢ بوصة',   name_fr='Pizza Jalapeno 12"',      price=28.00,  image_url='/images/jalapeno_pizza.png',   is_available=True, category_id=cats.get('Pizza', 3)),
            Dish(name_en='Chicken Chow Mein',  name_ar='تشاو مين دجاج',            name_fr='Chow Mein au Poulet',    price=22.00,  image_url='/images/chicken_chow_mein.png',is_available=True, category_id=cats.get('Noodle', 4)),
            Dish(name_en='Mix Fruits',         name_ar='فواكه مشكلة',              name_fr='Salade de Fruits Mixte', price=19.00,  image_url='/images/mix_fruits.png',       is_available=True, category_id=cats.get('Fruits', 5)),
        ]
        for d in default_dishes:
            db.session.add(d)
        db.session.commit()
        print("[OK] Auto-seeded 5 default dishes.")

    # ── 4. DEFAULT TABLES ────────────────────────────────────────────────────
    if RestaurantTable.query.count() == 0:
        default_tables = [
            RestaurantTable(table_number=1, capacity=4, status='Available'),
            RestaurantTable(table_number=2, capacity=2, status='Available'),
            RestaurantTable(table_number=3, capacity=6, status='Available'),
            RestaurantTable(table_number=4, capacity=4, status='Available'),
            RestaurantTable(table_number=5, capacity=2, status='Available'),
            RestaurantTable(table_number=6, capacity=8, status='Available'),
            RestaurantTable(table_number=7, capacity=4, status='Available'),
            RestaurantTable(table_number=8, capacity=4, status='Available'),
        ]
        for tbl in default_tables:
            db.session.add(tbl)
        db.session.commit()
        print("[OK] Auto-seeded 8 dining tables.")
    else:
        print(f"[--] Tables already exist ({RestaurantTable.query.count()} tables). Skipping table seed.")


def run_migrations():
    """Ensure new columns and initial printer settings exist safely."""
    from sqlalchemy import text
    from models import AppSetting

    try:
        db.session.execute(text("ALTER TABLE categories ADD COLUMN station VARCHAR(20) DEFAULT 'kitchen'"))
        db.session.commit()
    except Exception:
        db.session.rollback()

    try:
        db.session.execute(text("ALTER TABLE dishes ADD COLUMN station VARCHAR(20) DEFAULT NULL"))
        db.session.commit()
    except Exception:
        db.session.rollback()

    # Default drinks and fruits categories to 'bar'
    try:
        db.session.execute(text("UPDATE categories SET station = 'bar' WHERE LOWER(name_en) IN ('drinks', 'fruits') OR name_ar IN ('مشروبات', 'فواكه')"))
        db.session.commit()
    except Exception:
        db.session.rollback()

    # Ensure default printer settings exist
    try:
        if not AppSetting.get_val('kitchen_printer_ip'):
            AppSetting.set_val('kitchen_printer_ip', '192.168.123.100')
        if not AppSetting.get_val('kitchen_printer_port'):
            AppSetting.set_val('kitchen_printer_port', '9100')
        if not AppSetting.get_val('kitchen_printer_enabled'):
            AppSetting.set_val('kitchen_printer_enabled', 'true')
    except Exception as e:
        print(f"[WARN] AppSetting init: {e}")


if __name__ == '__main__':
    with app.app_context():
        # Create tables if they don't exist (safe — never drops existing data)
        db.create_all()
        run_migrations()
        # Auto-seed only if data is missing
        try:
            auto_seed_if_empty()
        except Exception as e:
            print(f"[WARN] Auto-seed warning: {e}")

    app.run(host='0.0.0.0', port=5000, debug=True)
