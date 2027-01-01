use std::{
    fs,
    path::PathBuf,
    sync::Arc,
};

use axum::{
    body::{to_bytes, Body},
    http::{header, Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

use crate::{
    auth::{RateLimiter, LOGIN_RATE_LIMIT_MAX},
    build_app, db,
    routes::AppState,
};

struct TempTestEnv {
    dir: PathBuf,
    app: axum::Router,
}

impl TempTestEnv {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("restoflow_rust_test_{}", Uuid::new_v4().simple()));
        let upload_dir = dir.join("uploads");
        fs::create_dir_all(&upload_dir).expect("create temp test dir");
        let db_path = dir.join("restoflow.db");
        let pool = db::init_pool(&db_path).expect("init sqlite pool");

        let state = Arc::new(AppState {
            pool,
            secret: b"test_secret_key_for_rust_unit_tests_32bytes!".to_vec(),
            upload_dir,
            rate_limiter: RateLimiter::new(),
        });

        Self {
            dir,
            app: build_app(state),
        }
    }
}

impl Drop for TempTestEnv {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

async fn send_req(
    app: &axum::Router,
    method: &str,
    uri: &str,
    cookie: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, axum::http::HeaderMap, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(c) = cookie {
        builder = builder.header(header::COOKIE, c);
    }
    let req_body = match body {
        Some(v) => {
            builder = builder.header(header::CONTENT_TYPE, "application/json");
            Body::from(v.to_string())
        }
        None => Body::empty(),
    };
    let resp = app
        .clone()
        .oneshot(builder.body(req_body).expect("build request"))
        .await
        .expect("oneshot response");

    let status = resp.status();
    let headers = resp.headers().clone();
    let bytes = to_bytes(resp.into_body(), 2 * 1024 * 1024)
        .await
        .expect("read body");
    let json_val = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, headers, json_val)
}

