import subprocess
import json
import socket
import os
from flask import Blueprint, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from models import db, User, Category, Dish, Ingredient, Recipe, RestaurantTable, Order, OrderItem, InventoryLog, AppSetting
from printer_service import print_kitchen_async, test_kitchen_printer
from datetime import datetime, timedelta
from sqlalchemy import func
from sqlalchemy.orm import selectinload

api_bp = Blueprint('api', __name__, url_prefix='/api')

# ── STATIC IMAGES DIRECTORY ──────────────────────────────────────────────────
IMAGES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'frontend', 'public', 'images')
os.makedirs(IMAGES_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# ── IMAGE UPLOAD ENDPOINT ─────────────────────────────────────────────────────
@api_bp.route('/upload-image', methods=['POST'])
def upload_image():
    """Upload a dish image file and return its public URL path."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'Empty filename'}), 400

    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        # Ensure unique filename
        base, ext = os.path.splitext(filename)
        unique_name = f"{base}_{int(datetime.utcnow().timestamp())}{ext}"
        save_path = os.path.join(IMAGES_DIR, unique_name)
        file.save(save_path)
        return jsonify({'url': f'/images/{unique_name}', 'filename': unique_name}), 201

    return jsonify({'error': 'File type not allowed'}), 400


# ── PRINTER SIMULATION (DEV MODE) ─────────────────────────────────────────────
@api_bp.route('/print/thermal', methods=['POST'])
def print_thermal():
    """
    Simulate sending a receipt to the Thermal (customer) printer.
    In production: replace body with ESC/POS commands to your printer.
    In dev mode: logs receipt content and returns success.
    """
    data = request.json or {}
    order_number = data.get('order_number', 'N/A')
    items = data.get('items', [])
    total = data.get('total', 0)
    payment = data.get('payment_method', 'Cash')
    order_type = data.get('order_type', 'Dine in')

    # DEV: Print to server console (simulates thermal print)
    print("\n" + "="*40)
    print(f"🧾 THERMAL RECEIPT — {order_number}")
    print("="*40)
    print(f"Type: {order_type}  |  Payment: {payment}")
    print("-"*40)
    for item in items:
        print(f"  {item.get('quantity', 1)}x {item.get('name', '?'):<25} {item.get('subtotal', 0):.2f}")
    print("-"*40)
    print(f"  TOTAL: {total:.2f}")
    print("="*40 + "\n")

    return jsonify({
        'success': True,
        'printer': 'thermal',
        'mode': 'simulation',
        'order_number': order_number,
        'message': f'Receipt printed (simulated) for order {order_number}'
    })


@api_bp.route('/print/kitchen', methods=['POST'])
def print_kitchen():
    """
    Simulate sending a kitchen ticket to the Kitchen printer.
    In production: replace body with ESC/POS commands to your kitchen printer.
    In dev mode: logs kitchen ticket and returns success.
    """
    data = request.json or {}
    order_number = data.get('order_number', 'N/A')
    table_number = data.get('table_number')
    items = data.get('items', [])
    order_type = data.get('order_type', 'Dine in')
    notes = data.get('notes', '')

    # DEV: Print to server console (simulates kitchen ticket print)
    print("\n" + "="*40)
    print(f"👨‍🍳 KITCHEN TICKET — {order_number}")
    print("="*40)
    if table_number:
        print(f"  TABLE: #{table_number}")
    print(f"  TYPE:  {order_type}")
    if notes:
        print(f"  NOTE:  {notes}")
    print("-"*40)
    for item in items:
        print(f"  [{item.get('quantity', 1)}x] {item.get('name', '?')}")
    print("="*40 + "\n")

    return jsonify({
        'success': True,
        'printer': 'kitchen',
        'mode': 'simulation',
        'order_number': order_number,
        'message': f'Kitchen ticket printed (simulated) for order {order_number}'
    })

@api_bp.route('/server-info', methods=['GET'])
def get_server_info():
    interfaces = []
    try:
        cmd = ['powershell', '-Command', 'Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias, IPAddress | ConvertTo-Json']
        output = subprocess.check_output(cmd, text=True, timeout=4)
        data = json.loads(output)
        if isinstance(data, dict):
            data = [data]
        
        seen_ips = set()
        for item in data:
            alias = item.get('InterfaceAlias', '')
            ip = item.get('IPAddress', '')
            if not ip or ip.startswith('127.') or ip.startswith('169.254.') or ip in seen_ips:
                continue
            seen_ips.add(ip)

            alias_lower = alias.lower()
            # Wi-Fi adapter = connected to a Wi-Fi router
            if 'wi-fi' in alias_lower or 'wifi' in alias_lower:
                net_type = 'wifi'
                label_ar = 'شبكة الواي فاي (Wi-Fi)'
                label_en = 'Wi-Fi Network'
                label_fr = 'Réseau Wi-Fi'
            # Local Area Connection / Ethernet = likely phone hotspot (e.g. 192.168.137.x)
            elif 'local' in alias_lower or 'ethernet' in alias_lower or 'réseau' in alias_lower or 'reseau' in alias_lower:
                net_type = 'hotspot'
                label_ar = 'نقطة الاتصال (هوتسبوت الهاتف)'
                label_en = 'Mobile Hotspot Network'
                label_fr = 'Point d\'accès Mobile (Hotspot)'
            else:
                net_type = 'lan'
                label_ar = f'شبكة ({alias})'
                label_en = f'Network ({alias})'
                label_fr = f'Réseau ({alias})'

            interfaces.append({
                'type': net_type,
                'alias': alias,
                'ip': ip,
                'label_ar': label_ar,
                'label_en': label_en,
                'label_fr': label_fr,
                'url': f"http://{ip}:5173"
            })
    except Exception as e:
        print("Error detecting network interfaces:", e)

    # Fallback if empty
    if not interfaces:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            s.close()
            interfaces.append({
                'type': 'wifi',
                'alias': 'Wi-Fi',
                'ip': ip,
                'label_ar': 'شبكة الواي فاي (Wi-Fi)',
                'label_en': 'Wi-Fi Network',
                'label_fr': 'Réseau Wi-Fi',
                'url': f"http://{ip}:5173"
            })
        except Exception:
            interfaces.append({
                'type': 'wifi',
                'alias': 'Localhost',
                'ip': '127.0.0.1',
                'label_ar': 'Localhost',
                'label_en': 'Localhost',
                'label_fr': 'Localhost',
                'url': 'http://localhost:5173'
            })

    # Primary URL for backward compatibility
    primary_url = interfaces[0]['url'] if interfaces else 'http://localhost:5173'
    
    return jsonify({
        'interfaces': interfaces,
        'frontend_url': primary_url
    })

# --- AUTHENTICATION ---
@api_bp.route('/auth/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()

    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400

    user = User.query.filter_by(username=username, password=password).first()
    if not user:
        return jsonify({'error': 'Invalid username or password'}), 401
    
    return jsonify(user.to_dict())


@api_bp.route('/auth/change-password', methods=['PUT'])
def change_password():
    """Allow a user to change their own password (requires current password)."""
    data = request.json or {}
    username = data.get('username', '').strip()
    current_password = data.get('current_password', '').strip()
    new_password = data.get('new_password', '').strip()

    if not all([username, current_password, new_password]):
        return jsonify({'error': 'username, current_password, and new_password are required'}), 400

    if len(new_password) < 4:
        return jsonify({'error': 'New password must be at least 4 characters'}), 400

    user = User.query.filter_by(username=username, password=current_password).first()
    if not user:
        return jsonify({'error': 'Invalid username or current password'}), 401

    user.password = new_password
    db.session.commit()
    return jsonify({'success': True, 'message': 'Password changed successfully'})


@api_bp.route('/auth/users', methods=['GET'])
def get_users():
    """List all users (for manager dashboard — passwords are not returned)."""
    users = User.query.all()
    return jsonify([u.to_dict() for u in users])


# --- CATEGORIES MANAGEMENT ---
@api_bp.route('/categories', methods=['GET'])
def get_categories():
    categories = Category.query.all()
    return jsonify([c.to_dict() for c in categories])

@api_bp.route('/categories', methods=['POST'])
def create_category():
    data = request.json or {}
    name_en = data.get('name_en')
    name_ar = data.get('name_ar')
    name_fr = data.get('name_fr')
    station = data.get('station', 'kitchen')

    if not all([name_en, name_ar, name_fr]):
        return jsonify({'error': 'Category name in 3 languages required'}), 400

    category = Category(
        name_en=name_en,
        name_ar=name_ar,
        name_fr=name_fr,
        station=station
    )
    db.session.add(category)
    db.session.commit()

    return jsonify(category.to_dict()), 201

@api_bp.route('/categories/<int:category_id>', methods=['PUT'])
def update_category(category_id):
    category = Category.query.get_or_404(category_id)
    data = request.json or {}
    if 'name_en' in data: category.name_en = data['name_en']
    if 'name_ar' in data: category.name_ar = data['name_ar']
    if 'name_fr' in data: category.name_fr = data['name_fr']
    if 'station' in data: category.station = data['station']
    db.session.commit()
    return jsonify(category.to_dict())

# --- MENU MANAGEMENT (CRUD) ---
@api_bp.route('/dishes', methods=['GET'])
def get_dishes():
    dishes = Dish.query.all()
    return jsonify([d.to_dict() for d in dishes])

@api_bp.route('/dishes', methods=['POST'])
def create_dish():
    data = request.json or {}
    name_en = data.get('name_en')
    name_ar = data.get('name_ar')
    name_fr = data.get('name_fr')
    price = data.get('price')
    image_url = data.get('image_url')
    category_id = data.get('category_id')
    station = data.get('station')

    if not all([name_en, name_ar, name_fr, price, category_id]):
        return jsonify({'error': 'Missing required fields'}), 400

    dish = Dish(
        name_en=name_en,
        name_ar=name_ar,
        name_fr=name_fr,
        price=float(price),
        image_url=image_url or '/images/beef_steak.png',
        is_available=True,
        category_id=int(category_id),
        station=station
    )
    db.session.add(dish)
    db.session.commit()

    return jsonify(dish.to_dict()), 201

@api_bp.route('/dishes/<int:dish_id>', methods=['PUT'])
def update_dish(dish_id):
    dish = Dish.query.get_or_404(dish_id)
    data = request.json or {}

    if 'name_en' in data: dish.name_en = data['name_en']
    if 'name_ar' in data: dish.name_ar = data['name_ar']
    if 'name_fr' in data: dish.name_fr = data['name_fr']
    if 'price' in data: dish.price = float(data['price'])
    if 'image_url' in data: dish.image_url = data['image_url']
    if 'category_id' in data: dish.category_id = int(data['category_id'])
    if 'is_available' in data: dish.is_available = bool(data['is_available'])
    if 'station' in data: dish.station = data['station']

    db.session.commit()
    return jsonify(dish.to_dict())

@api_bp.route('/dishes/<int:dish_id>', methods=['DELETE'])
def delete_dish(dish_id):
    dish = Dish.query.get_or_404(dish_id)
    db.session.delete(dish)
    db.session.commit()
    return jsonify({'success': True})


# --- ORDER MANAGEMENT ---
@api_bp.route('/orders', methods=['GET'])
def get_orders():
    status = request.args.get('status')
    active_only = request.args.get('active_only')
    limit = request.args.get('limit', type=int)

    query = Order.query.options(
        selectinload(Order.items).selectinload(OrderItem.dish)
    ).order_by(Order.created_at.desc())

    if status:
        query = query.filter_by(status=status)
    elif active_only == 'true':
        query = query.filter(Order.status.in_(['Pending', 'Preparing', 'Ready']))

    if limit:
        query = query.limit(limit)
    else:
        # Default safety limit so queries don't fetch tens of thousands of records
        query = query.limit(300)

    orders = query.all()
    return jsonify([o.to_dict() for o in orders])

@api_bp.route('/orders', methods=['POST'])
def create_order():
    data = request.json or {}
    order_type = data.get('order_type', 'Dine in')
    items = data.get('items', [])
    discount = float(data.get('discount', 0.0))
    tax = float(data.get('tax', 0.0))
    total_amount = float(data.get('total_amount', 0.0))
    payment_method = data.get('payment_method')

    phone = data.get('phone')
    address = data.get('address')
    customer_name = data.get('customer_name')
    table_number = data.get('table_number')

    if order_type == 'Delivery' and not phone:
        return jsonify({'error': 'Customer phone number is required for Delivery orders'}), 400

    order_number = f"F{int(datetime.utcnow().timestamp()) % 100000:05d}"
    
    new_order = Order(
        order_number=order_number,
        status='Pending',  # Always start as Pending so the chef sees it on KDS
        order_type=order_type,
        table_number=int(table_number) if table_number else None,
        phone=phone,
        address=address,
        customer_name=customer_name,
        total_amount=total_amount,
        tax=tax,
        discount=discount,
        payment_method=payment_method
    )
    db.session.add(new_order)
    db.session.commit()

    for item in items:
        dish_id = item.get('dish_id')
        qty = int(item.get('quantity', 1))
        
        dish = Dish.query.get(dish_id)
        if not dish:
            continue

        order_item = OrderItem(
            order_id=new_order.id,
            dish_id=dish_id,
            quantity=qty,
            price=dish.price
        )
        db.session.add(order_item)

        # Deduct ingredient stock according to recipe
        for recipe in dish.recipes:
            if recipe.ingredient:
                consumed = round(float(recipe.quantity * qty), 2)
                recipe.ingredient.stock = round(max(0.0, float(recipe.ingredient.stock) - consumed), 2)
                log = InventoryLog(
                    ingredient_id=recipe.ingredient_id,
                    quantity_changed=-consumed,
                    action=f"Order #{new_order.order_number}"
                )
                db.session.add(log)

    # Automatically link order to table if table_number provided
    if new_order.table_number:
        tbl = RestaurantTable.query.filter_by(table_number=new_order.table_number).first()
        if tbl:
            tbl.status = 'Occupied'
            tbl.current_order_id = new_order.id

    db.session.commit()

    # ── TICKET ROUTING: Send kitchen items to kitchen LAN printer ──────────
    try:
        enabled = AppSetting.get_val('kitchen_printer_enabled', 'true') == 'true'
        if enabled:
            kitchen_items = []
            for oi in new_order.items:
                dish = oi.dish
                st = (dish.station or (dish.category.station if dish.category else 'kitchen')) if dish else 'kitchen'
                if st == 'kitchen':
                    kitchen_items.append({
                        'name': dish.name_en or dish.name_ar,
                        'name_ar': dish.name_ar,
                        'quantity': oi.quantity,
                        'price': oi.price
                    })

            if kitchen_items:
                k_ip = AppSetting.get_val('kitchen_printer_ip', '192.168.123.100')
                k_port = int(AppSetting.get_val('kitchen_printer_port', '9100'))
                ticket_data = {
                    'order_number': new_order.order_number,
                    'table_number': new_order.table_number,
                    'order_type': new_order.order_type,
                    'items': kitchen_items,
                    'notes': new_order.address if new_order.order_type == 'Delivery' else ''
                }
                print_kitchen_async(ticket_data, k_ip, k_port)
    except Exception as pr_err:
        print(f"[KITCHEN ROUTING ERROR] {pr_err}")

    return jsonify({'order': new_order.to_dict()}), 201

@api_bp.route('/orders/<int:order_id>/status', methods=['PUT'])
def update_order_status(order_id):
    order = Order.query.get_or_404(order_id)
    data = request.json or {}
    new_status = data.get('status')

    if new_status not in ['Pending', 'Preparing', 'Ready', 'Served']:
        return jsonify({'error': 'Invalid status'}), 400

    order.status = new_status

    # If order is served, mark table as Served
    if new_status == 'Served' and order.table_number:
        tbl = RestaurantTable.query.filter_by(table_number=order.table_number).first()
        if tbl:
            tbl.status = 'Served'

    db.session.commit()
    return jsonify(order.to_dict())

@api_bp.route('/orders/<int:order_id>/pay', methods=['POST'])
def pay_order(order_id):
    order = Order.query.get_or_404(order_id)
    data = request.json or {}
    payment_method = data.get('payment_method')

    if not payment_method:
        return jsonify({'error': 'Missing payment method'}), 400

    order.payment_method = payment_method
    order.status = 'Served'
    db.session.commit()
    return jsonify(order.to_dict())


# --- REPORTS ---
@api_bp.route('/reports', methods=['GET'])
def get_reports():
    top_dishes = db.session.query(
        Dish.name_en, Dish.name_ar, func.sum(OrderItem.quantity).label('total_qty')
    ).join(OrderItem, Dish.id == OrderItem.dish_id).group_by(Dish.id).order_by(
        func.sum(OrderItem.quantity).desc()
    ).limit(10).all()

    best_sellers = []
    for row in top_dishes:
        best_sellers.append({
            'name_en': row[0],
            'name_ar': row[1],
            'quantity': row[2]
        })

    return jsonify({
        'best_sellers': best_sellers
    })


# --- INVENTORY & INGREDIENT MANAGEMENT ---

def get_start_of_today():
    now = datetime.utcnow()
    return datetime(now.year, now.month, now.day, 0, 0, 0)

@api_bp.route('/ingredients', methods=['GET'])
def get_ingredients():
    ingredients = Ingredient.query.all()
    start_today = get_start_of_today()

    # Batch calculate sales used today for ALL ingredients in 1 single query
    sales_rows = db.session.query(
        Recipe.ingredient_id,
        func.sum(OrderItem.quantity * Recipe.quantity)
    ).join(Dish, Recipe.dish_id == Dish.id)\
     .join(OrderItem, Dish.id == OrderItem.dish_id)\
     .join(Order, OrderItem.order_id == Order.id)\
     .filter(Order.created_at >= start_today)\
     .group_by(Recipe.ingredient_id).all()
    sales_by_ingredient = {row[0]: (row[1] or 0.0) for row in sales_rows}

    # Batch calculate manual usage logs today for ALL ingredients in 1 single query
    manual_rows = db.session.query(
        InventoryLog.ingredient_id,
        func.sum(func.abs(InventoryLog.quantity_changed))
    ).filter(InventoryLog.action.like('usage%'))\
     .filter(InventoryLog.created_at >= start_today)\
     .group_by(InventoryLog.ingredient_id).all()
    manual_by_ingredient = {row[0]: (row[1] or 0.0) for row in manual_rows}

    result = []
    for ing in ingredients:
        sales_used = sales_by_ingredient.get(ing.id, 0.0)
        manual_used = manual_by_ingredient.get(ing.id, 0.0)

        used_today = round(float(sales_used + manual_used), 2)
        cost_today = round(used_today * float(ing.purchase_price or 0.0), 2)

        data = ing.to_dict()
        data['used_today'] = used_today
        data['cost_today'] = cost_today
        result.append(data)

    return jsonify(result)

@api_bp.route('/ingredients', methods=['POST'])
def create_ingredient():
    data = request.json or {}
    name_en = data.get('name_en')
    name_ar = data.get('name_ar')
    name_fr = data.get('name_fr')
    stock = float(data.get('stock', 0.0))
    unit = data.get('unit', 'kg')
    min_threshold = float(data.get('min_threshold', 10.0))
    purchase_price = float(data.get('purchase_price', 0.0))

    if not all([name_en or name_ar, unit]):
        return jsonify({'error': 'Name and unit required'}), 400

    ing = Ingredient(
        name_en=name_en or name_ar,
        name_ar=name_ar or name_en,
        name_fr=name_fr or name_en or name_ar,
        stock=stock,
        unit=unit,
        min_threshold=min_threshold,
        purchase_price=purchase_price
    )
    db.session.add(ing)
    db.session.commit()

    return jsonify(ing.to_dict()), 201

@api_bp.route('/ingredients/<int:ing_id>', methods=['PUT'])
def update_ingredient(ing_id):
    ing = Ingredient.query.get_or_404(ing_id)
    data = request.json or {}

    if 'name_en' in data: ing.name_en = data['name_en']
    if 'name_ar' in data: ing.name_ar = data['name_ar']
    if 'name_fr' in data: ing.name_fr = data['name_fr']
    if 'stock' in data: ing.stock = float(data['stock'])
    if 'unit' in data: ing.unit = data['unit']
    if 'min_threshold' in data: ing.min_threshold = float(data['min_threshold'])
    if 'purchase_price' in data: ing.purchase_price = float(data['purchase_price'])

    db.session.commit()
    return jsonify(ing.to_dict())

@api_bp.route('/ingredients/<int:ing_id>', methods=['DELETE'])
def delete_ingredient(ing_id):
    ing = Ingredient.query.get_or_404(ing_id)
    Recipe.query.filter_by(ingredient_id=ing_id).delete()
    db.session.delete(ing)
    db.session.commit()
    return jsonify({'success': True})

@api_bp.route('/ingredients/<int:ing_id>/log', methods=['POST'])
def log_ingredient_action(ing_id):
    ing = Ingredient.query.get_or_404(ing_id)
    data = request.json or {}
    action_type = data.get('action_type', 'restock')
    qty = round(float(data.get('quantity', 0.0)), 2)

    if qty <= 0:
        return jsonify({'error': 'Quantity must be greater than 0'}), 400

    if action_type == 'restock':
        ing.stock = round(float(ing.stock) + qty, 2)
        log_action = 'restock'
        qty_changed = qty
    else:
        ing.stock = round(max(0.0, float(ing.stock) - qty), 2)
        log_action = 'usage (manual)'
        qty_changed = -qty

    log = InventoryLog(
        ingredient_id=ing.id,
        quantity_changed=qty_changed,
        action=log_action
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'ingredient': ing.to_dict(), 'log': log.to_dict()})

# --- RECIPE & INGREDIENT LINKAGE MANAGEMENT ---
@api_bp.route('/recipes', methods=['GET'])
def get_all_recipes():
    recipes = Recipe.query.all()
    return jsonify([r.to_dict() for r in recipes])

@api_bp.route('/recipes/dish/<int:dish_id>', methods=['GET'])
def get_dish_recipes(dish_id):
    recipes = Recipe.query.filter_by(dish_id=dish_id).all()
    dish = Dish.query.get_or_404(dish_id)

    total_est_cost = 0.0
    items = []
    for r in recipes:
        r_dict = r.to_dict()
        if r.ingredient:
            item_cost = round(float(r.quantity) * float(r.ingredient.purchase_price), 2)
            r_dict['purchase_price'] = round(float(r.ingredient.purchase_price), 2)
            r_dict['cost_per_serving'] = item_cost
            total_est_cost += item_cost
        items.append(r_dict)

    return jsonify({
        'dish_id': dish_id,
        'dish_name_en': dish.name_en,
        'dish_name_ar': dish.name_ar,
        'dish_name_fr': dish.name_fr,
        'dish_price': round(float(dish.price), 2),
        'estimated_cost': round(total_est_cost, 2),
        'margin': round(dish.price - total_est_cost, 2),
        'recipes': items
    })

@api_bp.route('/recipes/dish/<int:dish_id>', methods=['POST'])
def add_or_update_dish_recipe(dish_id):
    data = request.json or {}
    ingredient_id = data.get('ingredient_id')
    quantity = round(float(data.get('quantity', 0.0)), 2)

    if not ingredient_id or quantity <= 0:
        return jsonify({'error': 'Valid ingredient ID and quantity required'}), 400

    existing = Recipe.query.filter_by(dish_id=dish_id, ingredient_id=ingredient_id).first()
    if existing:
        existing.quantity = quantity
    else:
        existing = Recipe(dish_id=dish_id, ingredient_id=ingredient_id, quantity=quantity)
        db.session.add(existing)

    db.session.commit()
    return jsonify(existing.to_dict())

@api_bp.route('/recipes/dish/<int:dish_id>/ingredient/<int:ingredient_id>', methods=['DELETE'])
def remove_ingredient_from_dish(dish_id, ingredient_id):
    Recipe.query.filter_by(dish_id=dish_id, ingredient_id=ingredient_id).delete()
    db.session.commit()
    return jsonify({'success': True})

# --- DAILY INVENTORY SUMMARY FOR MANAGER ---
@api_bp.route('/inventory/daily-summary', methods=['GET'])
def get_daily_inventory_summary():
    ingredients = Ingredient.query.all()
    start_today = get_start_of_today()

    # Batch calculate sales used today for ALL ingredients in 1 single query
    sales_rows = db.session.query(
        Recipe.ingredient_id,
        func.sum(OrderItem.quantity * Recipe.quantity)
    ).join(Dish, Recipe.dish_id == Dish.id)\
     .join(OrderItem, Dish.id == OrderItem.dish_id)\
     .join(Order, OrderItem.order_id == Order.id)\
     .filter(Order.created_at >= start_today)\
     .group_by(Recipe.ingredient_id).all()
    sales_by_ingredient = {row[0]: (row[1] or 0.0) for row in sales_rows}

    # Batch calculate manual usage logs today for ALL ingredients in 1 single query
    manual_rows = db.session.query(
        InventoryLog.ingredient_id,
        func.sum(func.abs(InventoryLog.quantity_changed))
    ).filter(InventoryLog.action.like('usage%'))\
     .filter(InventoryLog.created_at >= start_today)\
     .group_by(InventoryLog.ingredient_id).all()
    manual_by_ingredient = {row[0]: (row[1] or 0.0) for row in manual_rows}

    total_daily_cost = 0.0
    items_used_count = 0
    low_stock_count = 0
    out_of_stock_count = 0

    ingredient_breakdown = []

    for ing in ingredients:
        stock_val = round(float(ing.stock or 0), 2)
        min_val = round(float(ing.min_threshold or 0), 2)
        price_val = round(float(ing.purchase_price or 0), 2)

        if stock_val <= 0:
            out_of_stock_count += 1
        elif stock_val <= min_val:
            low_stock_count += 1

        sales_used = sales_by_ingredient.get(ing.id, 0.0)
        manual_used = manual_by_ingredient.get(ing.id, 0.0)

        used_today = round(float(sales_used + manual_used), 2)
        cost_today = round(used_today * price_val, 2)

        if used_today > 0:
            items_used_count += 1
            total_daily_cost += cost_today

        ingredient_breakdown.append({
            'id': ing.id,
            'name_ar': ing.name_ar,
            'name_en': ing.name_en,
            'name_fr': ing.name_fr,
            'stock': stock_val,
            'unit': ing.unit,
            'purchase_price': price_val,
            'used_today': used_today,
            'cost_today': cost_today,
            'is_low_stock': 0 < stock_val <= min_val,
            'is_out_of_stock': stock_val <= 0
        })

    return jsonify({
        'total_daily_cost': round(total_daily_cost, 2),
        'items_used_count': items_used_count,
        'total_ingredients_count': len(ingredients),
        'low_stock_count': low_stock_count,
        'out_of_stock_count': out_of_stock_count,
        'ingredients': ingredient_breakdown
    })

# --- RESTAURANT TABLE MANAGEMENT ENDPOINTS ---
@api_bp.route('/tables', methods=['GET'])
def get_all_tables():
    tables = RestaurantTable.query.order_by(RestaurantTable.table_number.asc()).all()
    return jsonify([t.to_dict() for t in tables])

@api_bp.route('/tables', methods=['POST'])
def add_table():
    data = request.json or {}
    table_num = data.get('table_number')
    capacity = int(data.get('capacity', 4))

    if not table_num:
        return jsonify({'error': 'Table number is required'}), 400

    existing = RestaurantTable.query.filter_by(table_number=table_num).first()
    if existing:
        return jsonify({'error': f'Table #{table_num} already exists'}), 400

    new_table = RestaurantTable(
        table_number=int(table_num),
        capacity=capacity,
        status='Available'
    )
    db.session.add(new_table)
    db.session.commit()
    return jsonify(new_table.to_dict()), 201

@api_bp.route('/tables/<int:table_id>/status', methods=['PUT'])
def update_table_status(table_id):
    table = RestaurantTable.query.get_or_404(table_id)
    data = request.json or {}
    new_status = data.get('status', 'Available') # 'Available', 'Occupied', 'Served', 'Cleaning'

    table.status = new_status
    if new_status in ['Available', 'Cleaning']:
        table.current_order_id = None

    db.session.commit()
    return jsonify(table.to_dict())

@api_bp.route('/tables/<int:table_id>', methods=['DELETE'])
def delete_table(table_id):
    table = RestaurantTable.query.get_or_404(table_id)
    db.session.delete(table)
    db.session.commit()
    return jsonify({'success': True})


# ── PRINTER & SYSTEM SETTINGS ────────────────────────────────────────────────
@api_bp.route('/settings', methods=['GET'])
def get_settings():
    """Retrieve all system settings (kitchen printer IP, port, enabled, etc.)."""
    settings = AppSetting.query.all()
    res = {s.key: s.value for s in settings}
    if 'kitchen_printer_ip' not in res or not res['kitchen_printer_ip']:
        res['kitchen_printer_ip'] = '192.168.123.100'
    if 'kitchen_printer_port' not in res or not res['kitchen_printer_port']:
        res['kitchen_printer_port'] = '9100'
    if 'kitchen_printer_enabled' not in res or not res['kitchen_printer_enabled']:
        res['kitchen_printer_enabled'] = 'true'
    return jsonify(res)


@api_bp.route('/settings', methods=['POST'])
def save_settings():
    """Update system settings."""
    data = request.json or {}
    for k, v in data.items():
        AppSetting.set_val(k, v)
    settings = AppSetting.query.all()
    res = {s.key: s.value for s in settings}
    return jsonify(res)


@api_bp.route('/print/test-kitchen', methods=['POST'])
def test_kitchen_print_endpoint():
    """
    Test connectivity and print a verification ticket on the kitchen network printer.
    """
    data = request.json or {}
    ip = data.get('ip') or AppSetting.get_val('kitchen_printer_ip', '192.168.123.100')
    port = int(data.get('port') or AppSetting.get_val('kitchen_printer_port', '9100'))
    
    success, msg = test_kitchen_printer(ip, port)
    return jsonify({
        'success': success,
        'message': msg,
        'ip': ip,
        'port': port
    }), (200 if success else 400)


