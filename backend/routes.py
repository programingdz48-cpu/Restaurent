from collections import defaultdict
from datetime import datetime, timedelta, timezone
from functools import wraps
import json
import math
import os
import socket
import subprocess
import sys
import threading
import time
import uuid

_backend_dir = os.path.dirname(os.path.abspath(__file__))
if _backend_dir not in sys.path:
    sys.path.insert(0, _backend_dir)

from flask import Blueprint, request, jsonify, current_app, g, send_from_directory, make_response, abort
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func
from sqlalchemy.orm import selectinload

from models import (
    db, User, Category, Dish, Ingredient, Recipe,
    RestaurantTable, Order, OrderItem, InventoryLog, AppSetting
)
from printer_service import print_kitchen_async, test_kitchen_printer
from firebase_sync import (
    normalize_firebase_base_url,
    push_firebase_snapshot,
    sanitize_branch_id,
    schedule_firebase_sync,
)

api_bp = Blueprint('api', __name__, url_prefix='/api')

ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp', 'gif'}
VALID_ORDER_TYPES = {'Dine in', 'Take away', 'Delivery'}
VALID_PAYMENT_METHODS = {'Cash', 'Card'}
VALID_ORDER_STATUSES = {'Pending', 'Preparing', 'Ready', 'Served'}
VALID_TABLE_STATUSES = {'Available', 'Occupied', 'Served', 'Cleaning'}
VALID_STATIONS = {'kitchen', 'bar'}
VALID_ROLES = {'Manager', 'Cashier', 'Chef'}
SESSION_COOKIE_NAME = 'restoflow_session'
LOGIN_RATE_LIMIT_MAX = 10
LOGIN_RATE_LIMIT_WINDOW_SEC = 300

_login_failures = defaultdict(list)
_login_lock = threading.Lock()
_server_info_cache = {'ts': 0.0, 'interfaces': None}
_server_info_lock = threading.Lock()


def _rate_limit_key(username):
    ip = request.remote_addr or 'unknown'
    return f"{ip}:{username.lower()}"


def _is_rate_limited(key):
    now = time.monotonic()
    cutoff = now - LOGIN_RATE_LIMIT_WINDOW_SEC
    with _login_lock:
        recent = [ts for ts in _login_failures[key] if ts > cutoff]
        if recent:
            _login_failures[key] = recent
        else:
            _login_failures.pop(key, None)
        return len(recent) >= LOGIN_RATE_LIMIT_MAX


def _record_login_failure(key):
    now = time.monotonic()
    with _login_lock:
        _login_failures[key].append(now)


def _clear_login_failures(key):
    with _login_lock:
        _login_failures.pop(key, None)


def _get_serializer():
    return URLSafeTimedSerializer(current_app.config['SECRET_KEY'], salt='restoflow-auth')


def generate_auth_token(user):
    return _get_serializer().dumps({'user_id': user.id, 'role': user.role})


def verify_auth_token(token, max_age=86400):
    try:
        payload = _get_serializer().loads(token, max_age=max_age)
        return db.session.get(User, payload.get('user_id'))
    except (BadSignature, SignatureExpired, TypeError):
        return None


def token_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.cookies.get(SESSION_COOKIE_NAME)
        if not token:
            auth_header = request.headers.get('Authorization', '')
            if auth_header.startswith('Bearer '):
                token = auth_header[7:].strip()
        if not token:
            return jsonify({'error': 'Authentication required'}), 401
        user = verify_auth_token(token)
        if not user:
            return jsonify({'error': 'Invalid or expired token'}), 401
        g.current_user = user
        return fn(*args, **kwargs)
    return wrapper


def roles_required(*allowed_roles):
    def decorator(fn):
        @wraps(fn)
        @token_required
        def wrapper(*args, **kwargs):
            if g.current_user.role not in allowed_roles:
                return jsonify({'error': 'Insufficient permissions'}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def _clean_text(value):
    return value.strip() if isinstance(value, str) else ''


def _parse_float(value, field_name):
    try:
        num = float(value)
    except (TypeError, ValueError):
        raise ValueError(f'Invalid {field_name}')
    if not math.isfinite(num) or num < 0:
        raise ValueError(f'Invalid {field_name}')
    return num


def _parse_int(value, field_name):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValueError(f'Invalid {field_name}')


def _server_tz_offset_minutes():
    now_local = datetime.now().astimezone()
    offset = now_local.utcoffset()
    if offset is None:
        return 0
    # Match JS getTimezoneOffset(): UTC - Local in minutes (e.g. UTC+1 -> -60)
    return -int(offset.total_seconds() // 60)


def _parse_tz_offset(raw_val):
    if raw_val is None or str(raw_val).strip() == '':
        return _server_tz_offset_minutes()
    try:
        offset = int(raw_val)
    except (TypeError, ValueError):
        raise ValueError('Invalid tz_offset parameter')
    if not (-840 <= offset <= 840):
        raise ValueError('tz_offset out of range')
    return offset


def _local_bounds_to_utc(start_local, end_local, tz_offset_min):
    delta = timedelta(minutes=tz_offset_min)
    start_utc = start_local + delta if start_local is not None else None
    end_utc = end_local + delta if end_local is not None else None
    return start_utc, end_utc


def _resolve_date_window(args, default_period='all'):
    tz_offset = _parse_tz_offset(args.get('tz_offset'))
    now_local = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=tz_offset)

    date_str = _clean_text(args.get('date'))
    month_str = _clean_text(args.get('month'))
    start_str = _clean_text(args.get('start_date'))
    end_str = _clean_text(args.get('end_date'))
    period = _clean_text(args.get('period')) or default_period

    if date_str:
        try:
            d = datetime.strptime(date_str, '%Y-%m-%d')
        except ValueError:
            raise ValueError('Invalid date format (expected YYYY-MM-DD)')
        start_local = d
        end_local = d + timedelta(days=1)
        start_utc, end_utc = _local_bounds_to_utc(start_local, end_local, tz_offset)
        return 'date', start_utc, end_utc, date_str, date_str, tz_offset

    if month_str:
        try:
            m = datetime.strptime(month_str, '%Y-%m')
        except ValueError:
            raise ValueError('Invalid month format (expected YYYY-MM)')
        start_local = m.replace(day=1)
        if m.month == 12:
            end_local = m.replace(year=m.year + 1, month=1, day=1)
        else:
            end_local = m.replace(month=m.month + 1, day=1)
        start_utc, end_utc = _local_bounds_to_utc(start_local, end_local, tz_offset)
        last_day_str = (end_local - timedelta(days=1)).strftime('%Y-%m-%d')
        return 'month', start_utc, end_utc, start_local.strftime('%Y-%m-%d'), last_day_str, tz_offset

    if start_str or end_str:
        try:
            s_dt = datetime.strptime(start_str, '%Y-%m-%d') if start_str else datetime(2000, 1, 1)
            e_dt = datetime.strptime(end_str, '%Y-%m-%d') if end_str else now_local.replace(hour=0, minute=0, second=0, microsecond=0)
        except ValueError:
            raise ValueError('Invalid date range format (expected YYYY-MM-DD)')
        if s_dt > e_dt:
            raise ValueError('start_date must not be after end_date')
        end_local = e_dt + timedelta(days=1)
        start_utc, end_utc = _local_bounds_to_utc(s_dt, end_local, tz_offset)
        return 'custom', start_utc, end_utc, s_dt.strftime('%Y-%m-%d'), e_dt.strftime('%Y-%m-%d'), tz_offset

    today_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == 'today':
        start_utc, end_utc = _local_bounds_to_utc(today_local, today_local + timedelta(days=1), tz_offset)
        day_str = today_local.strftime('%Y-%m-%d')
        return period, start_utc, end_utc, day_str, day_str, tz_offset
    if period == 'week':
        start_local = today_local - timedelta(days=6)
        start_utc, end_utc = _local_bounds_to_utc(start_local, today_local + timedelta(days=1), tz_offset)
        return period, start_utc, end_utc, start_local.strftime('%Y-%m-%d'), today_local.strftime('%Y-%m-%d'), tz_offset
    if period == 'month':
        start_local = today_local - timedelta(days=29)
        start_utc, end_utc = _local_bounds_to_utc(start_local, today_local + timedelta(days=1), tz_offset)
        return period, start_utc, end_utc, start_local.strftime('%Y-%m-%d'), today_local.strftime('%Y-%m-%d'), tz_offset
    if period == 'all':
        return period, None, None, None, None, tz_offset

    raise ValueError('Invalid period filter')


def _trigger_firebase_sync():
    try:
        app_obj = current_app._get_current_object()
        schedule_firebase_sync(app_obj, _build_reports_payload, _build_inventory_summary_payload)
    except Exception:
        pass


def _get_or_404(model, ident):
    obj = db.session.get(model, ident)
    if obj is None:
        abort(404)
    return obj


def _start_of_today_utc(tz_offset=None):
    if tz_offset is None:
        tz_offset = _server_tz_offset_minutes()
    now_local = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=tz_offset)
    today_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    return today_local + timedelta(minutes=tz_offset)


