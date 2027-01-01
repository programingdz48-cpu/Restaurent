use std::{
    io::Write,
    net::{SocketAddr, TcpStream, ToSocketAddrs},
    thread,
    time::Duration,
};

use chrono::Local;

const ESC: u8 = 0x1b;
const GS: u8 = 0x1d;

const INIT_PRINTER: &[u8] = &[ESC, b'@'];
const ALIGN_LEFT: &[u8] = &[ESC, b'a', 0x00];
const ALIGN_CENTER: &[u8] = &[ESC, b'a', 0x01];
const BOLD_ON: &[u8] = &[ESC, b'E', 0x01];
const BOLD_OFF: &[u8] = &[ESC, b'E', 0x00];
const DOUBLE_SIZE: &[u8] = &[GS, b'!', 0x11];
const DOUBLE_HEIGHT: &[u8] = &[GS, b'!', 0x01];
const NORMAL_SIZE: &[u8] = &[GS, b'!', 0x00];
const FEED_4_LINES: &[u8] = &[ESC, b'd', 0x04];
const CUT_PAPER: &[u8] = &[GS, b'V', 0x41, 0x03];
const BUZZER: &[u8] = &[ESC, b'B', 0x02, 0x02];

#[derive(Debug, Clone)]
pub struct KitchenTicketItem {
    pub name: String,
    pub quantity: i64,
    pub notes: Option<String>,
}

#[derive(Debug, Clone)]
pub struct KitchenTicketData {
    pub order_number: String,
    pub table_number: Option<i64>,
    pub order_type: String,
    pub time: Option<String>,
    pub date: Option<String>,
    pub items: Vec<KitchenTicketItem>,
    pub notes: Option<String>,
}

fn push_ascii_line(buf: &mut Vec<u8>, s: &str) {
    for ch in s.chars() {
        if ch.is_ascii() {
            buf.push(ch as u8);
        } else {
            buf.push(b'?');
        }
    }
    buf.push(b'\n');
}

pub fn build_kitchen_ticket_bytes(order: &KitchenTicketData) -> Vec<u8> {
    let mut buf = Vec::with_capacity(512);

    buf.extend_from_slice(INIT_PRINTER);
    buf.extend_from_slice(BUZZER);

    buf.extend_from_slice(ALIGN_CENTER);
    buf.extend_from_slice(BOLD_ON);
    buf.extend_from_slice(DOUBLE_SIZE);
    buf.extend_from_slice(b"*** KITCHEN TICKET ***\n");
    buf.extend_from_slice(NORMAL_SIZE);
    buf.extend_from_slice(BOLD_OFF);
    buf.extend_from_slice(b"==========================================\n");

    let order_num = if order.order_number.trim().is_empty() {
        "N/A"
    } else {
        order.order_number.trim()
    };
    buf.extend_from_slice(BOLD_ON);
    buf.extend_from_slice(DOUBLE_HEIGHT);
    push_ascii_line(&mut buf, &format!("ORDER #{}", order_num));
    buf.extend_from_slice(NORMAL_SIZE);
    buf.extend_from_slice(BOLD_OFF);

    if let Some(tbl) = order.table_number {
        buf.extend_from_slice(BOLD_ON);
        buf.extend_from_slice(DOUBLE_SIZE);
        push_ascii_line(&mut buf, &format!("TABLE #{}", tbl));
        buf.extend_from_slice(NORMAL_SIZE);
        buf.extend_from_slice(BOLD_OFF);
    } else {
        let ot = if order.order_type.trim().is_empty() {
            "DINE IN".to_string()
        } else {
            order.order_type.trim().to_uppercase()
        };
        buf.extend_from_slice(BOLD_ON);
        push_ascii_line(&mut buf, &format!("TYPE: {}", ot));
        buf.extend_from_slice(BOLD_OFF);
    }

    let now = Local::now();
    let time_str = order
        .time
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| now.format("%H:%M:%S").to_string());
    let date_str = order
        .date
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| now.format("%Y-%m-%d").to_string());

    push_ascii_line(&mut buf, &format!("Time: {} | Date: {}", time_str, date_str));
    buf.extend_from_slice(b"------------------------------------------\n");

    buf.extend_from_slice(ALIGN_LEFT);
    for item in &order.items {
        let name = if item.name.trim().is_empty() {
            "Item"
        } else {
            item.name.trim()
        };
        buf.extend_from_slice(BOLD_ON);
        buf.extend_from_slice(DOUBLE_SIZE);
        push_ascii_line(&mut buf, &format!("[{}x] {}", item.quantity, name));
        buf.extend_from_slice(NORMAL_SIZE);
        buf.extend_from_slice(BOLD_OFF);

        if let Some(notes) = &item.notes {
            let trimmed = notes.trim();
            if !trimmed.is_empty() {
                push_ascii_line(&mut buf, &format!("    * {}", trimmed));
            }
        }
    }

    if let Some(notes) = &order.notes {
        let trimmed = notes.trim();
        if !trimmed.is_empty() {
            buf.extend_from_slice(b"------------------------------------------\n");
            buf.extend_from_slice(BOLD_ON);
            push_ascii_line(&mut buf, &format!("NOTE: {}", trimmed));
            buf.extend_from_slice(BOLD_OFF);
        }
    }

    buf.extend_from_slice(ALIGN_CENTER);
    buf.extend_from_slice(b"==========================================\n");
    buf.extend_from_slice(FEED_4_LINES);
    buf.extend_from_slice(CUT_PAPER);

    buf
}