async fn login_cookie(app: &axum::Router, username: &str, password: &str) -> String {
    let (status, headers, _) = send_req(
        app,
        "POST",
        "/api/auth/login",
        None,
        Some(json!({ "username": username, "password": password })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "login failed for {username}");
    let raw = headers
        .get(header::SET_COOKIE)
        .expect("Set-Cookie header")
        .to_str()
        .expect("cookie ascii");
    assert!(raw.contains("HttpOnly"));
    raw.split(';').next().unwrap().to_string()
}

#[tokio::test]
async fn embedded_frontend_serves_html() {
    let env = TempTestEnv::new();
    let resp = env
        .app
        .clone()
        .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = to_bytes(resp.into_body(), 1024 * 1024).await.unwrap();
    let html = String::from_utf8_lossy(&body);
    assert!(html.contains("RestoFlow"));
}

#[tokio::test]
async fn auth_cookie_logout_and_rate_limit() {
    let env = TempTestEnv::new();

    // Unauthenticated blocked
    let (st, _, _) = send_req(&env.app, "GET", "/api/dishes", None, None).await;
    assert_eq!(st, StatusCode::UNAUTHORIZED);

    // Login & /me via HttpOnly cookie
    let cookie = login_cookie(&env.app, "manager", "123").await;
    let (me_st, _, me_json) = send_req(&env.app, "GET", "/api/auth/me", Some(&cookie), None).await;
    assert_eq!(me_st, StatusCode::OK);
    assert_eq!(me_json["user"]["username"], "manager");

    // Logout clears cookie
    let (out_st, out_hdrs, _) = send_req(&env.app, "POST", "/api/auth/logout", Some(&cookie), None).await;
    assert_eq!(out_st, StatusCode::OK);
    assert!(out_hdrs
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("Max-Age=0"));

    // Rate limit
    for _ in 0..LOGIN_RATE_LIMIT_MAX {
        let (bad_st, _, _) = send_req(
            &env.app,
            "POST",
            "/api/auth/login",
            None,
            Some(json!({ "username": "cashier", "password": "wrong" })),
        )
        .await;
        assert_eq!(bad_st, StatusCode::UNAUTHORIZED);
    }
    let (limit_st, _, _) = send_req(
        &env.app,
        "POST",
        "/api/auth/login",
        None,
        Some(json!({ "username": "cashier", "password": "123" })),
    )
    .await;
    assert_eq!(limit_st, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn rbac_orders_kds_reports_and_users() {
    let env = TempTestEnv::new();
    let mgr = login_cookie(&env.app, "manager", "123").await;
    let cas = login_cookie(&env.app, "cashier", "123").await;
    let chf = login_cookie(&env.app, "chef", "123").await;

    // Cashier forbidden from reports & users
    assert_eq!(send_req(&env.app, "GET", "/api/reports", Some(&cas), None).await.0, StatusCode::FORBIDDEN);
    assert_eq!(send_req(&env.app, "GET", "/api/users", Some(&cas), None).await.0, StatusCode::FORBIDDEN);

    // Chef forbidden from creating orders
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/orders",
            Some(&chf),
            Some(json!({ "items": [{ "dish_id": 1, "quantity": 1 }] })),
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );

    // Server-side price calculation (Beef Steak seeded at 62.00 * 2 = 124.00, tax 0.0, discount 5.00 => 119.00)
    let (ord_st, _, ord_json) = send_req(
        &env.app,
        "POST",
        "/api/orders",
        Some(&cas),
        Some(json!({
            "order_type": "Dine in",
            "items": [{ "dish_id": 1, "quantity": 2 }],
            "discount": 5.0,
            "payment_method": "Card"
        })),
    )
    .await;
    assert_eq!(ord_st, StatusCode::CREATED);
    assert_eq!(ord_json["order"]["tax"], 0.0);
    assert_eq!(ord_json["order"]["total_amount"], 119.0);
    assert_eq!(ord_json["order"]["status"], "Pending");
    let order_id = ord_json["order"]["id"].as_i64().unwrap();

    // Chef updates status
    let (st_upd, _, upd_json) = send_req(
        &env.app,
        "PUT",
        &format!("/api/orders/{order_id}/status"),
        Some(&chf),
        Some(json!({ "status": "Preparing" })),
    )
    .await;
    assert_eq!(st_upd, StatusCode::OK);
    assert_eq!(upd_json["status"], "Preparing");

    // KDS query returns active orders only
    let (kds_st, _, kds_json) = send_req(
        &env.app,
        "GET",
        "/api/orders?status=Pending,Preparing,Ready&limit=200",
        Some(&chf),
        None,
    )
    .await;
    assert_eq!(kds_st, StatusCode::OK);
    let kds_arr = kds_json.as_array().unwrap();
    assert!(kds_arr.iter().all(|o| o["status"] != "Served"));

    // Reports periods
    for p in ["today", "week", "month", "all"] {
        let (rp_st, _, rp_json) = send_req(&env.app, "GET", &format!("/api/reports?period={p}"), Some(&mgr), None).await;
        assert_eq!(rp_st, StatusCode::OK);
        assert_eq!(rp_json["period"], p);
    }

    // Staff CRUD
    let (cu_st, _, cu_json) = send_req(
        &env.app,
        "POST",
        "/api/users",
        Some(&mgr),
        Some(json!({ "username": "staff2", "name": "Sara", "role": "Cashier", "password": "abc" })),
    )
    .await;
    assert_eq!(cu_st, StatusCode::CREATED);
    let new_uid = cu_json["id"].as_i64().unwrap();
    assert_eq!(
        send_req(&env.app, "DELETE", &format!("/api/users/{new_uid}"), Some(&mgr), None)
            .await
            .0,
        StatusCode::OK
    );
}

#[tokio::test]
async fn delivery_tables_station_and_server_info() {
    let env = TempTestEnv::new();
    let mgr = login_cookie(&env.app, "manager", "123").await;
    let cas = login_cookie(&env.app, "cashier", "123").await;

    // Disable network printer & verify Firebase settings validation
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/settings",
            Some(&mgr),
            Some(json!({
                "kitchen_printer_enabled": "false",
                "firebase_sync_enabled": false,
                "firebase_db_url": "https://demo-restoflow-default-rtdb.firebaseio.com/",
                "firebase_branch_id": "branch #1"
            })),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/settings",
            Some(&mgr),
            Some(json!({ "firebase_db_url": "invalid-url" })),
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        send_req(&env.app, "POST", "/api/settings", Some(&mgr), Some(json!({ "firebase_db_url": "" }))).await.0,
        StatusCode::OK
    );
    assert_eq!(
        send_req(&env.app, "POST", "/api/firebase/sync-now", Some(&mgr), Some(json!({}))).await.0,
        StatusCode::BAD_REQUEST
    );

    // Offline ipconfig /all parser excludes VirtualBox and detects Wi-Fi + Hotspot
    let sample_ipconfig = "\
Ethernet adapter Ethernet 3:
   Description . . . . . . . . . . . : VirtualBox Host-Only Ethernet Adapter
   IPv4 Address. . . . . . . . . . . : 192.168.56.1(Preferred)

Wireless LAN adapter Local Area Connection* 1:
   Description . . . . . . . . . . . : Microsoft Wi-Fi Direct Virtual Adapter
   IPv4 Address. . . . . . . . . . . : 192.168.137.1(Preferred)

Wireless LAN adapter Wi-Fi:
   Description . . . . . . . . . . . : Intel(R) Centrino(R) Ultimate-N 6300 AGN
   IPv4 Address. . . . . . . . . . . : 192.168.1.3(Preferred)
";
    let parsed_ifaces = crate::routes::parse_ipconfig_all(sample_ipconfig);
    assert_eq!(parsed_ifaces.len(), 2);
    assert_eq!(parsed_ifaces[0].0, "wifi");
    assert_eq!(parsed_ifaces[0].2, "192.168.1.3");
    assert_eq!(parsed_ifaces[1].0, "hotspot");
    assert_eq!(parsed_ifaces[1].2, "192.168.137.1");

    // Server info endpoint returns interface + respects ?port=5173
    let (srv_st, _, srv_json) = send_req(&env.app, "GET", "/api/server-info?port=5173", Some(&mgr), None).await;
    assert_eq!(srv_st, StatusCode::OK);
    assert!(!srv_json["interfaces"].as_array().unwrap().is_empty());
    assert!(srv_json["frontend_url"].as_str().unwrap().ends_with(":5173"));
    assert!(srv_json["interfaces"].as_array().unwrap().iter().all(|i| i["ip"] != "192.168.56.1"));

    // Delivery requires phone
    let (bad_del_st, _, _) = send_req(
        &env.app,
        "POST",
        "/api/orders",
        Some(&cas),
        Some(json!({
            "order_type": "Delivery",
            "address": "Algiers Center",
            "items": [{ "dish_id": 1, "quantity": 1 }]
        })),
    )
    .await;
    assert_eq!(bad_del_st, StatusCode::BAD_REQUEST);

    // Valid Delivery order
    let (del_st, _, del_json) = send_req(
        &env.app,
        "POST",
        "/api/orders",
        Some(&cas),
        Some(json!({
            "order_type": "Delivery",
            "phone": "0550112233",
            "address": "Hydra",
            "customer_name": "Ali",
            "items": [{ "dish_id": 1, "quantity": 1 }]
        })),
    )
    .await;
    assert_eq!(del_st, StatusCode::CREATED);
    assert_eq!(del_json["order"]["phone"], "0550112233");
    assert_eq!(del_json["order"]["items"][0]["station"], "kitchen");

    // Dine-in order links Table #2 -> Occupied -> Served -> Available
    let (tbl_ord_st, _, tbl_ord_json) = send_req(
        &env.app,
        "POST",
        "/api/orders",
        Some(&cas),
        Some(json!({
            "order_type": "Dine in",
            "table_number": 2,
            "items": [{ "dish_id": 5, "quantity": 1 }]
        })),
    )
    .await;
    assert_eq!(tbl_ord_st, StatusCode::CREATED);
    assert_eq!(tbl_ord_json["order"]["items"][0]["station"], "bar");
    let tbl_ord_id = tbl_ord_json["order"]["id"].as_i64().unwrap();

    let (tbls_st, _, tbls_json) = send_req(&env.app, "GET", "/api/tables", Some(&cas), None).await;
    assert_eq!(tbls_st, StatusCode::OK);
    let t2 = tbls_json
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["table_number"] == 2)
        .expect("table 2 seeded");
    assert_eq!(t2["status"], "Occupied");
    let t2_id = t2["id"].as_i64().unwrap();

    // Cashier marks Served -> table 2 becomes Served
    assert_eq!(
        send_req(
            &env.app,
            "PUT",
            &format!("/api/orders/{tbl_ord_id}/status"),
            Some(&cas),
            Some(json!({ "status": "Served" })),
        )
        .await
        .0,
        StatusCode::OK
    );

    let (_, _, tbls_after) = send_req(&env.app, "GET", "/api/tables", Some(&cas), None).await;
    let t2_after = tbls_after
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["table_number"] == 2)
        .unwrap();
    assert_eq!(t2_after["status"], "Served");

    // Clear table back to Available
    let (clr_st, _, clr_json) = send_req(
        &env.app,
        "PUT",
        &format!("/api/tables/{t2_id}/status"),
        Some(&cas),
        Some(json!({ "status": "Available" })),
    )
    .await;
    assert_eq!(clr_st, StatusCode::OK);
    assert_eq!(clr_json["status"], "Available");
    assert!(clr_json["current_order_id"].is_null());

    // Deleting a dish linked to existing orders returns 409 Conflict instead of FK 500
    assert_eq!(
        send_req(&env.app, "DELETE", "/api/dishes/1", Some(&mgr), None)
            .await
            .0,
        StatusCode::CONFLICT
    );

    // Deleting table 2 after clearing succeeds cleanly (nullifies table_id on historical orders)
    assert_eq!(
        send_req(&env.app, "DELETE", &format!("/api/tables/{t2_id}"), Some(&mgr), None)
            .await
            .0,
        StatusCode::OK
    );
}