# --- AUTHENTICATION ---
@api_bp.route('/auth/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    username = _clean_text(data.get('username'))
    password = data.get('password') or ''

    if not username or not isinstance(password, str) or not password:
        return jsonify({'error': 'Username and password are required'}), 400

    limit_key = _rate_limit_key(username)
    if _is_rate_limited(limit_key):
        return jsonify({'error': 'Too many login attempts. Please wait a few minutes.'}), 429

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        _record_login_failure(limit_key)
        return jsonify({'error': 'Invalid username or password'}), 401

    _clear_login_failures(limit_key)

    if not user.is_password_hashed():
        user.set_password(password)
        db.session.commit()

    token = generate_auth_token(user)
    resp = make_response(jsonify({
        'token': token,
        'user': user.to_dict()
    }))
    resp.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=86400,
        httponly=True,
        samesite='Lax',
        secure=request.is_secure,
        path='/'
    )
    return resp


@api_bp.route('/auth/logout', methods=['POST'])
def logout():
    resp = make_response(jsonify({'success': True}))
    resp.delete_cookie(SESSION_COOKIE_NAME, path='/')
    return resp


@api_bp.route('/auth/me', methods=['GET'])
@token_required
def get_me():
    return jsonify({'user': g.current_user.to_dict()})


@api_bp.route('/auth/change-password', methods=['POST', 'PUT'])
@token_required
def change_password():
    data = request.get_json(silent=True) or {}
    current_pw = data.get('current_password') or ''
    new_pw = data.get('new_password') or ''

    if not isinstance(current_pw, str) or not isinstance(new_pw, str) or len(new_pw) < 3:
        return jsonify({'error': 'New password must be at least 3 characters'}), 400

    if not g.current_user.check_password(current_pw):
        return jsonify({'error': 'Current password is incorrect'}), 400

    g.current_user.set_password(new_pw)
    db.session.commit()
    return jsonify({'success': True})


# --- STAFF / USERS MANAGEMENT ---
@api_bp.route('/users', methods=['GET'])
@roles_required('Manager')
def get_users():
    users = User.query.order_by(User.id.asc()).all()
    return jsonify([u.to_dict() for u in users])


@api_bp.route('/users', methods=['POST'])
@roles_required('Manager')
def create_user():
    data = request.get_json(silent=True) or {}
    username = _clean_text(data.get('username'))
    name = _clean_text(data.get('name'))
    role = _clean_text(data.get('role'))
    password = data.get('password') or ''

    if not username or not name or role not in VALID_ROLES:
        return jsonify({'error': 'Valid username, name, and role are required'}), 400
    if not isinstance(password, str) or len(password) < 3:
        return jsonify({'error': 'Password must be at least 3 characters'}), 400
    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username already exists'}), 409

    user = User(username=username, name=name, role=role)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return jsonify(user.to_dict()), 201


@api_bp.route('/users/<int:user_id>', methods=['PUT'])
@roles_required('Manager')
def update_user(user_id):
    user = _get_or_404(User, user_id)
    data = request.get_json(silent=True) or {}

    if 'name' in data:
        name = _clean_text(data['name'])
        if not name:
            return jsonify({'error': 'Invalid name'}), 400
        user.name = name

    if 'role' in data:
        role = _clean_text(data['role'])
        if role not in VALID_ROLES:
            return jsonify({'error': 'Invalid role'}), 400
        if user.id == g.current_user.id and role != 'Manager':
            return jsonify({'error': 'Cannot remove your own Manager role'}), 400
        user.role = role

    if 'password' in data and data['password']:
        pw = data['password']
        if not isinstance(pw, str) or len(pw) < 3:
            return jsonify({'error': 'Password must be at least 3 characters'}), 400
        user.set_password(pw)

    db.session.commit()
    return jsonify(user.to_dict())


@api_bp.route('/users/<int:user_id>', methods=['DELETE'])
@roles_required('Manager')
def delete_user(user_id):
    if user_id == g.current_user.id:
        return jsonify({'error': 'Cannot delete your own account'}), 400
    user = _get_or_404(User, user_id)
    db.session.delete(user)
    db.session.commit()
    return jsonify({'success': True})


# --- SERVER NETWORK INFO FOR MOBILE QR ---
_VIRTUAL_ADAPTER_KEYWORDS = (
    'virtualbox', 'vbox', 'vmware', 'hyper-v', 'vethernet',
    'wsl', 'loopback', 'teredo', 'tunnel', 'npcap', 'tap-', 'tun'
)


def _is_virtual_adapter(alias, desc, is_virtual):
    if is_virtual is True:
        return True
    combined = f"{alias or ''} {desc or ''}".lower()
    return any(kw in combined for kw in _VIRTUAL_ADAPTER_KEYWORDS)


def _resolve_frontend_port():
    query_port = _clean_text(request.args.get('port'))
    if query_port.isdigit() and 1 <= int(query_port) <= 65535:
        return query_port

    forwarded_host = request.headers.get('X-Forwarded-Host', '')
    if ':' in forwarded_host:
        port_part = forwarded_host.rsplit(':', 1)[-1].strip()
        if port_part.isdigit():
            return port_part

    for hdr_name in ('Origin', 'Referer'):
        hdr_val = request.headers.get(hdr_name, '')
        if '://' in hdr_val:
            host_seg = hdr_val.split('://', 1)[1].split('/', 1)[0]
            if ':' in host_seg:
                port_part = host_seg.rsplit(':', 1)[-1].strip()
                if port_part.isdigit():
                    return port_part

    if ':' in request.host:
        port_part = request.host.rsplit(':', 1)[-1]
        if port_part.isdigit():
            return port_part

    return '5173'


