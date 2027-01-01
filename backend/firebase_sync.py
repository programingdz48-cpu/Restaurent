from datetime import datetime, timedelta, timezone
import json
import re
import threading
import urllib.error
import urllib.parse
import urllib.request

from models import AppSetting, Order, RestaurantTable, format_utc_iso

_sync_lock = threading.Lock()
_pending_timer = None


def sanitize_branch_id(raw_branch):
    cleaned = re.sub(r'[^a-zA-Z0-9_-]', '', str(raw_branch or '').strip())
    return cleaned or 'main'


def normalize_firebase_base_url(raw_url):
    url = str(raw_url or '').strip().rstrip('/')
    if not url:
        return None
    if url.endswith('.json'):
        url = url[:-5].rstrip('/')
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ('https', 'http') or not parsed.netloc:
        return None
    return url


def build_snapshot(build_reports_fn, build_inventory_fn, branch_id='main', tz_offset=None):
    from routes import _server_tz_offset_minutes

    if tz_offset is None:
        tz_offset = _server_tz_offset_minutes()

    now_local = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=tz_offset)
    cur_month = now_local.strftime('%Y-%m')

    reports_today = build_reports_fn({'period': 'today', 'tz_offset': str(tz_offset)}, default_period='today')
    reports_month = build_reports_fn({'month': cur_month, 'tz_offset': str(tz_offset)}, default_period='all')
    reports_all = build_reports_fn({'period': 'all', 'tz_offset': str(tz_offset)}, default_period='all')
    inventory = build_inventory_fn({'period': 'today', 'tz_offset': str(tz_offset)})

    tables = [
        {
            'id': t.id,
            'table_number': t.table_number,
            'capacity': t.capacity,
            'status': t.status,
            'current_order_id': t.current_order_id,
        }
        for t in RestaurantTable.query.order_by(RestaurantTable.table_number.asc()).all()
    ]

    active_orders = [
        {
            'id': o.id,
            'order_number': o.order_number,
            'status': o.status,
            'order_type': o.order_type,
            'table_number': o.table_number,
            'total_amount': o.total_amount,
            'created_at': format_utc_iso(o.created_at),
            'items_count': sum(it.quantity for it in o.items),
        }
        for o in Order.query.filter(Order.status.in_(['Pending', 'Preparing', 'Ready']))
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(100)
        .all()
    ]

    synced_at = datetime.now(timezone.utc).isoformat()
    return {
        'updated_at': synced_at,
        'branch_id': sanitize_branch_id(branch_id),
        'reports_today': reports_today,
        'reports_month': reports_month,
        'reports_all': reports_all,
        'inventory': inventory,
        'tables': tables,
        'active_orders': active_orders,
    }


def push_firebase_snapshot(app, build_reports_fn, build_inventory_fn, override=None):
    override = override or {}
    with app.app_context():
        raw_url = override.get('db_url')
        if raw_url is None:
            raw_url = AppSetting.get_val('firebase_db_url', '')
        base_url = normalize_firebase_base_url(raw_url)
        if not base_url:
            return False, 'Invalid or missing Firebase Database URL', None

        raw_branch = override.get('branch_id')
        if raw_branch is None:
            raw_branch = AppSetting.get_val('firebase_branch_id', 'main')
        branch_id = sanitize_branch_id(raw_branch)

        auth_token = override.get('auth_token')
        if auth_token is None:
            auth_token = AppSetting.get_val('firebase_auth_token', '')
        auth_token = str(auth_token or '').strip()

        snapshot = build_snapshot(build_reports_fn, build_inventory_fn, branch_id=branch_id)
        safe_url = f"{base_url}/restoflow/{branch_id}/snapshot.json"
        target_url = f"{safe_url}?auth={urllib.parse.quote(auth_token)}" if auth_token else safe_url

        payload = json.dumps(snapshot, ensure_ascii=False).encode('utf-8')
        req = urllib.request.Request(
            target_url,
            data=payload,
            headers={'Content-Type': 'application/json'},
            method='PUT',
        )
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                if 200 <= resp.status < 300:
                    return True, 'Firebase sync succeeded', snapshot['updated_at']
                return False, f'Firebase returned HTTP {resp.status}', None
        except urllib.error.HTTPError as err:
            return False, f'Firebase HTTP {err.code}: {err.reason}', None
        except Exception as err:
            return False, f'Firebase connection error: {err}', None


def schedule_firebase_sync(app, build_reports_fn, build_inventory_fn):
    global _pending_timer
    try:
        enabled = AppSetting.get_val('firebase_sync_enabled', 'false').strip().lower() == 'true'
        db_url = normalize_firebase_base_url(AppSetting.get_val('firebase_db_url', ''))
    except Exception:
        return
    if not enabled or not db_url:
        return

    def _run():
        global _pending_timer
        with _sync_lock:
            _pending_timer = None
        try:
            push_firebase_snapshot(app, build_reports_fn, build_inventory_fn)
        except Exception:
            pass

    with _sync_lock:
        if _pending_timer is not None:
            _pending_timer.cancel()
        _pending_timer = threading.Timer(1.5, _run)
        _pending_timer.daemon = True
        _pending_timer.start()
