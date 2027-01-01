use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use chrono::{Duration as ChronoDuration, Utc};
use rusqlite::Connection;
use serde_json::{json, Value};

use crate::{
    db::{format_utc_iso, DbPool},
    routes::{
        compute_daily_inventory_payload, compute_reports_payload, server_tz_offset_minutes,
        setting_or_default, PeriodFilterQuery,
    },
};

static SYNC_PENDING: AtomicBool = AtomicBool::new(false);

pub fn sanitize_branch_id(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if cleaned.is_empty() {
        "main".to_string()
    } else {
        cleaned
    }
}

pub fn normalize_firebase_base_url(raw: &str) -> Option<String> {
    let mut url = raw.trim().trim_end_matches('/').to_string();
    if url.is_empty() {
        return None;
    }
    if url.ends_with(".json") {
        url = url[..url.len() - 5].trim_end_matches('/').to_string();
    }
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return None;
    }
    let after_scheme = url.split("://").nth(1).unwrap_or("");
    if after_scheme.is_empty() || after_scheme.starts_with('/') {
        return None;
    }
    Some(url)
}

pub fn build_snapshot(conn: &Connection, branch_id: &str) -> Result<Value, String> {
    let tz_offset_min = server_tz_offset_minutes();
    let tz_str = tz_offset_min.to_string();
    let now_local = Utc::now().naive_utc() - ChronoDuration::minutes(tz_offset_min);
    let cur_month = now_local.format("%Y-%m").to_string();

    let q_today = PeriodFilterQuery {
        period: Some("today".to_string()),
        date: None,
        month: None,
        start_date: None,
        end_date: None,
        tz_offset: Some(tz_str.clone()),
    };
    let q_month = PeriodFilterQuery {
        period: None,
        date: None,
        month: Some(cur_month),
        start_date: None,
        end_date: None,
        tz_offset: Some(tz_str.clone()),
    };
    let q_all = PeriodFilterQuery {
        period: Some("all".to_string()),
        date: None,
        month: None,
        start_date: None,
        end_date: None,
        tz_offset: Some(tz_str),
    };

    let reports_today =
        compute_reports_payload(conn, &q_today, "today").map_err(|e| format!("{e:?}"))?;
    let reports_month =
        compute_reports_payload(conn, &q_month, "all").map_err(|e| format!("{e:?}"))?;
    let reports_all =
        compute_reports_payload(conn, &q_all, "all").map_err(|e| format!("{e:?}"))?;
    let inventory =
        compute_daily_inventory_payload(conn, &q_today).map_err(|e| format!("{e:?}"))?;

    let mut tables = Vec::new();
    {
        let mut stmt = conn
            .prepare(
                "SELECT id, table_number, capacity, status, current_order_id
                 FROM restaurant_tables ORDER BY table_number ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "table_number": r.get::<_, i64>(1)?,
                    "capacity": r.get::<_, i64>(2)?,
                    "status": r.get::<_, String>(3)?,
                    "current_order_id": r.get::<_, Option<i64>>(4)?
                }))
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            tables.push(row.map_err(|e| e.to_string())?);
        }
    }

    let mut active_orders = Vec::new();
    {
        let mut stmt = conn
            .prepare(
                "SELECT o.id, o.order_number, o.status, o.order_type, o.table_number, o.total_amount, o.created_at,
                        COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.id), 0)
                 FROM orders o
                 WHERE o.status IN ('Pending', 'Preparing', 'Ready')
                 ORDER BY o.created_at DESC, o.id DESC
                 LIMIT 100",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                let raw_dt: Option<String> = r.get(6)?;
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "order_number": r.get::<_, String>(1)?,
                    "status": r.get::<_, String>(2)?,
                    "order_type": r.get::<_, String>(3)?,
                    "table_number": r.get::<_, Option<i64>>(4)?,
                    "total_amount": r.get::<_, f64>(5)?,
                    "created_at": format_utc_iso(raw_dt),
                    "items_count": r.get::<_, i64>(7)?
                }))
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            active_orders.push(row.map_err(|e| e.to_string())?);
        }
    }

    let synced_at = Utc::now().to_rfc3339();
    Ok(json!({
        "updated_at": synced_at,
        "branch_id": sanitize_branch_id(branch_id),
        "reports_today": reports_today,
        "reports_month": reports_month,
        "reports_all": reports_all,
        "inventory": inventory,
        "tables": tables,
        "active_orders": active_orders
    }))
}

pub fn push_snapshot(
    pool: &DbPool,
    override_url: Option<&str>,
    override_token: Option<&str>,
    override_branch: Option<&str>,
) -> Result<String, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let raw_url = override_url
        .map(|s| s.to_string())
        .unwrap_or_else(|| setting_or_default(&conn, "firebase_db_url", ""));
    let base_url = normalize_firebase_base_url(&raw_url)
        .ok_or_else(|| "Invalid or missing Firebase Database URL".to_string())?;

    let raw_branch = override_branch
        .map(|s| s.to_string())
        .unwrap_or_else(|| setting_or_default(&conn, "firebase_branch_id", "main"));
    let branch_id = sanitize_branch_id(&raw_branch);

    let auth_token = override_token
        .map(|s| s.to_string())
        .unwrap_or_else(|| setting_or_default(&conn, "firebase_auth_token", ""));
    let auth_trimmed = auth_token.trim();

    let snapshot = build_snapshot(&conn, &branch_id)?;
    let synced_at = snapshot["updated_at"]
        .as_str()
        .unwrap_or_default()
        .to_string();
    drop(conn);

    let safe_url = format!("{base_url}/restoflow/{branch_id}/snapshot.json");
    let target_url = if auth_trimmed.is_empty() {
        safe_url
    } else {
        format!("{safe_url}?auth={auth_trimmed}")
    };

    let body = serde_json::to_string(&snapshot).map_err(|e| e.to_string())?;
    let resp = ureq::put(&target_url)
        .timeout(Duration::from_secs(6))
        .set("Content-Type", "application/json")
        .send_string(&body);

    match resp {
        Ok(r) if (200..300).contains(&r.status()) => Ok(synced_at),
        Ok(r) => Err(format!("Firebase returned HTTP {}", r.status())),
        Err(ureq::Error::Status(code, _)) => Err(format!("Firebase HTTP {code}")),
        Err(ureq::Error::Transport(err)) => Err(format!("Firebase connection error: {err}")),
    }
}

pub fn schedule_sync(pool: &DbPool) {
    let should_sync = if let Ok(conn) = pool.get() {
        let enabled = setting_or_default(&conn, "firebase_sync_enabled", "false")
            .trim()
            .eq_ignore_ascii_case("true");
        let url_ok =
            normalize_firebase_base_url(&setting_or_default(&conn, "firebase_db_url", ""))
                .is_some();
        enabled && url_ok
    } else {
        false
    };

    if !should_sync {
        return;
    }

    if SYNC_PENDING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_ok()
    {
        let pool_clone = pool.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            SYNC_PENDING.store(false, Ordering::SeqCst);
            let _ = push_snapshot(&pool_clone, None, None, None);
        });
    }
}