@api_bp.route('/server-info', methods=['GET'])
@token_required
def get_server_info():
    host_port = _resolve_frontend_port()

    now = time.monotonic()
    with _server_info_lock:
        if _server_info_cache['interfaces'] is not None and (now - _server_info_cache['ts']) < 60.0:
            cached = [dict(item, url=f"http://{item['ip']}:{host_port}") for item in _server_info_cache['interfaces']]
            return jsonify({'interfaces': cached, 'frontend_url': cached[0]['url']})

    interfaces = []
    if os.name == 'nt':
        try:
            cmd = [
                'powershell', '-NoProfile', '-Command',
                "Get-NetIPAddress -AddressFamily IPv4 | ForEach-Object { "
                "$a = Get-NetAdapter -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue; "
                "[PSCustomObject]@{ InterfaceAlias=$_.InterfaceAlias; IPAddress=$_.IPAddress; "
                "Desc=$a.InterfaceDescription; Virtual=$a.Virtual; Status=$a.Status } } | ConvertTo-Json"
            ]
            output = subprocess.check_output(cmd, text=True, timeout=4)
            data = json.loads(output)
            if isinstance(data, dict):
                data = [data]

            seen_ips = set()
            for item in data:
                alias = item.get('InterfaceAlias', '') or ''
                desc = item.get('Desc', '') or ''
                ip = item.get('IPAddress', '') or ''
                is_virtual = item.get('Virtual')
                status = str(item.get('Status') or '').lower()

                if not ip or ip.startswith('127.') or ip.startswith('169.254.') or ip in seen_ips:
                    continue
                if _is_virtual_adapter(alias, desc, is_virtual):
                    continue
                if status and status not in ('up', 'none', ''):
                    continue
                seen_ips.add(ip)

                alias_lower = alias.lower()
                if 'wi-fi direct' in alias_lower or 'local area connection*' in alias_lower or 'hotspot' in alias_lower:
                    net_type = 'hotspot'
                    label_ar = 'نقطة الاتصال (هوتسبوت الهاتف)'
                    label_en = 'Mobile Hotspot Network'
                    label_fr = "Point d'accès Mobile (Hotspot)"
                elif 'wi-fi' in alias_lower or 'wifi' in alias_lower or 'wireless' in alias_lower:
                    net_type = 'wifi'
                    label_ar, label_en, label_fr = 'شبكة الواي فاي (Wi-Fi)', 'Wi-Fi Network', 'Réseau Wi-Fi'
                else:
                    net_type = 'lan'
                    label_ar, label_en, label_fr = f'شبكة ({alias})', f'Network ({alias})', f'Réseau ({alias})'

                interfaces.append({
                    'type': net_type,
                    'alias': alias,
                    'ip': ip,
                    'label_ar': label_ar,
                    'label_en': label_en,
                    'label_fr': label_fr,
                    'url': f"http://{ip}:{host_port}"
                })

            priority = {'wifi': 0, 'hotspot': 1, 'lan': 2}
            interfaces.sort(key=lambda x: priority.get(x['type'], 3))
        except Exception:
            pass

    if not interfaces and os.name == 'nt':
        try:
            import ipaddress
            ip_out = subprocess.check_output(['ipconfig', '/all'], text=True, timeout=4, errors='ignore')
            sections = []
            cur_sec = None
            for raw_line in ip_out.splitlines():
                trimmed = raw_line.rstrip()
                if not trimmed:
                    continue
                if not raw_line.startswith((' ', '\t')) and trimmed.endswith(':'):
                    if cur_sec:
                        sections.append(cur_sec)
                    cur_sec = {'header': trimmed.rstrip(':').strip(), 'desc': '', 'ips': []}
                elif cur_sec and ':' in trimmed:
                    k_part, v_part = trimmed.split(':', 1)
                    k_low = k_part.lower()
                    v_val = v_part.strip()
                    if 'description' in k_low or 'الوصف' in k_low:
                        cur_sec['desc'] = v_val
                    elif 'ipv4' in k_low or 'ip address' in k_low:
                        tok = v_val.split('(')[0].strip()
                        try:
                            addr = ipaddress.IPv4Address(tok)
                            if not addr.is_loopback and not str(addr).startswith('169.254.') and not addr.is_unspecified:
                                cur_sec['ips'].append(str(addr))
                        except ValueError:
                            pass
            if cur_sec:
                sections.append(cur_sec)

            seen_ips = set()
            for sec in sections:
                if not sec['ips']:
                    continue
                combined = f"{sec['header']} {sec['desc']}".lower()
                is_hotspot = any(
                    kw in combined
                    for kw in ('wi-fi direct', 'virtual wifi', 'miniport', 'local area connection*', 'hotspot', 'hosted network')
                )
                if not is_hotspot and _is_virtual_adapter(sec['header'], sec['desc'], None):
                    continue
                alias = sec['header']
                if is_hotspot:
                    net_type = 'hotspot'
                    label_ar, label_en, label_fr = 'نقطة الاتصال (هوتسبوت الهاتف)', 'Mobile Hotspot Network', "Point d'accès Mobile (Hotspot)"
                elif any(kw in combined for kw in ('wi-fi', 'wifi', 'wireless', 'wlan', '802.11')):
                    net_type = 'wifi'
                    label_ar, label_en, label_fr = 'شبكة الواي فاي (Wi-Fi)', 'Wi-Fi Network', 'Réseau Wi-Fi'
                else:
                    net_type = 'lan'
                    label_ar, label_en, label_fr = f'شبكة ({alias})', f'Network ({alias})', f'Réseau ({alias})'
                for ip in sec['ips']:
                    if ip not in seen_ips:
                        seen_ips.add(ip)
                        interfaces.append({
                            'type': net_type,
                            'alias': alias,
                            'ip': ip,
                            'label_ar': label_ar,
                            'label_en': label_en,
                            'label_fr': label_fr,
                            'url': f"http://{ip}:{host_port}"
                        })
            priority = {'wifi': 0, 'hotspot': 1, 'lan': 2}
            interfaces.sort(key=lambda x: priority.get(x['type'], 3))
        except Exception:
            pass

    if not interfaces:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                ip = s.getsockname()[0]
            interfaces.append({
                'type': 'wifi',
                'alias': 'Wi-Fi',
                'ip': ip,
                'label_ar': 'شبكة الواي فاي (Wi-Fi)',
                'label_en': 'Wi-Fi Network',
                'label_fr': 'Réseau Wi-Fi',
                'url': f"http://{ip}:{host_port}"
            })
        except Exception:
            interfaces.append({
                'type': 'wifi',
                'alias': 'Localhost',
                'ip': '127.0.0.1',
                'label_ar': 'Localhost',
                'label_en': 'Localhost',
                'label_fr': 'Localhost',
                'url': f"http://localhost:{host_port}"
            })

    with _server_info_lock:
        _server_info_cache['ts'] = time.monotonic()
        _server_info_cache['interfaces'] = [dict(item) for item in interfaces]

    return jsonify({
        'interfaces': interfaces,
        'frontend_url': interfaces[0]['url']
    })


