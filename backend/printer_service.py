import socket
import threading
from datetime import datetime

# ── ESC/POS HARDWARE COMMANDS ────────────────────────────────────────────────
ESC = b'\x1b'
GS = b'\x1d'

INIT_PRINTER = ESC + b'@'
ALIGN_LEFT = ESC + b'a\x00'
ALIGN_CENTER = ESC + b'a\x01'
ALIGN_RIGHT = ESC + b'a\x02'

BOLD_ON = ESC + b'E\x01'
BOLD_OFF = ESC + b'E\x00'

DOUBLE_SIZE = GS + b'!\x11'       # 2x width + 2x height
DOUBLE_HEIGHT = GS + b'!\x01'     # 1x width + 2x height
NORMAL_SIZE = GS + b'!\x00'

FEED_3_LINES = ESC + b'd\x03'
FEED_4_LINES = ESC + b'd\x04'
CUT_PAPER = GS + b'V\x41\x03'      # Partial cut with paper feed
BUZZER = ESC + b'B\x02\x02'        # Beep 2 times (kitchen buzzer alert)


def build_kitchen_ticket_bytes(order_data):
    """
    Construct high-contrast ESC/POS binary payload for thermal kitchen network printer (80mm).
    """
    buf = bytearray()
    
    # 1. Initialize printer and beep buzzer
    buf += INIT_PRINTER
    buf += BUZZER
    
    # 2. Header
    buf += ALIGN_CENTER
    buf += BOLD_ON + DOUBLE_SIZE
    buf += b"*** KITCHEN TICKET ***\n"
    buf += NORMAL_SIZE + BOLD_OFF
    buf += b"==========================================\n"
    
    # 3. Order & Table Info (Extra bold & large for chefs)
    order_num = str(order_data.get('order_number') or 'N/A')
    buf += BOLD_ON + DOUBLE_HEIGHT
    buf += f"ORDER #{order_num}\n".encode('ascii', 'replace')
    buf += NORMAL_SIZE + BOLD_OFF
    
    table_num = order_data.get('table_number')
    order_type = str(order_data.get('order_type') or 'Dine in').upper()
    if table_num:
        buf += BOLD_ON + DOUBLE_SIZE
        buf += f"TABLE #{table_num}\n".encode('ascii', 'replace')
        buf += NORMAL_SIZE + BOLD_OFF
    else:
        buf += BOLD_ON + f"TYPE: {order_type}\n".encode('ascii', 'replace') + BOLD_OFF
        
    time_str = order_data.get('time') or datetime.now().strftime("%H:%M:%S")
    date_str = order_data.get('date') or datetime.now().strftime("%Y-%m-%d")
    buf += f"Time: {time_str} | Date: {date_str}\n".encode('ascii', 'replace')
    buf += b"------------------------------------------\n"
    
    # 4. Kitchen Items List (Large text for readability across the kitchen)
    buf += ALIGN_LEFT
    items = order_data.get('items', [])
    for item in items:
        qty = item.get('quantity', 1)
        name = item.get('name') or item.get('name_en') or item.get('dish_name_en') or 'Item'
        
        buf += BOLD_ON + DOUBLE_SIZE
        buf += f"[{qty}x] {name}\n".encode('ascii', 'replace')
        buf += NORMAL_SIZE + BOLD_OFF
        
        notes = item.get('notes')
        if notes:
            buf += f"    * {notes}\n".encode('ascii', 'replace')
            
    # 5. Order-level Notes
    order_notes = order_data.get('notes') or order_data.get('address')
    if order_notes:
        buf += b"------------------------------------------\n"
        buf += BOLD_ON + f"NOTE: {order_notes}\n".encode('ascii', 'replace') + BOLD_OFF
        
    # 6. Footer & Cut
    buf += ALIGN_CENTER
    buf += b"==========================================\n"
    buf += FEED_4_LINES
    buf += CUT_PAPER
    
    return bytes(buf)


def send_raw_to_printer(ip, port, data_bytes, timeout=2.5):
    """
    Open raw TCP socket to ESC/POS network thermal printer (port 9100) and send raw bytes.
    """
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(timeout)
            s.connect((ip, int(port)))
            s.sendall(data_bytes)
            return True, "Printed successfully"
    except socket.timeout:
        return False, f"Connection timed out (Check printer power & cable at {ip}:{port})"
    except ConnectionRefusedError:
        return False, f"Connection refused at {ip}:{port} (Printer not ready or port 9100 closed)"
    except Exception as e:
        return False, f"Network printer error: {str(e)}"


def print_kitchen_async(order_data, ip, port=9100):
    """
    Send ticket to kitchen printer in background daemon thread.
    Never blocks or slows down Flask HTTP response!
    """
    def _worker():
        try:
            payload = build_kitchen_ticket_bytes(order_data)
            success, msg = send_raw_to_printer(ip, port, payload)
            if success:
                print(f"[KITCHEN PRINTER] Sent ticket for #{order_data.get('order_number')} to {ip}:{port}")
            else:
                print(f"[KITCHEN PRINTER WARNING] {msg}")
        except Exception as ex:
            print(f"[KITCHEN PRINTER ERROR] {ex}")

    t = threading.Thread(target=_worker, daemon=True)
    t.start()


def test_kitchen_printer(ip, port=9100):
    """
    Synchronous test print to verify kitchen printer connectivity.
    """
    buf = bytearray()
    buf += INIT_PRINTER
    buf += BUZZER
    buf += ALIGN_CENTER
    buf += BOLD_ON + DOUBLE_SIZE
    buf += b"*** PRINTER TEST OK ***\n"
    buf += NORMAL_SIZE + BOLD_OFF
    buf += b"==========================================\n"
    buf += f"PRINTER IP: {ip}\n".encode('ascii', 'replace')
    buf += f"PORT: {port}\n".encode('ascii', 'replace')
    buf += f"STATUS: CONNECTED & WORKING!\n".encode('ascii', 'replace')
    buf += f"DATE: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n".encode('ascii', 'replace')
    buf += b"==========================================\n"
    buf += FEED_4_LINES
    buf += CUT_PAPER
    
    return send_raw_to_printer(ip, port, bytes(buf), timeout=3.0)