#[tokio::test]
async fn inventory_recipes_stock_deduction_and_settings() {
    let env = TempTestEnv::new();
    let mgr = login_cookie(&env.app, "manager", "123").await;
    let cas = login_cookie(&env.app, "cashier", "123").await;

    // Disable network printer & verify Firebase settings validation
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/settings",
            Some(&mgr),
            Some(json!({
                "kitchen_printer_enabled": "false",
                "firebase_sync_enabled": false,
                "firebase_db_url": "https://demo-restoflow-default-rtdb.firebaseio.com/",
                "firebase_branch_id": "branch #1"
            })),
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/settings",
            Some(&mgr),
            Some(json!({ "firebase_db_url": "invalid-url" })),
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        send_req(&env.app, "POST", "/api/settings", Some(&mgr), Some(json!({ "firebase_db_url": "" }))).await.0,
        StatusCode::OK
    );
    assert_eq!(
        send_req(&env.app, "POST", "/api/firebase/sync-now", Some(&mgr), Some(json!({}))).await.0,
        StatusCode::BAD_REQUEST
    );

    // Create ingredient
    let (ing_st, _, ing_json) = send_req(
        &env.app,
        "POST",
        "/api/ingredients",
        Some(&mgr),
        Some(json!({
            "name_en": "Beef Cut",
            "name_ar": "لحم",
            "name_fr": "Boeuf",
            "stock": 5.0,
            "unit": "kg",
            "min_threshold": 1.0,
            "purchase_price": 2000.0
        })),
    )
    .await;
    assert_eq!(ing_st, StatusCode::CREATED);
    let ing_id = ing_json["id"].as_i64().unwrap();

    // Link recipe to dish 5 (Mix Fruits — no seeded orders today; 0.5 kg per serving)
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/recipes/dish/5",
            Some(&mgr),
            Some(json!({ "ingredient_id": ing_id, "quantity": 0.5 })),
        )
        .await
        .0,
        StatusCode::OK
    );

    // Verify recipe cost & margin endpoint
    let (rec_st, _, rec_json) = send_req(&env.app, "GET", "/api/recipes/dish/5", Some(&mgr), None).await;
    assert_eq!(rec_st, StatusCode::OK);
    assert_eq!(rec_json["estimated_cost"], 1000.0);

    // Cashier creates order for 2x dish 5 => deducts 1.0 kg (5.0 -> 4.0)
    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/orders",
            Some(&cas),
            Some(json!({
                "order_type": "Dine in",
                "table_number": 9999,
                "items": [{ "dish_id": 5, "quantity": 1 }]
            })),
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );

    assert_eq!(
        send_req(
            &env.app,
            "POST",
            "/api/orders",
            Some(&cas),
            Some(json!({
                "order_type": "Take away",
                "items": [{ "dish_id": 5, "quantity": 2 }]
            })),
        )
        .await
        .0,
        StatusCode::CREATED
    );

    // Daily summary reflects 1.0 used, 2000.0 cost
    let (sum_st, _, sum_json) = send_req(&env.app, "GET", "/api/inventory/daily-summary", Some(&mgr), None).await;
    assert_eq!(sum_st, StatusCode::OK);
    assert_eq!(sum_json["total_daily_cost"], 2000.0);
    assert_eq!(sum_json["ingredients"][0]["stock"], 4.0);
    assert_eq!(sum_json["ingredients"][0]["used_today"], 1.0);

    // Month filter & reports full product + daily + ingredient breakdown
    let cur_month = chrono::Utc::now().format("%Y-%m").to_string();
    let (rep_st, _, rep_json) = send_req(
        &env.app,
        "GET",
        &format!("/api/reports?month={cur_month}&tz_offset=0"),
        Some(&mgr),
        None,
    )
    .await;
    assert_eq!(rep_st, StatusCode::OK);
    assert_eq!(rep_json["period"], "month");
    assert!(!rep_json["product_consumption"].as_array().unwrap().is_empty());
    assert!(!rep_json["daily_breakdown"].as_array().unwrap().is_empty());
    assert_eq!(rep_json["summary"]["total_ingredient_cost"], 2000.0);
    assert_eq!(rep_json["ingredient_consumption"][0]["total_used"], 1.0);

    let (inv_m_st, _, inv_m_json) = send_req(
        &env.app,
        "GET",
        &format!("/api/inventory/daily-summary?month={cur_month}&tz_offset=0"),
        Some(&mgr),
        None,
    )
    .await;
    assert_eq!(inv_m_st, StatusCode::OK);
    assert_eq!(inv_m_json["period"], "month");
    assert_eq!(inv_m_json["total_daily_cost"], 2000.0);
}