# --- IMAGE UPLOADS (WEBP COMPRESSED) ---
@api_bp.route('/uploads', methods=['POST'])
@api_bp.route('/upload-image', methods=['POST'])
@roles_required('Manager')
def upload_image():
    if 'file' not in request.files:
        return jsonify({'error': 'No image file provided'}), 400

    file = request.files['file']
    if not file or not file.filename:
        return jsonify({'error': 'No image selected'}), 400

    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        return jsonify({'error': 'Unsupported image format'}), 400

    try:
        img = Image.open(file.stream)
        img.verify()
        file.stream.seek(0)
        img = Image.open(file.stream)
        if img.mode not in ('RGB', 'RGBA'):
            img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
        img.thumbnail((800, 800), Image.Resampling.LANCZOS)

        filename = f"{uuid.uuid4().hex}.webp"
        save_path = os.path.join(current_app.config['UPLOAD_FOLDER'], filename)
        img.save(save_path, format='WEBP', quality=82, method=6)
    except (UnidentifiedImageError, OSError, ValueError):
        return jsonify({'error': 'Invalid image file'}), 400

    url = f'/api/uploads/{filename}'
    return jsonify({'image_url': url, 'url': url, 'filename': filename}), 201


@api_bp.route('/uploads/<path:filename>', methods=['GET'])
def serve_upload(filename):
    return send_from_directory(current_app.config['UPLOAD_FOLDER'], filename)


# --- CATEGORIES MANAGEMENT ---
@api_bp.route('/categories', methods=['GET'])
@token_required
def get_categories():
    categories = Category.query.order_by(Category.id.asc()).all()
    return jsonify([c.to_dict() for c in categories])


@api_bp.route('/categories', methods=['POST'])
@roles_required('Manager')
def create_category():
    data = request.get_json(silent=True) or {}
    name_en = _clean_text(data.get('name_en'))
    name_ar = _clean_text(data.get('name_ar'))
    name_fr = _clean_text(data.get('name_fr'))
    station = _clean_text(data.get('station')) or 'kitchen'

    if not all([name_en, name_ar, name_fr]):
        return jsonify({'error': 'Category name in 3 languages required'}), 400
    if station not in VALID_STATIONS:
        return jsonify({'error': 'Invalid station'}), 400

    category = Category(name_en=name_en, name_ar=name_ar, name_fr=name_fr, station=station)
    db.session.add(category)
    db.session.commit()

    return jsonify(category.to_dict()), 201


@api_bp.route('/categories/<int:category_id>', methods=['PUT'])
@roles_required('Manager')
def update_category(category_id):
    category = _get_or_404(Category, category_id)
    data = request.get_json(silent=True) or {}

    if 'name_en' in data:
        val = _clean_text(data['name_en'])
        if not val:
            return jsonify({'error': 'Invalid name_en'}), 400
        category.name_en = val
    if 'name_ar' in data:
        val = _clean_text(data['name_ar'])
        if not val:
            return jsonify({'error': 'Invalid name_ar'}), 400
        category.name_ar = val
    if 'name_fr' in data:
        val = _clean_text(data['name_fr'])
        if not val:
            return jsonify({'error': 'Invalid name_fr'}), 400
        category.name_fr = val
    if 'station' in data:
        st = _clean_text(data['station'])
        if st not in VALID_STATIONS:
            return jsonify({'error': 'Invalid station'}), 400
        category.station = st

    db.session.commit()
    return jsonify(category.to_dict())


# --- MENU MANAGEMENT (CRUD) ---
@api_bp.route('/dishes', methods=['GET'])
@token_required
def get_dishes():
    dishes = Dish.query.options(
        selectinload(Dish.category),
        selectinload(Dish.recipes).selectinload(Recipe.ingredient)
    ).order_by(Dish.id.asc()).all()
    return jsonify([d.to_dict() for d in dishes])


@api_bp.route('/dishes', methods=['POST'])
@roles_required('Manager')
def create_dish():
    data = request.get_json(silent=True) or {}
    name_en = _clean_text(data.get('name_en'))
    name_ar = _clean_text(data.get('name_ar'))
    name_fr = _clean_text(data.get('name_fr'))
    image_url = _clean_text(data.get('image_url')) or '/images/beef_steak.webp'
    station = _clean_text(data.get('station')) or None

    if not all([name_en, name_ar, name_fr]) or 'price' not in data or 'category_id' not in data:
        return jsonify({'error': 'Missing required fields'}), 400

    if station is not None and station not in VALID_STATIONS:
        return jsonify({'error': 'Invalid station'}), 400

    if image_url.startswith('data:') or len(image_url) > 1024:
        return jsonify({'error': 'Please upload the image via /api/uploads instead of inline data'}), 400

    try:
        price = round(_parse_float(data.get('price'), 'price'), 2)
        category_id = _parse_int(data.get('category_id'), 'category_id')
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    if not db.session.get(Category, category_id):
        return jsonify({'error': 'Invalid category_id'}), 400

    dish = Dish(
        name_en=name_en,
        name_ar=name_ar,
        name_fr=name_fr,
        price=price,
        image_url=image_url,
        is_available=bool(data.get('is_available', True)),
        category_id=category_id,
        station=station
    )
    db.session.add(dish)
    db.session.commit()

    return jsonify(dish.to_dict()), 201


@api_bp.route('/dishes/<int:dish_id>', methods=['PUT'])
@roles_required('Manager')
def update_dish(dish_id):
    dish = _get_or_404(Dish, dish_id)
    data = request.get_json(silent=True) or {}

    try:
        if 'name_en' in data:
            val = _clean_text(data['name_en'])
            if not val:
                return jsonify({'error': 'Invalid name_en'}), 400
            dish.name_en = val
        if 'name_ar' in data:
            val = _clean_text(data['name_ar'])
            if not val:
                return jsonify({'error': 'Invalid name_ar'}), 400
            dish.name_ar = val
        if 'name_fr' in data:
            val = _clean_text(data['name_fr'])
            if not val:
                return jsonify({'error': 'Invalid name_fr'}), 400
            dish.name_fr = val
        if 'price' in data:
            dish.price = round(_parse_float(data['price'], 'price'), 2)
        if 'image_url' in data:
            img_val = _clean_text(data['image_url'])
            if img_val.startswith('data:') or len(img_val) > 1024:
                return jsonify({'error': 'Please upload the image via /api/uploads instead of inline data'}), 400
            if img_val:
                dish.image_url = img_val
        if 'category_id' in data:
            cat_id = _parse_int(data['category_id'], 'category_id')
            if not db.session.get(Category, cat_id):
                return jsonify({'error': 'Invalid category_id'}), 400
            dish.category_id = cat_id
        if 'is_available' in data:
            dish.is_available = bool(data['is_available'])
        if 'station' in data:
            st = _clean_text(data['station']) or None
            if st is not None and st not in VALID_STATIONS:
                return jsonify({'error': 'Invalid station'}), 400
            dish.station = st
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    db.session.commit()
    return jsonify(dish.to_dict())


@api_bp.route('/dishes/<int:dish_id>', methods=['DELETE'])
@roles_required('Manager')
def delete_dish(dish_id):
    dish = _get_or_404(Dish, dish_id)
    has_orders = OrderItem.query.filter_by(dish_id=dish_id).first() is not None
    if has_orders:
        return jsonify({
            'error': 'Cannot delete a dish linked to existing orders. Disable availability instead.'
        }), 409
    db.session.delete(dish)
    db.session.commit()
    return jsonify({'success': True})


