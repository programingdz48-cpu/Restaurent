from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()


def utc_now():
    return datetime.now(timezone.utc)


def format_utc_iso(dt):
    if not dt:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.astimezone(timezone.utc).isoformat()


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False)  # 'Manager', 'Cashier', 'Chef'
    name = db.Column(db.String(100), nullable=False)

    def set_password(self, raw_password):
        self.password = generate_password_hash(raw_password)

    def is_password_hashed(self):
        return isinstance(self.password, str) and (
            self.password.startswith('scrypt:') or self.password.startswith('pbkdf2:')
        )

    def check_password(self, raw_password):
        if not raw_password:
            return False
        if self.is_password_hashed():
            return check_password_hash(self.password, raw_password)
        return self.password == raw_password

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'role': self.role,
            'name': self.name
        }


class Category(db.Model):
    __tablename__ = 'categories'
    id = db.Column(db.Integer, primary_key=True)
    name_en = db.Column(db.String(50), nullable=False)
    name_ar = db.Column(db.String(50), nullable=False)
    name_fr = db.Column(db.String(50), nullable=False)
    station = db.Column(db.String(20), default='kitchen')  # 'kitchen' | 'bar'

    dishes = db.relationship('Dish', backref='category', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'name_en': self.name_en,
            'name_ar': self.name_ar,
            'name_fr': self.name_fr,
            'station': self.station or 'kitchen'
        }


class Dish(db.Model):
    __tablename__ = 'dishes'
    id = db.Column(db.Integer, primary_key=True)
    name_en = db.Column(db.String(100), nullable=False)
    name_ar = db.Column(db.String(100), nullable=False)
    name_fr = db.Column(db.String(100), nullable=False)
    price = db.Column(db.Float, nullable=False)
    image_url = db.Column(db.Text, nullable=True)
    is_available = db.Column(db.Boolean, default=True)
    category_id = db.Column(db.Integer, db.ForeignKey('categories.id'), nullable=False, index=True)
    station = db.Column(db.String(20), nullable=True)  # None inherits category.station

    recipes = db.relationship('Recipe', backref='dish', lazy=True, cascade="all, delete-orphan")

    def effective_station(self):
        return self.station or (self.category.station if self.category and self.category.station else 'kitchen')

    def to_dict(self):
        return {
            'id': self.id,
            'name_en': self.name_en,
            'name_ar': self.name_ar,
            'name_fr': self.name_fr,
            'price': self.price,
            'image_url': self.image_url,
            'is_available': self.is_available,
            'category_id': self.category_id,
            'station': self.effective_station(),
            'ingredients': [r.to_dict() for r in self.recipes]
        }


class Ingredient(db.Model):
    __tablename__ = 'ingredients'
    id = db.Column(db.Integer, primary_key=True)
    name_en = db.Column(db.String(100), nullable=False)
    name_ar = db.Column(db.String(100), nullable=False)
    name_fr = db.Column(db.String(100), nullable=False)
    stock = db.Column(db.Float, nullable=False, default=0.0)
    unit = db.Column(db.String(20), nullable=False)
    min_threshold = db.Column(db.Float, nullable=False, default=10.0)
    purchase_price = db.Column(db.Float, nullable=False, default=0.0)

    def to_dict(self):
        stock_rounded = round(float(self.stock or 0), 2)
        min_rounded = round(float(self.min_threshold or 0), 2)
        price_rounded = round(float(self.purchase_price or 0), 2)
        return {
            'id': self.id,
            'name_en': self.name_en,
            'name_ar': self.name_ar,
            'name_fr': self.name_fr,
            'stock': stock_rounded,
            'unit': self.unit,
            'min_threshold': min_rounded,
            'purchase_price': price_rounded,
            'is_low_stock': 0 < stock_rounded <= min_rounded,
            'is_out_of_stock': stock_rounded <= 0
        }


class Recipe(db.Model):
    __tablename__ = 'recipes'
    id = db.Column(db.Integer, primary_key=True)
    dish_id = db.Column(db.Integer, db.ForeignKey('dishes.id'), nullable=False, index=True)
    ingredient_id = db.Column(db.Integer, db.ForeignKey('ingredients.id'), nullable=False, index=True)
    quantity = db.Column(db.Float, nullable=False)

    ingredient = db.relationship('Ingredient')

    def to_dict(self):
        return {
            'ingredient_id': self.ingredient_id,
            'name_en': self.ingredient.name_en if self.ingredient else '',
            'name_ar': self.ingredient.name_ar if self.ingredient else '',
            'name_fr': self.ingredient.name_fr if self.ingredient else '',
            'quantity': self.quantity,
            'unit': self.ingredient.unit if self.ingredient else ''
        }