pub fn send_raw_to_printer(
    ip: &str,
    port: u16,
    data: &[u8],
    timeout: Duration,
) -> Result<String, String> {
    let target = format!("{}:{}", ip.trim(), port);
    let addr: SocketAddr = target
        .to_socket_addrs()
        .map_err(|e| format!("Network printer error: {}", e))?
        .next()
        .ok_or_else(|| format!("Network printer error: unable to resolve {}", target))?;

    let mut stream = TcpStream::connect_timeout(&addr, timeout).map_err(|e| {
        if e.kind() == std::io::ErrorKind::TimedOut {
            format!(
                "Connection timed out (Check printer power & cable at {}:{})",
                ip, port
            )
        } else if e.kind() == std::io::ErrorKind::ConnectionRefused {
            format!(
                "Connection refused at {}:{} (Printer not ready or port 9100 closed)",
                ip, port
            )
        } else {
            format!("Network printer error: {}", e)
        }
    })?;

    let _ = stream.set_write_timeout(Some(timeout));
    let _ = stream.set_read_timeout(Some(timeout));
    stream
        .write_all(data)
        .map_err(|e| format!("Network printer error: {}", e))?;
    Ok("Printed successfully".to_string())
}

pub fn print_kitchen_async(order: KitchenTicketData, ip: String, port: u16) {
    let _ = thread::Builder::new()
        .name("kitchen-printer".to_string())
        .spawn(move || {
            let payload = build_kitchen_ticket_bytes(&order);
            match send_raw_to_printer(&ip, port, &payload, Duration::from_millis(2500)) {
                Ok(_) => eprintln!(
                    "[KITCHEN PRINTER] Sent ticket for #{} to {}:{}",
                    order.order_number, ip, port
                ),
                Err(msg) => eprintln!("[KITCHEN PRINTER WARNING] {}", msg),
            }
        });
}

pub fn test_kitchen_printer(ip: &str, port: u16) -> Result<String, String> {
    let mut buf = Vec::with_capacity(256);
    buf.extend_from_slice(INIT_PRINTER);
    buf.extend_from_slice(BUZZER);
    buf.extend_from_slice(ALIGN_CENTER);
    buf.extend_from_slice(BOLD_ON);
    buf.extend_from_slice(DOUBLE_SIZE);
    buf.extend_from_slice(b"*** PRINTER TEST OK ***\n");
    buf.extend_from_slice(NORMAL_SIZE);
    buf.extend_from_slice(BOLD_OFF);
    buf.extend_from_slice(b"==========================================\n");
    push_ascii_line(&mut buf, &format!("PRINTER IP: {}", ip));
    push_ascii_line(&mut buf, &format!("PORT: {}", port));
    push_ascii_line(&mut buf, "STATUS: CONNECTED & WORKING!");
    push_ascii_line(
        &mut buf,
        &format!("DATE: {}", Local::now().format("%Y-%m-%d %H:%M:%S")),
    );
    buf.extend_from_slice(b"==========================================\n");
    buf.extend_from_slice(FEED_4_LINES);
    buf.extend_from_slice(CUT_PAPER);

    send_raw_to_printer(ip, port, &buf, Duration::from_secs(3))
}