# --- ORDER MANAGEMENT ---
@api_bp.route('/orders', methods=['GET'])
@token_required
def get_orders():
    status = request.args.get('status')
    active_only = request.args.get('active_only')
    try:
        limit = min(max(int(request.args.get('limit', 200)), 1), 500)
    except ValueError:
        return jsonify({'error': 'Invalid limit parameter'}), 400

    query = Order.query.options(
        selectinload(Order.items)
        .selectinload(OrderItem.dish)
        .selectinload(Dish.category),
        selectinload(Order.items)
        .selectinload(OrderItem.dish)
        .selectinload(Dish.recipes)
        .selectinload(Recipe.ingredient)
    ).order_by(Order.created_at.desc(), Order.id.desc())

    if status:
        statuses = [s.strip() for s in status.split(',') if s.strip()]
        if not statuses or any(s not in VALID_ORDER_STATUSES for s in statuses):
            return jsonify({'error': 'Invalid status filter'}), 400
        if len(statuses) == 1:
            query = query.filter(Order.status == statuses[0])
        else:
            query = query.filter(Order.status.in_(statuses))
    elif active_only == 'true':
        query = query.filter(Order.status.in_(['Pending', 'Preparing', 'Ready']))

    orders = query.limit(limit).all()
    return jsonify([o.to_dict() for o in orders])


@api_bp.route('/orders', methods=['POST'])
@roles_required('Manager', 'Cashier')
def create_order():
    data = request.get_json(silent=True) or {}
    order_type = data.get('order_type', 'Dine in')
    items = data.get('items')
    payment_method = data.get('payment_method')
    phone = _clean_text(data.get('phone')) or None
    address = _clean_text(data.get('address')) or None
    customer_name = _clean_text(data.get('customer_name')) or None

    table_number = None
    if data.get('table_number') not in (None, ''):
        try:
            table_number = _parse_int(data.get('table_number'), 'table_number')
        except ValueError as err:
            return jsonify({'error': str(err)}), 400

    if order_type not in VALID_ORDER_TYPES:
        return jsonify({'error': 'Invalid order_type'}), 400

    if order_type == 'Delivery' and not phone:
        return jsonify({'error': 'Customer phone number is required for Delivery orders'}), 400

    if payment_method is not None and payment_method not in VALID_PAYMENT_METHODS:
        return jsonify({'error': 'Invalid payment_method'}), 400

    if not isinstance(items, list) or len(items) == 0:
        return jsonify({'error': 'Cart is empty'}), 400

    try:
        requested_discount = _parse_float(data.get('discount', 0.0), 'discount')
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    aggregated_items = {}
    for item in items:
        if not isinstance(item, dict):
            return jsonify({'error': 'Invalid item format'}), 400
        try:
            dish_id = _parse_int(item.get('dish_id'), 'dish_id')
            qty = _parse_int(item.get('quantity', 1), 'quantity')
        except ValueError as err:
            return jsonify({'error': str(err)}), 400

        if qty <= 0:
            return jsonify({'error': 'Item quantity must be at least 1'}), 400

        aggregated_items[dish_id] = aggregated_items.get(dish_id, 0) + qty

    dishes = Dish.query.options(
        selectinload(Dish.category),
        selectinload(Dish.recipes).selectinload(Recipe.ingredient)
    ).filter(Dish.id.in_(list(aggregated_items.keys()))).all()
    dish_map = {d.id: d for d in dishes}

    if len(dish_map) != len(aggregated_items):
        return jsonify({'error': 'One or more dishes were not found'}), 400

    subtotal = 0.0
    for dish_id, qty in aggregated_items.items():
        dish = dish_map[dish_id]
        if not dish.is_available:
            return jsonify({'error': f'Dish "{dish.name_en}" is currently unavailable'}), 400
        subtotal += dish.price * qty

    # Menu prices are inclusive (tax = 0), discount clamped to subtotal
    tax = 0.0
    discount = round(min(requested_discount, subtotal), 2)
    total_amount = round(max(0.0, subtotal - discount), 2)

    tbl = None
    if table_number is not None:
        tbl = RestaurantTable.query.filter_by(table_number=table_number).first()
        if tbl is None:
            return jsonify({'error': f'Table #{table_number} not found'}), 400

    try:
        temp_number = f"TMP-{uuid.uuid4().hex[:12]}"
        new_order = Order(
            order_number=temp_number,
            table_id=tbl.id if tbl else None,
            table_number=table_number,
            status='Pending',
            order_type=order_type,
            phone=phone,
            address=address,
            customer_name=customer_name,
            total_amount=total_amount,
            tax=tax,
            discount=discount,
            payment_method=payment_method
        )
        db.session.add(new_order)
        db.session.flush()

        new_order.order_number = f"F{1000 + new_order.id:04d}"

        for dish_id, qty in aggregated_items.items():
            dish = dish_map[dish_id]
            db.session.add(OrderItem(
                order_id=new_order.id,
                dish_id=dish.id,
                quantity=qty,
                price=dish.price
            ))

            # Deduct ingredient stock according to dish recipe
            for recipe in dish.recipes:
                if recipe.ingredient:
                    consumed = round(float(recipe.quantity * qty), 2)
                    recipe.ingredient.stock = round(max(0.0, float(recipe.ingredient.stock) - consumed), 2)
                    db.session.add(InventoryLog(
                        ingredient_id=recipe.ingredient_id,
                        quantity_changed=-consumed,
                        action=f"Order #{new_order.order_number}"
                    ))

        if tbl:
            tbl.status = 'Occupied'
            tbl.current_order_id = new_order.id

        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        print(f"[CREATE ORDER ERROR] {exc}", flush=True)
        return jsonify({'error': 'Failed to create order'}), 500

    created = db.session.get(
        Order,
        new_order.id,
        options=[
            selectinload(Order.items)
            .selectinload(OrderItem.dish)
            .selectinload(Dish.category),
            selectinload(Order.items)
            .selectinload(OrderItem.dish)
            .selectinload(Dish.recipes)
            .selectinload(Recipe.ingredient)
        ],
    )

    # Dispatch kitchen-station items to LAN thermal printer asynchronously
    try:
        if AppSetting.get_val('kitchen_printer_enabled', 'true').strip().lower() == 'true':
            kitchen_items = [
                {
                    'name': item.dish.name_en or item.dish.name_ar,
                    'name_ar': item.dish.name_ar,
                    'quantity': item.quantity,
                    'price': item.price
                }
                for item in created.items
                if item.dish and item.dish.effective_station() == 'kitchen'
            ]
            if kitchen_items:
                k_ip = AppSetting.get_val('kitchen_printer_ip', '192.168.123.100')
                try:
                    k_port = int(AppSetting.get_val('kitchen_printer_port', '9100') or '9100')
                except ValueError:
                    k_port = 9100
                ticket_data = {
                    'order_number': created.order_number,
                    'table_number': created.table_number,
                    'order_type': created.order_type,
                    'items': kitchen_items,
                    'notes': created.address if created.order_type == 'Delivery' else ''
                }
                print_kitchen_async(ticket_data, k_ip, k_port)
    except Exception as pr_err:
        print(f"[KITCHEN ROUTING ERROR] {pr_err}")

    _trigger_firebase_sync()
    return jsonify({'order': created.to_dict()}), 201