class Order(db.Model):
    __tablename__ = 'orders'
    __table_args__ = (
        db.Index('ix_orders_status_created_at', 'status', 'created_at'),
    )
    id = db.Column(db.Integer, primary_key=True)
    table_id = db.Column(db.Integer, db.ForeignKey('restaurant_tables.id'), nullable=True)
    table_number = db.Column(db.Integer, nullable=True)
    order_number = db.Column(db.String(20), unique=True, nullable=False)
    status = db.Column(db.String(20), default='Pending', index=True)
    order_type = db.Column(db.String(20), default='Dine in')  # 'Dine in', 'Take away', 'Delivery'
    phone = db.Column(db.String(30), nullable=True)
    address = db.Column(db.String(255), nullable=True)
    customer_name = db.Column(db.String(100), nullable=True)
    total_amount = db.Column(db.Float, nullable=False, default=0.0)
    tax = db.Column(db.Float, nullable=False, default=0.0)
    discount = db.Column(db.Float, nullable=False, default=0.0)
    payment_method = db.Column(db.String(20), nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now, index=True)

    items = db.relationship('OrderItem', backref='order', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'table_id': self.table_id,
            'table_number': self.table_number,
            'order_number': self.order_number,
            'status': self.status,
            'order_type': self.order_type,
            'phone': self.phone,
            'address': self.address,
            'customer_name': self.customer_name,
            'total_amount': self.total_amount,
            'tax': self.tax,
            'discount': self.discount,
            'payment_method': self.payment_method,
            'created_at': format_utc_iso(self.created_at),
            'items': [item.to_dict() for item in self.items]
        }


class OrderItem(db.Model):
    __tablename__ = 'order_items'
    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey('orders.id'), nullable=False, index=True)
    dish_id = db.Column(db.Integer, db.ForeignKey('dishes.id'), nullable=False, index=True)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    price = db.Column(db.Float, nullable=False)

    dish = db.relationship('Dish')

    def to_dict(self):
        return {
            'id': self.id,
            'dish_id': self.dish_id,
            'dish_name_en': self.dish.name_en if self.dish else '',
            'dish_name_ar': self.dish.name_ar if self.dish else '',
            'dish_name_fr': self.dish.name_fr if self.dish else '',
            'dish_image': self.dish.image_url if self.dish else '',
            'station': self.dish.effective_station() if self.dish else 'kitchen',
            'ingredients': [r.to_dict() for r in self.dish.recipes] if self.dish else [],
            'quantity': self.quantity,
            'price': self.price
        }


class InventoryLog(db.Model):
    __tablename__ = 'inventory_logs'
    id = db.Column(db.Integer, primary_key=True)
    ingredient_id = db.Column(db.Integer, db.ForeignKey('ingredients.id'), nullable=False, index=True)
    quantity_changed = db.Column(db.Float, nullable=False)
    action = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now, index=True)

    ingredient = db.relationship('Ingredient')

    def to_dict(self):
        return {
            'id': self.id,
            'ingredient_id': self.ingredient_id,
            'ingredient_name_en': self.ingredient.name_en if self.ingredient else '',
            'ingredient_name_ar': self.ingredient.name_ar if self.ingredient else '',
            'ingredient_name_fr': self.ingredient.name_fr if self.ingredient else '',
            'quantity_changed': self.quantity_changed,
            'action': self.action,
            'created_at': format_utc_iso(self.created_at)
        }


class RestaurantTable(db.Model):
    __tablename__ = 'restaurant_tables'
    id = db.Column(db.Integer, primary_key=True)
    table_number = db.Column(db.Integer, unique=True, nullable=False)
    capacity = db.Column(db.Integer, default=4)
    status = db.Column(db.String(20), default='Available')  # 'Available', 'Occupied', 'Served', 'Cleaning'
    current_order_id = db.Column(db.Integer, db.ForeignKey('orders.id'), nullable=True)

    current_order = db.relationship('Order', foreign_keys=[current_order_id])

    def to_dict(self):
        return {
            'id': self.id,
            'table_number': self.table_number,
            'capacity': self.capacity,
            'status': self.status,
            'current_order_id': self.current_order_id,
            'current_order': self.current_order.to_dict() if self.current_order else None
        }


class AppSetting(db.Model):
    __tablename__ = 'app_settings'
    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(50), unique=True, nullable=False)
    value = db.Column(db.Text, nullable=True)

    @classmethod
    def get_val(cls, key, default=None):
        item = cls.query.filter_by(key=key).first()
        return item.value if item and item.value is not None else default

    @classmethod
    def set_val(cls, key, value):
        if isinstance(value, bool):
            norm_val = 'true' if value else 'false'
        else:
            norm_val = str(value)
        item = cls.query.filter_by(key=key).first()
        if item:
            item.value = norm_val
        else:
            item = cls(key=key, value=norm_val)
            db.session.add(item)
        db.session.commit()
        return item

    def to_dict(self):
        return {
            'key': self.key,
            'value': self.value
        }