@api_bp.route('/orders/<int:order_id>/status', methods=['PUT'])
@roles_required('Manager', 'Chef', 'Cashier')
def update_order_status(order_id):
    order = _get_or_404(Order, order_id)
    data = request.get_json(silent=True) or {}
    new_status = data.get('status')

    if new_status not in VALID_ORDER_STATUSES:
        return jsonify({'error': 'Invalid status'}), 400

    order.status = new_status
    if new_status == 'Served' and order.table_number:
        tbl = RestaurantTable.query.filter_by(table_number=order.table_number).first()
        if tbl and (tbl.current_order_id == order.id or (tbl.current_order_id is None and tbl.status == 'Occupied')):
            tbl.status = 'Served'

    db.session.commit()
    _trigger_firebase_sync()
    return jsonify(order.to_dict())


@api_bp.route('/orders/<int:order_id>/pay', methods=['POST'])
@roles_required('Manager', 'Cashier')
def pay_order(order_id):
    order = _get_or_404(Order, order_id)
    data = request.get_json(silent=True) or {}
    payment_method = data.get('payment_method')

    if payment_method not in VALID_PAYMENT_METHODS:
        return jsonify({'error': 'Invalid or missing payment method'}), 400

    order.payment_method = payment_method
    db.session.commit()
    _trigger_firebase_sync()
    return jsonify(order.to_dict())


# --- REPORTS ---
def _compute_ingredient_usage_window(start_dt=None, end_dt=None):
    sales_q = db.session.query(
        Recipe.ingredient_id,
        func.sum(OrderItem.quantity * Recipe.quantity)
    ).join(Dish, Recipe.dish_id == Dish.id)\
     .join(OrderItem, Dish.id == OrderItem.dish_id)\
     .join(Order, OrderItem.order_id == Order.id)

    manual_q = db.session.query(
        InventoryLog.ingredient_id,
        func.sum(func.abs(InventoryLog.quantity_changed))
    ).filter(InventoryLog.action.like('usage%'))

    if start_dt is not None:
        sales_q = sales_q.filter(Order.created_at >= start_dt)
        manual_q = manual_q.filter(InventoryLog.created_at >= start_dt)
    if end_dt is not None:
        sales_q = sales_q.filter(Order.created_at < end_dt)
        manual_q = manual_q.filter(InventoryLog.created_at < end_dt)

    sales_by_ing = {row[0]: float(row[1] or 0.0) for row in sales_q.group_by(Recipe.ingredient_id).all()}
    manual_by_ing = {row[0]: float(row[1] or 0.0) for row in manual_q.group_by(InventoryLog.ingredient_id).all()}
    return sales_by_ing, manual_by_ing


def _build_reports_payload(args, default_period='all'):
    period, start_dt, end_dt, start_label, end_label, tz_offset = _resolve_date_window(
        args, default_period=default_period
    )

    prod_query = db.session.query(
        Dish.id,
        Dish.name_en,
        Dish.name_ar,
        Dish.name_fr,
        func.sum(OrderItem.quantity).label('total_qty'),
        func.sum(OrderItem.quantity * OrderItem.price).label('total_revenue')
    ).join(OrderItem, Dish.id == OrderItem.dish_id).join(Order, Order.id == OrderItem.order_id)

    summary_query = db.session.query(
        func.count(Order.id),
        func.coalesce(func.sum(Order.total_amount), 0.0)
    )

    shift_minutes = -tz_offset
    tz_modifier = f"{shift_minutes:+d} minutes"
    local_day_expr = func.date(func.datetime(Order.created_at, tz_modifier))

    daily_orders_q = db.session.query(
        local_day_expr.label('local_day'),
        func.count(Order.id),
        func.coalesce(func.sum(Order.total_amount), 0.0)
    ).filter(Order.created_at.isnot(None))
    daily_items_q = db.session.query(
        local_day_expr.label('local_day'),
        func.coalesce(func.sum(OrderItem.quantity), 0)
    ).join(Order, Order.id == OrderItem.order_id).filter(Order.created_at.isnot(None))

    if start_dt is not None:
        prod_query = prod_query.filter(Order.created_at >= start_dt)
        summary_query = summary_query.filter(Order.created_at >= start_dt)
        daily_orders_q = daily_orders_q.filter(Order.created_at >= start_dt)
        daily_items_q = daily_items_q.filter(Order.created_at >= start_dt)
    if end_dt is not None:
        prod_query = prod_query.filter(Order.created_at < end_dt)
        summary_query = summary_query.filter(Order.created_at < end_dt)
        daily_orders_q = daily_orders_q.filter(Order.created_at < end_dt)
        daily_items_q = daily_items_q.filter(Order.created_at < end_dt)

    all_dishes_rows = prod_query.group_by(Dish.id).order_by(
        func.sum(OrderItem.quantity).desc(),
        func.sum(OrderItem.quantity * OrderItem.price).desc()
    ).all()

    summary = summary_query.first()
    total_orders = int(summary[0] or 0)
    total_revenue = round(float(summary[1] or 0.0), 2)

    product_consumption = [
        {
            'id': row[0],
            'name_en': row[1],
            'name_ar': row[2],
            'name_fr': row[3],
            'quantity': int(row[4] or 0),
            'revenue': round(float(row[5] or 0.0), 2)
        }
        for row in all_dishes_rows
    ]
    best_sellers = product_consumption[:10]
    total_items_sold = sum(p['quantity'] for p in product_consumption)
    avg_order = round(total_revenue / total_orders, 2) if total_orders > 0 else 0.0

    # Day-by-day aggregation in SQLite using requested local timezone offset
    items_by_day = {
        row[0]: int(row[1] or 0)
        for row in daily_items_q.group_by(local_day_expr).all()
        if row[0]
    }
    daily_breakdown = [
        {
            'date': row[0],
            'orders_count': int(row[1] or 0),
            'items_sold': items_by_day.get(row[0], 0),
            'revenue': round(float(row[2] or 0.0), 2)
        }
        for row in daily_orders_q.group_by(local_day_expr).order_by(local_day_expr.desc()).all()
        if row[0]
    ]

    # Ingredient consumption over same period
    sales_by_ing, manual_by_ing = _compute_ingredient_usage_window(start_dt, end_dt)
    ingredients = Ingredient.query.order_by(Ingredient.id.asc()).all()
    ingredient_consumption = []
    total_ingredient_cost = 0.0
    for ing in ingredients:
        from_orders = round(sales_by_ing.get(ing.id, 0.0), 2)
        manual_used = round(manual_by_ing.get(ing.id, 0.0), 2)
        total_used = round(from_orders + manual_used, 2)
        price_val = round(float(ing.purchase_price or 0.0), 2)
        total_cost = round(total_used * price_val, 2)
        if total_used > 0:
            total_ingredient_cost = round(total_ingredient_cost + total_cost, 2)
            ingredient_consumption.append({
                'id': ing.id,
                'name_en': ing.name_en,
                'name_ar': ing.name_ar,
                'name_fr': ing.name_fr,
                'unit': ing.unit,
                'purchase_price': price_val,
                'used_from_orders': from_orders,
                'used_manual': manual_used,
                'total_used': total_used,
                'total_cost': total_cost
            })
    ingredient_consumption.sort(key=lambda x: x['total_used'], reverse=True)

    return {
        'period': period,
        'start_date': start_label,
        'end_date': end_label,
        'best_sellers': best_sellers,
        'product_consumption': product_consumption,
        'daily_breakdown': daily_breakdown,
        'ingredient_consumption': ingredient_consumption,
        'summary': {
            'total_orders': total_orders,
            'total_revenue': total_revenue,
            'total_items_sold': total_items_sold,
            'average_order_value': avg_order,
            'total_ingredient_cost': round(total_ingredient_cost, 2)
        }
    }


@api_bp.route('/reports', methods=['GET'])
@roles_required('Manager')
def get_reports():
    try:
        payload = _build_reports_payload(request.args, default_period='all')
    except ValueError as err:
        return jsonify({'error': str(err)}), 400
    return jsonify(payload)


# --- INVENTORY & INGREDIENT MANAGEMENT ---
def _compute_daily_ingredient_usage():
    start_today = _start_of_today_utc()
    return _compute_ingredient_usage_window(start_today, None)


@api_bp.route('/ingredients', methods=['GET'])
@roles_required('Manager')
def get_ingredients():
    try:
        tz_offset = _parse_tz_offset(request.args.get('tz_offset'))
    except ValueError as err:
        return jsonify({'error': str(err)}), 400
    ingredients = Ingredient.query.order_by(Ingredient.id.asc()).all()
    sales_by_ing, manual_by_ing = _compute_ingredient_usage_window(_start_of_today_utc(tz_offset), None)

    result = []
    for ing in ingredients:
        used_today = round(sales_by_ing.get(ing.id, 0.0) + manual_by_ing.get(ing.id, 0.0), 2)
        cost_today = round(used_today * float(ing.purchase_price or 0.0), 2)
        data = ing.to_dict()
        data['used_today'] = used_today
        data['cost_today'] = cost_today
        result.append(data)

    return jsonify(result)


@api_bp.route('/ingredients', methods=['POST'])
@roles_required('Manager')
def create_ingredient():
    data = request.get_json(silent=True) or {}
    name_en = _clean_text(data.get('name_en'))
    name_ar = _clean_text(data.get('name_ar'))
    name_fr = _clean_text(data.get('name_fr'))
    unit = _clean_text(data.get('unit')) or 'kg'

    if not (name_en or name_ar) or not unit:
        return jsonify({'error': 'Name and unit required'}), 400

    try:
        stock = round(_parse_float(data.get('stock', 0.0), 'stock'), 2)
        min_threshold = round(_parse_float(data.get('min_threshold', 10.0), 'min_threshold'), 2)
        purchase_price = round(_parse_float(data.get('purchase_price', 0.0), 'purchase_price'), 2)
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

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
    _trigger_firebase_sync()

    return jsonify(ing.to_dict()), 201


@api_bp.route('/ingredients/<int:ing_id>', methods=['PUT'])
@roles_required('Manager')
def update_ingredient(ing_id):
    ing = _get_or_404(Ingredient, ing_id)
    data = request.get_json(silent=True) or {}

    try:
        if 'name_en' in data and _clean_text(data['name_en']):
            ing.name_en = _clean_text(data['name_en'])
        if 'name_ar' in data and _clean_text(data['name_ar']):
            ing.name_ar = _clean_text(data['name_ar'])
        if 'name_fr' in data and _clean_text(data['name_fr']):
            ing.name_fr = _clean_text(data['name_fr'])
        if 'unit' in data and _clean_text(data['unit']):
            ing.unit = _clean_text(data['unit'])
        if 'stock' in data:
            ing.stock = round(_parse_float(data['stock'], 'stock'), 2)
        if 'min_threshold' in data:
            ing.min_threshold = round(_parse_float(data['min_threshold'], 'min_threshold'), 2)
        if 'purchase_price' in data:
            ing.purchase_price = round(_parse_float(data['purchase_price'], 'purchase_price'), 2)
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    db.session.commit()
    _trigger_firebase_sync()
    return jsonify(ing.to_dict())


@api_bp.route('/ingredients/<int:ing_id>', methods=['DELETE'])
@roles_required('Manager')
def delete_ingredient(ing_id):
    ing = _get_or_404(Ingredient, ing_id)
    Recipe.query.filter_by(ingredient_id=ing_id).delete()
    InventoryLog.query.filter_by(ingredient_id=ing_id).delete()
    db.session.delete(ing)
    db.session.commit()
    _trigger_firebase_sync()
    return jsonify({'success': True})


@api_bp.route('/ingredients/<int:ing_id>/log', methods=['POST'])
@roles_required('Manager')
def log_ingredient_action(ing_id):
    ing = _get_or_404(Ingredient, ing_id)
    data = request.get_json(silent=True) or {}
    action_type = data.get('action_type', 'restock')

    if action_type not in ('restock', 'usage'):
        return jsonify({'error': 'Invalid action_type'}), 400

    try:
        qty = round(_parse_float(data.get('quantity', 0.0), 'quantity'), 2)
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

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

    log = InventoryLog(ingredient_id=ing.id, quantity_changed=qty_changed, action=log_action)
    db.session.add(log)
    db.session.commit()
    _trigger_firebase_sync()

    return jsonify({'ingredient': ing.to_dict(), 'log': log.to_dict()})


@api_bp.route('/recipes', methods=['GET'])
@roles_required('Manager')
def get_all_recipes():
    recipes = Recipe.query.options(selectinload(Recipe.ingredient)).all()
    return jsonify([r.to_dict() for r in recipes])


@api_bp.route('/recipes/dish/<int:dish_id>', methods=['GET'])
@roles_required('Manager')
def get_dish_recipes(dish_id):
    dish = _get_or_404(Dish, dish_id)
    recipes = Recipe.query.options(selectinload(Recipe.ingredient)).filter_by(dish_id=dish_id).all()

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
@roles_required('Manager')
def add_or_update_dish_recipe(dish_id):
    _get_or_404(Dish, dish_id)
    data = request.get_json(silent=True) or {}

    try:
        ingredient_id = _parse_int(data.get('ingredient_id'), 'ingredient_id')
        quantity = round(_parse_float(data.get('quantity', 0.0), 'quantity'), 3)
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    if quantity <= 0 or not db.session.get(Ingredient, ingredient_id):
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
@roles_required('Manager')
def remove_ingredient_from_dish(dish_id, ingredient_id):
    Recipe.query.filter_by(dish_id=dish_id, ingredient_id=ingredient_id).delete()
    db.session.commit()
    return jsonify({'success': True})


def _build_inventory_summary_payload(args, default_period='today'):
    period, start_dt, end_dt, start_label, end_label, _ = _resolve_date_window(
        args, default_period=default_period
    )

    ingredients = Ingredient.query.order_by(Ingredient.id.asc()).all()
    sales_by_ing, manual_by_ing = _compute_ingredient_usage_window(start_dt, end_dt)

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

        used_today = round(sales_by_ing.get(ing.id, 0.0) + manual_by_ing.get(ing.id, 0.0), 2)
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

    return {
        'period': period,
        'start_date': start_label,
        'end_date': end_label,
        'total_daily_cost': round(total_daily_cost, 2),
        'items_used_count': items_used_count,
        'total_ingredients_count': len(ingredients),
        'low_stock_count': low_stock_count,
        'out_of_stock_count': out_of_stock_count,
        'ingredients': ingredient_breakdown
    }


@api_bp.route('/inventory/daily-summary', methods=['GET'])
@roles_required('Manager')
def get_daily_inventory_summary():
    try:
        payload = _build_inventory_summary_payload(request.args, default_period='today')
    except ValueError as err:
        return jsonify({'error': str(err)}), 400
    return jsonify(payload)


# --- RESTAURANT TABLE MANAGEMENT ---
@api_bp.route('/tables', methods=['GET'])
@token_required
def get_all_tables():
    tables = RestaurantTable.query.options(
        selectinload(RestaurantTable.current_order).selectinload(Order.items).selectinload(OrderItem.dish)
    ).order_by(RestaurantTable.table_number.asc()).all()
    return jsonify([t.to_dict() for t in tables])


@api_bp.route('/tables', methods=['POST'])
@roles_required('Manager')
def add_table():
    data = request.get_json(silent=True) or {}
    try:
        table_num = _parse_int(data.get('table_number'), 'table_number')
        capacity = _parse_int(data.get('capacity', 4), 'capacity')
    except ValueError as err:
        return jsonify({'error': str(err)}), 400

    if table_num <= 0 or capacity <= 0:
        return jsonify({'error': 'Table number and capacity must be positive'}), 400

    if RestaurantTable.query.filter_by(table_number=table_num).first():
        return jsonify({'error': f'Table #{table_num} already exists'}), 400

    new_table = RestaurantTable(table_number=table_num, capacity=capacity, status='Available')
    db.session.add(new_table)
    db.session.commit()
    return jsonify(new_table.to_dict()), 201


@api_bp.route('/tables/<int:table_id>/status', methods=['PUT'])
@roles_required('Manager', 'Cashier')
def update_table_status(table_id):
    table = _get_or_404(RestaurantTable, table_id)
    data = request.get_json(silent=True) or {}
    new_status = data.get('status', 'Available')

    if new_status not in VALID_TABLE_STATUSES:
        return jsonify({'error': 'Invalid table status'}), 400

    table.status = new_status
    if new_status in ('Available', 'Cleaning'):
        table.current_order_id = None

    db.session.commit()
    _trigger_firebase_sync()
    return jsonify(table.to_dict())


@api_bp.route('/tables/<int:table_id>', methods=['DELETE'])
@roles_required('Manager')
def delete_table(table_id):
    table = _get_or_404(RestaurantTable, table_id)
    if table.status == 'Occupied':
        return jsonify({'error': 'Cannot delete an occupied table. Clear it first.'}), 400
    Order.query.filter_by(table_id=table_id).update({'table_id': None})
    db.session.delete(table)
    db.session.commit()
    return jsonify({'success': True})


# --- PRINTER & SYSTEM SETTINGS ---
@api_bp.route('/settings', methods=['GET'])
@token_required
def get_settings():
    settings = AppSetting.query.all()
    res = {s.key: s.value for s in settings}
    res.setdefault('kitchen_printer_ip', '192.168.123.100')
    res.setdefault('kitchen_printer_port', '9100')
    res.setdefault('kitchen_printer_enabled', 'true')
    res.setdefault('firebase_sync_enabled', 'false')
    res.setdefault('firebase_db_url', '')
    res.setdefault('firebase_auth_token', '')
    res.setdefault('firebase_branch_id', 'main')
    return jsonify(res)


@api_bp.route('/settings', methods=['POST'])
@roles_required('Manager')
def save_settings():
    data = request.get_json(silent=True) or {}
    allowed_keys = {
        'kitchen_printer_ip',
        'kitchen_printer_port',
        'kitchen_printer_enabled',
        'firebase_sync_enabled',
        'firebase_db_url',
        'firebase_auth_token',
        'firebase_branch_id',
    }
    for k, v in data.items():
        if k in allowed_keys:
            if k == 'kitchen_printer_port':
                try:
                    p = _parse_int(v, 'kitchen_printer_port')
                    if not (1 <= p <= 65535):
                        return jsonify({'error': 'Port must be between 1 and 65535'}), 400
                except ValueError as err:
                    return jsonify({'error': str(err)}), 400
            elif k == 'firebase_db_url':
                cleaned_url = _clean_text(v)
                if cleaned_url:
                    norm = normalize_firebase_base_url(cleaned_url)
                    if not norm:
                        return jsonify({'error': 'Invalid Firebase Database URL (expected https://...)'}), 400
                    v = norm
                else:
                    v = ''
            elif k == 'firebase_branch_id':
                v = sanitize_branch_id(v)
            AppSetting.set_val(k, v)
    settings = AppSetting.query.all()
    res = {s.key: s.value for s in settings}
    res.setdefault('kitchen_printer_ip', '192.168.123.100')
    res.setdefault('kitchen_printer_port', '9100')
    res.setdefault('kitchen_printer_enabled', 'true')
    res.setdefault('firebase_sync_enabled', 'false')
    res.setdefault('firebase_db_url', '')
    res.setdefault('firebase_auth_token', '')
    res.setdefault('firebase_branch_id', 'main')
    return jsonify(res)


@api_bp.route('/firebase/sync-now', methods=['POST'])
@roles_required('Manager')
def sync_firebase_now():
    data = request.get_json(silent=True) or {}
    override = {}
    if 'db_url' in data and _clean_text(data.get('db_url')):
        override['db_url'] = _clean_text(data.get('db_url'))
    if 'auth_token' in data:
        override['auth_token'] = _clean_text(data.get('auth_token'))
    if 'branch_id' in data and _clean_text(data.get('branch_id')):
        override['branch_id'] = _clean_text(data.get('branch_id'))

    app_obj = current_app._get_current_object()
    ok, msg, synced_at = push_firebase_snapshot(
        app_obj, _build_reports_payload, _build_inventory_summary_payload, override=override
    )
    return jsonify({
        'success': ok,
        'message': msg,
        'synced_at': synced_at
    }), (200 if ok else 400)


@api_bp.route('/print/thermal', methods=['POST'])
@roles_required('Manager', 'Cashier')
def print_thermal():
    data = request.get_json(silent=True) or {}
    order_number = data.get('order_number', 'N/A')
    return jsonify({
        'success': True,
        'printer': 'thermal',
        'order_number': order_number,
        'message': f'Receipt processed for order {order_number}'
    })


@api_bp.route('/print/kitchen', methods=['POST'])
@roles_required('Manager', 'Cashier')
def print_kitchen():
    data = request.get_json(silent=True) or {}
    order_number = data.get('order_number', 'N/A')
    if AppSetting.get_val('kitchen_printer_enabled', 'true').strip().lower() == 'true':
        k_ip = AppSetting.get_val('kitchen_printer_ip', '192.168.123.100')
        try:
            k_port = int(AppSetting.get_val('kitchen_printer_port', '9100') or '9100')
        except ValueError:
            k_port = 9100
        print_kitchen_async(data, k_ip, k_port)
    return jsonify({
        'success': True,
        'printer': 'kitchen',
        'order_number': order_number
    })


@api_bp.route('/print/test-kitchen', methods=['POST'])
@roles_required('Manager')
def test_kitchen_print_endpoint():
    data = request.get_json(silent=True) or {}
    ip = _clean_text(data.get('ip')) or AppSetting.get_val('kitchen_printer_ip', '192.168.123.100')
    try:
        port = _parse_int(data.get('port') or AppSetting.get_val('kitchen_printer_port', '9100'), 'port')
    except ValueError as err:
        return jsonify({'success': False, 'message': str(err)}), 400

    success, msg = test_kitchen_printer(ip, port)
    return jsonify({
        'success': success,
        'message': msg,
        'ip': ip,
        'port': port
    }), (200 if success else 400)
