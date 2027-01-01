use std::{
    collections::{BTreeMap, HashMap},
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex, OnceLock},
    time::{Duration as StdDuration, Instant},
};
#[cfg(windows)]
use std::os::windows::process::CommandExt;

use axum::{
    extract::{ConnectInfo, Multipart, Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::{Datelike, Duration, Local, NaiveDate, Utc};
use image::{imageops::FilterType, GenericImageView};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    auth::{
        authenticate, generate_token, hash_password, is_password_hashed, require_roles,
        verify_password, RateLimiter, SESSION_COOKIE_NAME,
    },
    db::{format_utc_iso, DbPool},
    error::ApiError,
    models::{
        BestSellerDto, CategoryDto, DailyBreakdownDto, DailyInventorySummaryDto,
        DailySummaryIngredientDto, DishDto, DishRecipeItemDto, DishRecipeResponseDto,
        IngredientDto, InventoryLogDto, NetworkInterfaceDto, OrderDto, OrderItemDto,
        PeriodIngredientConsumptionDto, RecipeIngredientDto, ReportsResponseDto,
        ReportsSummaryDto, RestaurantTableDto, ServerInfoDto, UserDto,
    },
    printer::{print_kitchen_async, test_kitchen_printer, KitchenTicketData, KitchenTicketItem},
};

pub struct AppState {
    pub pool: DbPool,
    pub secret: Vec<u8>,
    pub upload_dir: PathBuf,
    pub rate_limiter: RateLimiter,
}

pub type SharedState = Arc<AppState>;

const SERVER_INFO_TTL: StdDuration = StdDuration::from_secs(60);

struct CachedIface {
    iface_type: String,
    alias: String,
    ip: String,
    label_ar: String,
    label_en: String,
    label_fr: String,
}

fn server_info_cache() -> &'static Mutex<Option<(Instant, Vec<CachedIface>)>> {
    static CACHE: OnceLock<Mutex<Option<(Instant, Vec<CachedIface>)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(None))
}

pub fn api_router() -> Router<SharedState> {
    Router::new()
        // Auth
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(get_me))
        .route("/auth/change-password", post(change_password))
        // Staff / Users
        .route("/users", get(get_users).post(create_user))
        .route("/users/:id", put(update_user).delete(delete_user))
        // Server Info
        .route("/server-info", get(get_server_info))
        // Uploads
        .route("/uploads", post(upload_image))
        .route("/upload-image", post(upload_image))
        .route("/uploads/:filename", get(serve_upload))
        // Categories
        .route("/categories", get(get_categories).post(create_category))
        .route("/categories/:id", put(update_category))
        // Dishes
        .route("/dishes", get(get_dishes).post(create_dish))
        .route("/dishes/:id", put(update_dish).delete(delete_dish))
        // Orders
        .route("/orders", get(get_orders).post(create_order))
        .route("/orders/:id/status", put(update_order_status))
        .route("/orders/:id/pay", post(pay_order))
        // Reports
        .route("/reports", get(get_reports))
        // Inventory & Recipes
        .route("/ingredients", get(get_ingredients).post(create_ingredient))
        .route(
            "/ingredients/:id",
            put(update_ingredient).delete(delete_ingredient),
        )
        .route("/ingredients/:id/log", post(log_ingredient_action))
        .route("/recipes", get(get_all_recipes))
        .route(
            "/recipes/dish/:dish_id",
            get(get_dish_recipes).post(add_or_update_dish_recipe),
        )
        .route(
            "/recipes/dish/:dish_id/ingredient/:ingredient_id",
            delete(remove_ingredient_from_dish),
        )
        .route("/inventory/daily-summary", get(get_daily_inventory_summary))
        // Tables
        .route("/tables", get(get_tables).post(add_table))
        .route("/tables/:id/status", put(update_table_status))
        .route("/tables/:id", delete(delete_table))
        // Settings & Printers
        .route("/settings", get(get_settings).post(save_settings))
        .route("/firebase/sync-now", post(sync_firebase_now))
        .route("/print/thermal", post(print_thermal))
        .route("/print/kitchen", post(print_kitchen))
        .route("/print/test-kitchen", post(test_kitchen_print_endpoint))
}

fn round2(val: f64) -> f64 {
    (val * 100.0).round() / 100.0
}

fn round3(val: f64) -> f64 {
    (val * 1000.0).round() / 1000.0
}

fn clean_opt_str(v: Option<&str>) -> String {
    v.map(|s| s.trim().to_string()).unwrap_or_default()
}

fn valid_role(role: &str) -> bool {
    matches!(role, "Manager" | "Cashier" | "Chef")
}

fn valid_status(status: &str) -> bool {
    matches!(status, "Pending" | "Preparing" | "Ready" | "Served")
}

fn valid_station(station: &str) -> bool {
    matches!(station, "kitchen" | "bar")
}

fn valid_order_type(ot: &str) -> bool {
    matches!(ot, "Dine in" | "Take away" | "Delivery")
}

fn valid_table_status(st: &str) -> bool {
    matches!(st, "Available" | "Occupied" | "Served" | "Cleaning")
}

pub(crate) fn setting_or_default(conn: &Connection, key: &str, default_val: &str) -> String {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        [key],
        |r| r.get::<_, String>(0),
    )
    .ok()
    .unwrap_or_else(|| default_val.to_string())
}

// --- AUTH ---

#[derive(Deserialize)]
struct LoginReq {
    username: Option<String>,
    password: Option<String>,
}

async fn login(
    State(state): State<SharedState>,
    addr: Option<ConnectInfo<SocketAddr>>,
    Json(body): Json<LoginReq>,
) -> Result<Response, ApiError> {
    let username = clean_opt_str(body.username.as_deref());
    let password = body.password.unwrap_or_default();

    if username.is_empty() || password.is_empty() {
        return Err(ApiError::bad_request("Username and password are required"));
    }

    let ip = addr
        .map(|a| a.0.ip().to_string())
        .unwrap_or_else(|| "local".to_string());
    let limit_key = format!("{ip}:{}", username.to_lowercase());

    if state.rate_limiter.is_blocked(&limit_key) {
        return Err(ApiError::too_many(
            "Too many login attempts. Please wait a few minutes.",
        ));
    }

    let conn = state.pool.get()?;
    let row_opt = conn
        .query_row(
            "SELECT id, username, password, role, name FROM users WHERE username = ?1",
            [&username],
            |row| {
                Ok((
                    UserDto {
                        id: row.get(0)?,
                        username: row.get(1)?,
                        role: row.get(3)?,
                        name: row.get(4)?,
                    },
                    row.get::<_, String>(2)?,
                ))
            },
        )
        .optional()?;

    let Some((user, stored_pw)) = row_opt else {
        state.rate_limiter.record_failure(&limit_key);
        return Err(ApiError::unauthorized("Invalid username or password"));
    };

    if !verify_password(&password, &stored_pw) {
        state.rate_limiter.record_failure(&limit_key);
        return Err(ApiError::unauthorized("Invalid username or password"));
    }

    state.rate_limiter.clear(&limit_key);

    if !is_password_hashed(&stored_pw) {
        let new_hash = hash_password(&password);
        conn.execute(
            "UPDATE users SET password = ?1 WHERE id = ?2",
            params![new_hash, user.id],
        )?;
    }

    let token = generate_token(&user, &state.secret)?;
    let cookie =
        format!("{SESSION_COOKIE_NAME}={token}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax");

    let mut resp = Json(json!({
        "token": token,
        "user": user
    }))
    .into_response();
    resp.headers_mut().insert(
        header::SET_COOKIE,
        cookie.parse().map_err(|_| ApiError::internal("Cookie error"))?,
    );
    Ok(resp)
}

async fn logout() -> Result<Response, ApiError> {
    let cookie = format!("{SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    let mut resp = Json(json!({ "success": true })).into_response();
    resp.headers_mut().insert(
        header::SET_COOKIE,
        cookie.parse().map_err(|_| ApiError::internal("Cookie error"))?,
    );
    Ok(resp)
}

async fn get_me(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let user = authenticate(&headers, &state.pool, &state.secret)?;
    Ok(Json(json!({ "user": user })))
}

#[derive(Deserialize)]
struct ChangePasswordReq {
    current_password: Option<String>,
    new_password: Option<String>,
}

async fn change_password(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<ChangePasswordReq>,
) -> Result<Json<Value>, ApiError> {
    let user = authenticate(&headers, &state.pool, &state.secret)?;
    let current_pw = body.current_password.unwrap_or_default();
    let new_pw = body.new_password.unwrap_or_default();

    if new_pw.len() < 3 {
        return Err(ApiError::bad_request(
            "New password must be at least 3 characters",
        ));
    }

    let conn = state.pool.get()?;
    let stored_pw: String = conn.query_row(
        "SELECT password FROM users WHERE id = ?1",
        [user.id],
        |r| r.get(0),
    )?;

    if !verify_password(&current_pw, &stored_pw) {
        return Err(ApiError::bad_request("Current password is incorrect"));
    }

    let hashed = hash_password(&new_pw);
    conn.execute(
        "UPDATE users SET password = ?1 WHERE id = ?2",
        params![hashed, user.id],
    )?;

    Ok(Json(json!({ "success": true })))
}

// --- USERS MANAGEMENT ---

async fn get_users(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Vec<UserDto>>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let mut stmt = conn.prepare("SELECT id, username, role, name FROM users ORDER BY id ASC")?;
    let rows = stmt
        .query_map([], |row| {
            Ok(UserDto {
                id: row.get(0)?,
                username: row.get(1)?,
                role: row.get(2)?,
                name: row.get(3)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct CreateUserReq {
    username: Option<String>,
    name: Option<String>,
    role: Option<String>,
    password: Option<String>,
}

async fn create_user(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreateUserReq>,
) -> Result<(StatusCode, Json<UserDto>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let username = clean_opt_str(body.username.as_deref());
    let name = clean_opt_str(body.name.as_deref());
    let role = clean_opt_str(body.role.as_deref());
    let password = body.password.unwrap_or_default();

    if username.is_empty() || name.is_empty() || !valid_role(&role) {
        return Err(ApiError::bad_request(
            "Valid username, name, and role are required",
        ));
    }
    if password.len() < 3 {
        return Err(ApiError::bad_request(
            "Password must be at least 3 characters",
        ));
    }

    let conn = state.pool.get()?;
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM users WHERE username = ?1",
        [&username],
        |r| r.get(0),
    )?;
    if exists > 0 {
        return Err(ApiError::conflict("Username already exists"));
    }

    let hashed = hash_password(&password);
    conn.execute(
        "INSERT INTO users (username, password, role, name) VALUES (?1, ?2, ?3, ?4)",
        params![username, hashed, role, name],
    )?;
    let id = conn.last_insert_rowid();

    Ok((
        StatusCode::CREATED,
        Json(UserDto {
            id,
            username,
            role,
            name,
        }),
    ))
}

#[derive(Deserialize)]
struct UpdateUserReq {
    name: Option<String>,
    role: Option<String>,
    password: Option<String>,
}

async fn update_user(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(user_id): Path<i64>,
    Json(body): Json<UpdateUserReq>,
) -> Result<Json<UserDto>, ApiError> {
    let me = require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;

    let mut user = conn
        .query_row(
            "SELECT id, username, role, name FROM users WHERE id = ?1",
            [user_id],
            |row| {
                Ok(UserDto {
                    id: row.get(0)?,
                    username: row.get(1)?,
                    role: row.get(2)?,
                    name: row.get(3)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("User not found"))?;

    if let Some(name_raw) = body.name.as_deref() {
        let name = name_raw.trim();
        if name.is_empty() {
            return Err(ApiError::bad_request("Name cannot be empty"));
        }
        user.name = name.to_string();
    }

    if let Some(role_raw) = body.role.as_deref() {
        let role = role_raw.trim();
        if !valid_role(role) {
            return Err(ApiError::bad_request("Invalid role"));
        }
        if user.id == me.id && role != "Manager" {
            return Err(ApiError::bad_request(
                "Cannot remove your own Manager role",
            ));
        }
        user.role = role.to_string();
    }

    if let Some(pw) = body.password.as_deref() {
        if !pw.is_empty() {
            if pw.len() < 3 {
                return Err(ApiError::bad_request(
                    "Password must be at least 3 characters",
                ));
            }
            let hashed = hash_password(pw);
            conn.execute(
                "UPDATE users SET password = ?1 WHERE id = ?2",
                params![hashed, user.id],
            )?;
        }
    }

    conn.execute(
        "UPDATE users SET name = ?1, role = ?2 WHERE id = ?3",
        params![user.name, user.role, user.id],
    )?;

    Ok(Json(user))
}

async fn delete_user(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(user_id): Path<i64>,
) -> Result<Json<Value>, ApiError> {
    let me = require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    if user_id == me.id {
        return Err(ApiError::bad_request("Cannot delete your own account"));
    }

    let conn = state.pool.get()?;
    let affected = conn.execute("DELETE FROM users WHERE id = ?1", [user_id])?;
    if affected == 0 {
        return Err(ApiError::not_found("User not found"));
    }
    Ok(Json(json!({ "success": true })))
}

// --- SERVER INFO (LAN IP DISCOVERY WITH 60s CACHE) ---

fn detect_local_ip() -> Option<String> {
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    Some(sock.local_addr().ok()?.ip().to_string())
}

fn is_virtual_adapter_text(text: &str) -> bool {
    let lower = text.to_lowercase();
    const VIRTUAL_KW: &[&str] = &[
        "virtualbox",
        "vbox",
        "vmware",
        "hyper-v",
        "vethernet",
        "wsl",
        "loopback",
        "teredo",
        "tunnel",
        "npcap",
        "tap-",
        "tun",
        "bluetooth",
        "km-test",
    ];
    VIRTUAL_KW.iter().any(|kw| lower.contains(kw))
}

fn is_hotspot_adapter_text(text: &str) -> bool {
    let lower = text.to_lowercase();
    lower.contains("wi-fi direct")
        || lower.contains("virtual wifi")
        || lower.contains("miniport")
        || lower.contains("local area connection*")
        || lower.contains("connexion au réseau local*")
        || lower.contains("hotspot")
        || lower.contains("hosted network")
}

fn is_wifi_adapter_text(text: &str) -> bool {
    let lower = text.to_lowercase();
    lower.contains("wi-fi")
        || lower.contains("wifi")
        || lower.contains("wireless")
        || lower.contains("wlan")
        || lower.contains("802.11")
}

pub(crate) fn parse_ipconfig_all(output: &str) -> Vec<(String, String, String, String, String, String)> {
    struct Section {
        header: String,
        desc: String,
        ips: Vec<String>,
    }

    let mut sections: Vec<Section> = Vec::new();
    let mut current: Option<Section> = None;

    for raw_line in output.lines() {
        let trimmed_end = raw_line.trim_end();
        if trimmed_end.is_empty() {
            continue;
        }
        let is_indented = raw_line.starts_with(' ') || raw_line.starts_with('\t');
        if !is_indented && trimmed_end.ends_with(':') {
            if let Some(sec) = current.take() {
                sections.push(sec);
            }
            let header = trimmed_end.trim_end_matches(':').trim().to_string();
            current = Some(Section {
                header,
                desc: String::new(),
                ips: Vec::new(),
            });
            continue;
        }

        if let Some(sec) = current.as_mut() {
            if let Some((key_part, val_part)) = trimmed_end.split_once(':') {
                let key_lower = key_part.to_lowercase();
                let val_trimmed = val_part.trim();
                if key_lower.contains("description") || key_lower.contains("الوصف") {
                    sec.desc = val_trimmed.to_string();
                } else if key_lower.contains("ipv4") || key_lower.contains("ip address") {
                    let ip_token = val_trimmed.split('(').next().unwrap_or("").trim();
                    if let Ok(addr) = ip_token.parse::<Ipv4Addr>() {
                        let s = addr.to_string();
                        if !addr.is_loopback() && !s.starts_with("169.254.") && !addr.is_unspecified() {
                            sec.ips.push(s);
                        }
                    }
                }
            }
        }
    }
    if let Some(sec) = current.take() {
        sections.push(sec);
    }

    let mut seen_ips = std::collections::HashSet::new();
    let mut out = Vec::new();

    for sec in sections {
        if sec.ips.is_empty() {
            continue;
        }
        let combined = format!("{} {}", sec.header, sec.desc);
        let is_hotspot = is_hotspot_adapter_text(&combined);
        if !is_hotspot && is_virtual_adapter_text(&combined) {
            continue;
        }

        let alias = sec.header.clone();
        let (iface_type, label_ar, label_en, label_fr) = if is_hotspot {
            (
                "hotspot".to_string(),
                "نقطة الاتصال (هوتسبوت الهاتف)".to_string(),
                "Mobile Hotspot Network".to_string(),
                "Point d'accès Mobile (Hotspot)".to_string(),
            )
        } else if is_wifi_adapter_text(&combined) {
            (
                "wifi".to_string(),
                "شبكة الواي فاي (Wi-Fi)".to_string(),
                "Wi-Fi Network".to_string(),
                "Réseau Wi-Fi".to_string(),
            )
        } else {
            (
                "lan".to_string(),
                format!("شبكة ({alias})"),
                format!("Network ({alias})"),
                format!("Réseau ({alias})"),
            )
        };

        for ip in sec.ips {
            if seen_ips.insert(ip.clone()) {
                out.push((
                    iface_type.clone(),
                    alias.clone(),
                    ip,
                    label_ar.clone(),
                    label_en.clone(),
                    label_fr.clone(),
                ));
            }
        }
    }

    out.sort_by_key(|item| match item.0.as_str() {
        "wifi" => 0,
        "hotspot" => 1,
        _ => 2,
    });
    out
}

fn detect_interfaces() -> Vec<CachedIface> {
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let mut cmd = Command::new("ipconfig");
        cmd.arg("/all").creation_flags(CREATE_NO_WINDOW);
        if let Ok(output) = cmd.output() {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                let parsed = parse_ipconfig_all(&text);
                if !parsed.is_empty() {
                    return parsed
                        .into_iter()
                        .map(|(iface_type, alias, ip, label_ar, label_en, label_fr)| CachedIface {
                            iface_type,
                            alias,
                            ip,
                            label_ar,
                            label_en,
                            label_fr,
                        })
                        .collect();
                }
            }
        }
    }

    match detect_local_ip() {
        Some(ip) => vec![CachedIface {
            iface_type: "wifi".to_string(),
            alias: "Wi-Fi".to_string(),
            ip,
            label_ar: "شبكة الواي فاي (Wi-Fi)".to_string(),
            label_en: "Wi-Fi Network".to_string(),
            label_fr: "Réseau Wi-Fi".to_string(),
        }],
        None => vec![CachedIface {
            iface_type: "wifi".to_string(),
            alias: "Localhost".to_string(),
            ip: "127.0.0.1".to_string(),
            label_ar: "Localhost".to_string(),
            label_en: "Localhost".to_string(),
            label_fr: "Localhost".to_string(),
        }],
    }
}

#[derive(Deserialize)]
struct ServerInfoQuery {
    port: Option<String>,
}

async fn get_server_info(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<ServerInfoQuery>,
) -> Result<Json<ServerInfoDto>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;

    let query_port = query
        .port
        .as_deref()
        .map(str::trim)
        .filter(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
        .and_then(|p| p.parse::<u16>().ok())
        .filter(|&p| p >= 1)
        .map(|p| p.to_string());

    let host_port = query_port.unwrap_or_else(|| {
        headers
            .get(header::HOST)
            .and_then(|v| v.to_str().ok())
            .and_then(|h| h.rsplit(':').next())
            .filter(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
            .unwrap_or("5000")
            .to_string()
    });

    let cached: Option<Vec<NetworkInterfaceDto>> = {
        let guard = server_info_cache().lock().unwrap_or_else(|e| e.into_inner());
        guard.as_ref().and_then(|(ts, items)| {
            if ts.elapsed() < SERVER_INFO_TTL && !items.is_empty() {
                Some(
                    items
                        .iter()
                        .map(|c| {
                            let host = if c.alias == "Localhost" {
                                "localhost"
                            } else {
                                c.ip.as_str()
                            };
                            NetworkInterfaceDto {
                                iface_type: c.iface_type.clone(),
                                alias: c.alias.clone(),
                                ip: c.ip.clone(),
                                label_ar: c.label_ar.clone(),
                                label_en: c.label_en.clone(),
                                label_fr: c.label_fr.clone(),
                                url: format!("http://{host}:{host_port}"),
                            }
                        })
                        .collect(),
                )
            } else {
                None
            }
        })
    };

    if let Some(interfaces) = cached {
        let frontend_url = interfaces[0].url.clone();
        return Ok(Json(ServerInfoDto {
            interfaces,
            frontend_url,
        }));
    }

    let items = tokio::task::spawn_blocking(detect_interfaces)
        .await
        .unwrap_or_default();

    let items = if items.is_empty() {
        vec![CachedIface {
            iface_type: "wifi".to_string(),
            alias: "Localhost".to_string(),
            ip: "127.0.0.1".to_string(),
            label_ar: "Localhost".to_string(),
            label_en: "Localhost".to_string(),
            label_fr: "Localhost".to_string(),
        }]
    } else {
        items
    };

    let dtos: Vec<NetworkInterfaceDto> = items
        .iter()
        .map(|item| NetworkInterfaceDto {
            iface_type: item.iface_type.clone(),
            alias: item.alias.clone(),
            ip: item.ip.clone(),
            label_ar: item.label_ar.clone(),
            label_en: item.label_en.clone(),
            label_fr: item.label_fr.clone(),
            url: if item.alias == "Localhost" {
                format!("http://localhost:{host_port}")
            } else {
                format!("http://{}:{host_port}", item.ip)
            },
        })
        .collect();

    {
        let mut guard = server_info_cache().lock().unwrap_or_else(|e| e.into_inner());
        *guard = Some((Instant::now(), items));
    }

    let frontend_url = dtos[0].url.clone();
    Ok(Json(ServerInfoDto {
        interfaces: dtos,
        frontend_url,
    }))
}

// --- UPLOADS ---

async fn upload_image(
    State(state): State<SharedState>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;

    let mut file_bytes: Option<Vec<u8>> = None;
    let mut ext_ok = false;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| ApiError::bad_request("Invalid multipart upload"))?
    {
        if field.name() == Some("file") {
            let fname = field.file_name().unwrap_or_default().to_lowercase();
            ext_ok = ["png", "jpg", "jpeg", "webp", "gif"]
                .iter()
                .any(|ext| fname.ends_with(&format!(".{ext}")));
            let bytes = field
                .bytes()
                .await
                .map_err(|_| ApiError::bad_request("Failed to read uploaded file"))?;
            file_bytes = Some(bytes.to_vec());
            break;
        }
    }

    let raw_bytes = file_bytes.ok_or_else(|| ApiError::bad_request("No image file provided"))?;
    if raw_bytes.is_empty() || !ext_ok {
        return Err(ApiError::bad_request("Unsupported image format"));
    }

    let upload_dir = state.upload_dir.clone();
    let filename = tokio::task::spawn_blocking(move || -> Result<String, ApiError> {
        let img = image::load_from_memory(&raw_bytes)
            .map_err(|_| ApiError::bad_request("Invalid image file"))?;
        let (w, h) = img.dimensions();
        let resized = if w > 800 || h > 800 {
            img.resize(800, 800, FilterType::Lanczos3)
        } else {
            img
        };
        let fname = format!("{}.webp", Uuid::new_v4().simple());
        let save_path = upload_dir.join(&fname);
        resized
            .save_with_format(&save_path, image::ImageFormat::WebP)
            .map_err(|_| ApiError::internal("Failed to encode image"))?;
        Ok(fname)
    })
    .await
    .map_err(|_| ApiError::internal("Upload worker failed"))??;

    let url = format!("/api/uploads/{filename}");
    Ok((
        StatusCode::CREATED,
        Json(json!({ "image_url": url, "url": url, "filename": filename })),
    ))
}

async fn serve_upload(
    State(state): State<SharedState>,
    Path(filename): Path<String>,
) -> Result<Response, ApiError> {
    if filename.contains("..") || filename.contains('/') || filename.contains('\\') {
        return Err(ApiError::bad_request("Invalid filename"));
    }
    let path = state.upload_dir.join(&filename);
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|_| ApiError::not_found("File not found"))?;

    let mime = mime_guess::from_path(&path).first_or_octet_stream();
    Ok((
        [(header::CONTENT_TYPE, mime.as_ref().to_string())],
        bytes,
    )
        .into_response())
}

// --- CATEGORIES ---

async fn get_categories(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Vec<CategoryDto>>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;
    let conn = state.pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, name_en, name_ar, name_fr, COALESCE(station, 'kitchen') FROM categories ORDER BY id ASC",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(CategoryDto {
                id: r.get(0)?,
                name_en: r.get(1)?,
                name_ar: r.get(2)?,
                name_fr: r.get(3)?,
                station: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct CreateCategoryReq {
    name_en: Option<String>,
    name_ar: Option<String>,
    name_fr: Option<String>,
    station: Option<String>,
}

async fn create_category(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreateCategoryReq>,
) -> Result<(StatusCode, Json<CategoryDto>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let name_en = clean_opt_str(body.name_en.as_deref());
    let name_ar = clean_opt_str(body.name_ar.as_deref());
    let name_fr = clean_opt_str(body.name_fr.as_deref());
    let station = {
        let s = clean_opt_str(body.station.as_deref());
        if s.is_empty() {
            "kitchen".to_string()
        } else {
            s
        }
    };

    if name_en.is_empty() || name_ar.is_empty() || name_fr.is_empty() {
        return Err(ApiError::bad_request(
            "Category name in 3 languages required",
        ));
    }
    if !valid_station(&station) {
        return Err(ApiError::bad_request("Invalid station"));
    }

    let conn = state.pool.get()?;
    conn.execute(
        "INSERT INTO categories (name_en, name_ar, name_fr, station) VALUES (?1, ?2, ?3, ?4)",
        params![name_en, name_ar, name_fr, station],
    )?;
    let id = conn.last_insert_rowid();

    Ok((
        StatusCode::CREATED,
        Json(CategoryDto {
            id,
            name_en,
            name_ar,
            name_fr,
            station,
        }),
    ))
}

async fn update_category(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(category_id): Path<i64>,
    Json(body): Json<CreateCategoryReq>,
) -> Result<Json<CategoryDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let mut cat = conn
        .query_row(
            "SELECT id, name_en, name_ar, name_fr, COALESCE(station, 'kitchen') FROM categories WHERE id = ?1",
            [category_id],
            |r| {
                Ok(CategoryDto {
                    id: r.get(0)?,
                    name_en: r.get(1)?,
                    name_ar: r.get(2)?,
                    name_fr: r.get(3)?,
                    station: r.get(4)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Category not found"))?;

    if let Some(v) = body.name_en.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_en"));
        }
        cat.name_en = t.to_string();
    }
    if let Some(v) = body.name_ar.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_ar"));
        }
        cat.name_ar = t.to_string();
    }
    if let Some(v) = body.name_fr.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_fr"));
        }
        cat.name_fr = t.to_string();
    }
    if let Some(v) = body.station.as_deref() {
        let t = v.trim();
        if !valid_station(t) {
            return Err(ApiError::bad_request("Invalid station"));
        }
        cat.station = t.to_string();
    }

    conn.execute(
        "UPDATE categories SET name_en = ?1, name_ar = ?2, name_fr = ?3, station = ?4 WHERE id = ?5",
        params![cat.name_en, cat.name_ar, cat.name_fr, cat.station, cat.id],
    )?;

    Ok(Json(cat))
}

// --- DISHES ---

fn load_recipes_map(conn: &Connection) -> rusqlite::Result<HashMap<i64, Vec<RecipeIngredientDto>>> {
    let mut map: HashMap<i64, Vec<RecipeIngredientDto>> = HashMap::new();
    let mut stmt = conn.prepare(
        "SELECT r.dish_id, r.ingredient_id, i.name_en, i.name_ar, i.name_fr, r.quantity, i.unit
         FROM recipes r
         JOIN ingredients i ON i.id = r.ingredient_id",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            RecipeIngredientDto {
                ingredient_id: row.get(1)?,
                name_en: row.get(2)?,
                name_ar: row.get(3)?,
                name_fr: row.get(4)?,
                quantity: row.get(5)?,
                unit: row.get(6)?,
            },
        ))
    })?;
    for item in rows {
        let (dish_id, ing) = item?;
        map.entry(dish_id).or_default().push(ing);
    }
    Ok(map)
}

fn fetch_dish_by_id(conn: &Connection, dish_id: i64) -> Result<DishDto, ApiError> {
    let mut dish = conn
        .query_row(
            "SELECT d.id, d.name_en, d.name_ar, d.name_fr, d.price, d.image_url, d.is_available, d.category_id,
                    COALESCE(NULLIF(d.station, ''), NULLIF(c.station, ''), 'kitchen')
             FROM dishes d
             LEFT JOIN categories c ON c.id = d.category_id
             WHERE d.id = ?1",
            [dish_id],
            |r| {
                Ok(DishDto {
                    id: r.get(0)?,
                    name_en: r.get(1)?,
                    name_ar: r.get(2)?,
                    name_fr: r.get(3)?,
                    price: r.get(4)?,
                    image_url: r.get(5)?,
                    is_available: r.get::<_, i64>(6)? != 0,
                    category_id: r.get(7)?,
                    station: r.get(8)?,
                    ingredients: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Dish not found"))?;

    let mut stmt = conn.prepare(
        "SELECT r.ingredient_id, i.name_en, i.name_ar, i.name_fr, r.quantity, i.unit
         FROM recipes r
         JOIN ingredients i ON i.id = r.ingredient_id
         WHERE r.dish_id = ?1",
    )?;
    dish.ingredients = stmt
        .query_map([dish_id], |row| {
            Ok(RecipeIngredientDto {
                ingredient_id: row.get(0)?,
                name_en: row.get(1)?,
                name_ar: row.get(2)?,
                name_fr: row.get(3)?,
                quantity: row.get(4)?,
                unit: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(dish)
}

async fn get_dishes(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Vec<DishDto>>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;
    let conn = state.pool.get()?;
    let mut recipes_map = load_recipes_map(&conn)?;

    let mut stmt = conn.prepare(
        "SELECT d.id, d.name_en, d.name_ar, d.name_fr, d.price, d.image_url, d.is_available, d.category_id,
                COALESCE(NULLIF(d.station, ''), NULLIF(c.station, ''), 'kitchen')
         FROM dishes d
         LEFT JOIN categories c ON c.id = d.category_id
         ORDER BY d.id ASC",
    )?;
    let dishes = stmt
        .query_map([], |r| {
            let id: i64 = r.get(0)?;
            Ok(DishDto {
                id,
                name_en: r.get(1)?,
                name_ar: r.get(2)?,
                name_fr: r.get(3)?,
                price: r.get(4)?,
                image_url: r.get(5)?,
                is_available: r.get::<_, i64>(6)? != 0,
                category_id: r.get(7)?,
                station: r.get(8)?,
                ingredients: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .map(|mut d| {
            d.ingredients = recipes_map.remove(&d.id).unwrap_or_default();
            d
        })
        .collect();

    Ok(Json(dishes))
}

#[derive(Deserialize)]
struct CreateDishReq {
    name_en: Option<String>,
    name_ar: Option<String>,
    name_fr: Option<String>,
    price: Option<f64>,
    image_url: Option<String>,
    is_available: Option<bool>,
    category_id: Option<i64>,
    station: Option<String>,
}

async fn create_dish(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreateDishReq>,
) -> Result<(StatusCode, Json<DishDto>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;

    let name_en = clean_opt_str(body.name_en.as_deref());
    let name_ar = clean_opt_str(body.name_ar.as_deref());
    let name_fr = clean_opt_str(body.name_fr.as_deref());
    let price = body
        .price
        .ok_or_else(|| ApiError::bad_request("Missing required fields"))?;
    let category_id = body
        .category_id
        .ok_or_else(|| ApiError::bad_request("Missing required fields"))?;

    if name_en.is_empty() || name_ar.is_empty() || name_fr.is_empty() {
        return Err(ApiError::bad_request("Missing required fields"));
    }
    if !price.is_finite() || price < 0.0 {
        return Err(ApiError::bad_request("price must be non-negative"));
    }

    let station: Option<String> = match body.station.as_deref() {
        Some(s) if !s.trim().is_empty() => {
            let trimmed = s.trim().to_string();
            if !valid_station(&trimmed) {
                return Err(ApiError::bad_request("Invalid station"));
            }
            Some(trimmed)
        }
        _ => None,
    };

    let image_url = {
        let s = clean_opt_str(body.image_url.as_deref());
        if s.is_empty() {
            "/images/beef_steak.webp".to_string()
        } else {
            s
        }
    };
    if image_url.starts_with("data:") || image_url.len() > 1024 {
        return Err(ApiError::bad_request(
            "Please upload the image via /api/uploads instead of inline data",
        ));
    }

    let conn = state.pool.get()?;
    let cat_exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM categories WHERE id = ?1",
        [category_id],
        |r| r.get(0),
    )?;
    if cat_exists == 0 {
        return Err(ApiError::bad_request("Invalid category_id"));
    }

    conn.execute(
        "INSERT INTO dishes (name_en, name_ar, name_fr, price, image_url, is_available, category_id, station)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            name_en,
            name_ar,
            name_fr,
            round2(price),
            image_url,
            if body.is_available.unwrap_or(true) { 1 } else { 0 },
            category_id,
            station
        ],
    )?;
    let id = conn.last_insert_rowid();

    Ok((StatusCode::CREATED, Json(fetch_dish_by_id(&conn, id)?)))
}

async fn update_dish(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(dish_id): Path<i64>,
    Json(body): Json<CreateDishReq>,
) -> Result<Json<DishDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;

    let existing = conn
        .query_row(
            "SELECT name_en, name_ar, name_fr, price, image_url, is_available, category_id, station FROM dishes WHERE id = ?1",
            [dish_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, f64>(3)?,
                    r.get::<_, Option<String>>(4)?,
                    r.get::<_, i64>(5)? != 0,
                    r.get::<_, i64>(6)?,
                    r.get::<_, Option<String>>(7)?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Dish not found"))?;

    let (mut name_en, mut name_ar, mut name_fr, mut price, mut image_url, mut is_available, mut category_id, mut raw_station) = existing;

    if let Some(v) = body.name_en.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_en"));
        }
        name_en = t.to_string();
    }
    if let Some(v) = body.name_ar.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_ar"));
        }
        name_ar = t.to_string();
    }
    if let Some(v) = body.name_fr.as_deref() {
        let t = v.trim();
        if t.is_empty() {
            return Err(ApiError::bad_request("Invalid name_fr"));
        }
        name_fr = t.to_string();
    }
    if let Some(p) = body.price {
        if !p.is_finite() || p < 0.0 {
            return Err(ApiError::bad_request("Invalid price"));
        }
        price = round2(p);
    }
    if let Some(img) = body.image_url.as_deref() {
        let t = img.trim();
        if t.starts_with("data:") || t.len() > 1024 {
            return Err(ApiError::bad_request(
                "Please upload the image via /api/uploads instead of inline data",
            ));
        }
        if !t.is_empty() {
            image_url = Some(t.to_string());
        }
    }
    if let Some(cat_id) = body.category_id {
        let exists: i64 = conn.query_row(
            "SELECT COUNT(*) FROM categories WHERE id = ?1",
            [cat_id],
            |r| r.get(0),
        )?;
        if exists == 0 {
            return Err(ApiError::bad_request("Invalid category_id"));
        }
        category_id = cat_id;
    }
    if let Some(avail) = body.is_available {
        is_available = avail;
    }
    if let Some(st) = body.station.as_deref() {
        let t = st.trim();
        if t.is_empty() {
            raw_station = None;
        } else {
            if !valid_station(t) {
                return Err(ApiError::bad_request("Invalid station"));
            }
            raw_station = Some(t.to_string());
        }
    }

    conn.execute(
        "UPDATE dishes SET name_en = ?1, name_ar = ?2, name_fr = ?3, price = ?4, image_url = ?5, is_available = ?6, category_id = ?7, station = ?8 WHERE id = ?9",
        params![
            name_en,
            name_ar,
            name_fr,
            price,
            image_url,
            if is_available { 1 } else { 0 },
            category_id,
            raw_station,
            dish_id
        ],
    )?;

    Ok(Json(fetch_dish_by_id(&conn, dish_id)?))
}

async fn delete_dish(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(dish_id): Path<i64>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let has_orders: i64 = conn.query_row(
        "SELECT COUNT(*) FROM order_items WHERE dish_id = ?1",
        [dish_id],
        |r| r.get(0),
    )?;
    if has_orders > 0 {
        return Err(ApiError::conflict(
            "Cannot delete a dish linked to existing orders. Disable availability instead.",
        ));
    }
    let affected = conn.execute("DELETE FROM dishes WHERE id = ?1", [dish_id])?;
    if affected == 0 {
        return Err(ApiError::not_found("Dish not found"));
    }
    Ok(Json(json!({ "success": true })))
}

// --- ORDERS ---

#[derive(Deserialize)]
struct OrdersQuery {
    status: Option<String>,
    active_only: Option<String>,
    limit: Option<i64>,
}

fn attach_order_items(
    conn: &Connection,
    orders: &mut [OrderDto],
    recipes_map: &HashMap<i64, Vec<RecipeIngredientDto>>,
) -> rusqlite::Result<()> {
    if orders.is_empty() {
        return Ok(());
    }
    let placeholders: Vec<String> = (1..=orders.len()).map(|i| format!("?{i}")).collect();
    let sql = format!(
        "SELECT oi.id, oi.order_id, oi.dish_id, d.name_en, d.name_ar, d.name_fr, COALESCE(d.image_url, ''),
                COALESCE(NULLIF(d.station, ''), NULLIF(c.station, ''), 'kitchen'),
                oi.quantity, oi.price
         FROM order_items oi
         JOIN dishes d ON d.id = oi.dish_id
         LEFT JOIN categories c ON c.id = d.category_id
         WHERE oi.order_id IN ({})
         ORDER BY oi.id ASC",
        placeholders.join(",")
    );

    let ids: Vec<&dyn rusqlite::ToSql> = orders
        .iter()
        .map(|o| &o.id as &dyn rusqlite::ToSql)
        .collect();
    let mut stmt = conn.prepare(&sql)?;
    let mut items_by_order: HashMap<i64, Vec<OrderItemDto>> = HashMap::new();
    let rows = stmt.query_map(ids.as_slice(), |r| {
        let order_id: i64 = r.get(1)?;
        let dish_id: i64 = r.get(2)?;
        Ok((
            order_id,
            OrderItemDto {
                id: r.get(0)?,
                dish_id,
                dish_name_en: r.get(3)?,
                dish_name_ar: r.get(4)?,
                dish_name_fr: r.get(5)?,
                dish_image: r.get(6)?,
                station: r.get(7)?,
                ingredients: recipes_map.get(&dish_id).cloned().unwrap_or_default(),
                quantity: r.get(8)?,
                price: r.get(9)?,
            },
        ))
    })?;

    for row in rows {
        let (order_id, item) = row?;
        items_by_order.entry(order_id).or_default().push(item);
    }

    for order in orders.iter_mut() {
        order.items = items_by_order.remove(&order.id).unwrap_or_default();
    }
    Ok(())
}

fn map_order_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<OrderDto> {
    Ok(OrderDto {
        id: r.get(0)?,
        table_id: r.get(1)?,
        table_number: r.get(2)?,
        order_number: r.get(3)?,
        status: r.get(4)?,
        order_type: r.get(5)?,
        phone: r.get(6)?,
        address: r.get(7)?,
        customer_name: r.get(8)?,
        total_amount: r.get(9)?,
        tax: r.get(10)?,
        discount: r.get(11)?,
        payment_method: r.get(12)?,
        created_at: format_utc_iso(r.get(13)?),
        items: Vec::new(),
    })
}

fn fetch_order_by_id(conn: &Connection, order_id: i64) -> Result<OrderDto, ApiError> {
    let mut order = conn
        .query_row(
            "SELECT id, table_id, table_number, order_number, status, order_type, phone, address, customer_name,
                    total_amount, tax, discount, payment_method, created_at
             FROM orders WHERE id = ?1",
            [order_id],
            map_order_row,
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Order not found"))?;

    let recipes_map = load_recipes_map(conn)?;
    attach_order_items(conn, std::slice::from_mut(&mut order), &recipes_map)?;
    Ok(order)
}

async fn get_orders(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<OrdersQuery>,
) -> Result<Json<Vec<OrderDto>>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;
    let limit = query.limit.unwrap_or(200);
    if !(1..=500).contains(&limit) {
        return Err(ApiError::bad_request("Invalid limit parameter"));
    }

    let statuses: Vec<String> = match query.status.as_deref() {
        Some(raw) if !raw.trim().is_empty() => {
            let list: Vec<String> = raw
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            if list.is_empty() || list.iter().any(|s| !valid_status(s)) {
                return Err(ApiError::bad_request("Invalid status filter"));
            }
            list
        }
        _ => {
            if query.active_only.as_deref() == Some("true") {
                vec![
                    "Pending".to_string(),
                    "Preparing".to_string(),
                    "Ready".to_string(),
                ]
            } else {
                Vec::new()
            }
        }
    };

    let conn = state.pool.get()?;
    let recipes_map = load_recipes_map(&conn)?;

    let mut orders = if statuses.is_empty() {
        let mut stmt = conn.prepare(
            "SELECT id, table_id, table_number, order_number, status, order_type, phone, address, customer_name,
                    total_amount, tax, discount, payment_method, created_at
             FROM orders ORDER BY created_at DESC, id DESC LIMIT ?1",
        )?;
        let rows = stmt
            .query_map([limit], map_order_row)?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    } else {
        let placeholders: Vec<String> = (1..=statuses.len()).map(|i| format!("?{i}")).collect();
        let sql = format!(
            "SELECT id, table_id, table_number, order_number, status, order_type, phone, address, customer_name,
                    total_amount, tax, discount, payment_method, created_at
             FROM orders WHERE status IN ({}) ORDER BY created_at DESC, id DESC LIMIT ?{}",
            placeholders.join(","),
            statuses.len() + 1
        );
        let mut bind_params: Vec<&dyn rusqlite::ToSql> = statuses
            .iter()
            .map(|s| s as &dyn rusqlite::ToSql)
            .collect();
        bind_params.push(&limit);
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt
            .query_map(bind_params.as_slice(), map_order_row)?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    attach_order_items(&conn, &mut orders, &recipes_map)?;
    Ok(Json(orders))
}

#[derive(Deserialize)]
struct OrderItemInput {
    dish_id: Option<i64>,
    quantity: Option<i64>,
}

#[derive(Deserialize)]
struct CreateOrderReq {
    order_type: Option<String>,
    items: Option<Vec<OrderItemInput>>,
    discount: Option<f64>,
    payment_method: Option<String>,
    table_number: Option<Value>,
    phone: Option<String>,
    address: Option<String>,
    customer_name: Option<String>,
}

fn parse_optional_table_number(v: Option<&Value>) -> Result<Option<i64>, ApiError> {
    let Some(val) = v else {
        return Ok(None);
    };
    match val {
        Value::Null => Ok(None),
        Value::Number(n) => n
            .as_i64()
            .filter(|&num| num >= 0)
            .map(Some)
            .ok_or_else(|| ApiError::bad_request("table_number must be an integer")),
        Value::String(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                Ok(None)
            } else {
                let num = trimmed
                    .parse::<i64>()
                    .map_err(|_| ApiError::bad_request("table_number must be an integer"))?;
                if num < 0 {
                    return Err(ApiError::bad_request("table_number must be non-negative"));
                }
                Ok(Some(num))
            }
        }
        _ => Err(ApiError::bad_request("table_number must be an integer")),
    }
}

async fn create_order(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreateOrderReq>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager", "Cashier"])?;

    let order_type = body.order_type.unwrap_or_else(|| "Dine in".to_string());
    if !valid_order_type(&order_type) {
        return Err(ApiError::bad_request("Invalid order_type"));
    }

    let phone = {
        let s = clean_opt_str(body.phone.as_deref());
        if s.is_empty() { None } else { Some(s) }
    };
    let address = {
        let s = clean_opt_str(body.address.as_deref());
        if s.is_empty() { None } else { Some(s) }
    };
    let customer_name = {
        let s = clean_opt_str(body.customer_name.as_deref());
        if s.is_empty() { None } else { Some(s) }
    };
    let table_number = parse_optional_table_number(body.table_number.as_ref())?;

    if order_type == "Delivery" && phone.is_none() {
        return Err(ApiError::bad_request(
            "Customer phone number is required for Delivery orders",
        ));
    }

    if let Some(ref pm) = body.payment_method {
        if pm != "Cash" && pm != "Card" {
            return Err(ApiError::bad_request("Invalid payment_method"));
        }
    }

    let requested_discount = body.discount.unwrap_or(0.0);
    if !requested_discount.is_finite() || requested_discount < 0.0 {
        return Err(ApiError::bad_request("Invalid discount"));
    }

    let items = body.items.unwrap_or_default();
    if items.is_empty() {
        return Err(ApiError::bad_request("Cart is empty"));
    }

    let mut aggregated: BTreeMap<i64, i64> = BTreeMap::new();
    for item in items {
        let dish_id = item
            .dish_id
            .ok_or_else(|| ApiError::bad_request("Invalid dish_id"))?;
        let qty = item.quantity.unwrap_or(1);
        if qty <= 0 {
            return Err(ApiError::bad_request("Item quantity must be at least 1"));
        }
        *aggregated.entry(dish_id).or_insert(0) += qty;
    }

    let mut conn = state.pool.get()?;
    let tx = conn.transaction()?;

    let mut dish_prices: HashMap<i64, f64> = HashMap::new();
    let mut subtotal = 0.0;
    for (&dish_id, &qty) in &aggregated {
        let row = tx
            .query_row(
                "SELECT name_en, price, is_available FROM dishes WHERE id = ?1",
                [dish_id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?, r.get::<_, i64>(2)? != 0)),
            )
            .optional()?;

        let Some((name_en, price, avail)) = row else {
            return Err(ApiError::bad_request("One or more dishes were not found"));
        };
        if !avail {
            return Err(ApiError::bad_request(format!(
                "Dish \"{name_en}\" is currently unavailable"
            )));
        }
        dish_prices.insert(dish_id, price);
        subtotal += price * (qty as f64);
    }

    // Menu prices are inclusive (tax = 0), discount clamped to subtotal
    let tax = 0.0;
    let discount = round2(requested_discount.min(subtotal));
    let total_amount = round2((subtotal - discount).max(0.0));

    let table_id: Option<i64> = match table_number {
        Some(tnum) => {
            let found = tx
                .query_row(
                    "SELECT id FROM restaurant_tables WHERE table_number = ?1",
                    [tnum],
                    |r| r.get::<_, i64>(0),
                )
                .optional()?;
            match found {
                Some(id) => Some(id),
                None => return Err(ApiError::bad_request(format!("Table #{tnum} not found"))),
            }
        }
        None => None,
    };

    let temp_num = format!("TMP-{}", Uuid::new_v4().simple());
    tx.execute(
        "INSERT INTO orders (table_id, table_number, order_number, status, order_type, phone, address, customer_name, total_amount, tax, discount, payment_method)
         VALUES (?1, ?2, ?3, 'Pending', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            table_id,
            table_number,
            temp_num,
            order_type,
            phone,
            address,
            customer_name,
            total_amount,
            tax,
            discount,
            body.payment_method
        ],
    )?;
    let order_id = tx.last_insert_rowid();
    let final_number = format!("F{:04}", 1000 + order_id);
    tx.execute(
        "UPDATE orders SET order_number = ?1 WHERE id = ?2",
        params![final_number, order_id],
    )?;

    for (&dish_id, &qty) in &aggregated {
        let price = dish_prices[&dish_id];
        tx.execute(
            "INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, ?3, ?4)",
            params![order_id, dish_id, qty, price],
        )?;

        // Deduct ingredient stock according to dish recipe
        let recipe_rows: Vec<(i64, f64)> = {
            let mut rstmt =
                tx.prepare("SELECT ingredient_id, quantity FROM recipes WHERE dish_id = ?1")?;
            let rows = rstmt
                .query_map([dish_id], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;
            rows
        };

        for (ing_id, recipe_qty) in recipe_rows {
            if let Some(current_stock) = tx
                .query_row(
                    "SELECT stock FROM ingredients WHERE id = ?1",
                    [ing_id],
                    |r| r.get::<_, f64>(0),
                )
                .optional()?
            {
                let consumed = round2(recipe_qty * (qty as f64));
                let new_stock = round2((current_stock - consumed).max(0.0));
                tx.execute(
                    "UPDATE ingredients SET stock = ?1 WHERE id = ?2",
                    params![new_stock, ing_id],
                )?;
                tx.execute(
                    "INSERT INTO inventory_logs (ingredient_id, quantity_changed, action) VALUES (?1, ?2, ?3)",
                    params![ing_id, -consumed, format!("Order #{final_number}")],
                )?;
            }
        }
    }

    if let Some(tid) = table_id {
        tx.execute(
            "UPDATE restaurant_tables SET status = 'Occupied', current_order_id = ?1 WHERE id = ?2",
            params![order_id, tid],
        )?;
    }

    tx.commit()?;

    let created = fetch_order_by_id(&conn, order_id)?;

    // Dispatch kitchen-station items to LAN thermal printer asynchronously
    if setting_or_default(&conn, "kitchen_printer_enabled", "true")
        .trim()
        .eq_ignore_ascii_case("true")
    {
        let kitchen_items: Vec<KitchenTicketItem> = created
            .items
            .iter()
            .filter(|it| it.station == "kitchen")
            .map(|it| KitchenTicketItem {
                name: if !it.dish_name_en.is_empty() {
                    it.dish_name_en.clone()
                } else {
                    it.dish_name_ar.clone()
                },
                quantity: it.quantity,
                notes: None,
            })
            .collect();
        if !kitchen_items.is_empty() {
            let k_ip = setting_or_default(&conn, "kitchen_printer_ip", "192.168.123.100");
            let k_port = setting_or_default(&conn, "kitchen_printer_port", "9100")
                .parse::<u16>()
                .unwrap_or(9100);
            let ticket = KitchenTicketData {
                order_number: created.order_number.clone(),
                table_number: created.table_number,
                order_type: created.order_type.clone(),
                time: None,
                date: None,
                items: kitchen_items,
                notes: if created.order_type == "Delivery" {
                    created.address.clone()
                } else {
                    None
                },
            };
            print_kitchen_async(ticket, k_ip, k_port);
        }
    }

    crate::firebase::schedule_sync(&state.pool);
    Ok((StatusCode::CREATED, Json(json!({ "order": created }))))
}

#[derive(Deserialize)]
struct UpdateStatusReq {
    status: Option<String>,
}

async fn update_order_status(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(order_id): Path<i64>,
    Json(body): Json<UpdateStatusReq>,
) -> Result<Json<OrderDto>, ApiError> {
    require_roles(
        &headers,
        &state.pool,
        &state.secret,
        &["Manager", "Chef", "Cashier"],
    )?;
    let status = clean_opt_str(body.status.as_deref());
    if !valid_status(&status) {
        return Err(ApiError::bad_request("Invalid status"));
    }

    let conn = state.pool.get()?;
    let affected = conn.execute(
        "UPDATE orders SET status = ?1 WHERE id = ?2",
        params![status, order_id],
    )?;
    if affected == 0 {
        return Err(ApiError::not_found("Order not found"));
    }

    let order = fetch_order_by_id(&conn, order_id)?;
    if status == "Served" {
        if let Some(tnum) = order.table_number {
            conn.execute(
                "UPDATE restaurant_tables SET status = 'Served'
                 WHERE table_number = ?1 AND (current_order_id = ?2 OR (current_order_id IS NULL AND status = 'Occupied'))",
                params![tnum, order.id],
            )?;
        }
    }
    crate::firebase::schedule_sync(&state.pool);
    Ok(Json(order))
}

#[derive(Deserialize)]
struct PayOrderReq {
    payment_method: Option<String>,
}

async fn pay_order(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(order_id): Path<i64>,
    Json(body): Json<PayOrderReq>,
) -> Result<Json<OrderDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager", "Cashier"])?;
    let pm = clean_opt_str(body.payment_method.as_deref());
    if pm != "Cash" && pm != "Card" {
        return Err(ApiError::bad_request("Invalid or missing payment method"));
    }

    let conn = state.pool.get()?;
    let affected = conn.execute(
        "UPDATE orders SET payment_method = ?1 WHERE id = ?2",
        params![pm, order_id],
    )?;
    if affected == 0 {
        return Err(ApiError::not_found("Order not found"));
    }
    crate::firebase::schedule_sync(&state.pool);
    Ok(Json(fetch_order_by_id(&conn, order_id)?))
}

// --- REPORTS ---

#[derive(Deserialize)]
pub(crate) struct PeriodFilterQuery {
    pub period: Option<String>,
    pub date: Option<String>,
    pub month: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub tz_offset: Option<String>,
}

struct DateWindow {
    period: String,
    start_utc: Option<String>,
    end_utc: Option<String>,
    start_label: Option<String>,
    end_label: Option<String>,
    tz_offset_min: i64,
}

pub(crate) fn server_tz_offset_minutes() -> i64 {
    -(Local::now().offset().local_minus_utc() as i64 / 60)
}

fn parse_tz_offset(raw: Option<&str>) -> Result<i64, ApiError> {
    let Some(s) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(server_tz_offset_minutes());
    };
    let val = s
        .parse::<i64>()
        .map_err(|_| ApiError::bad_request("Invalid tz_offset parameter"))?;
    if !(-840..=840).contains(&val) {
        return Err(ApiError::bad_request("tz_offset out of range"));
    }
    Ok(val)
}

fn resolve_date_window(
    query: &PeriodFilterQuery,
    default_period: &str,
) -> Result<DateWindow, ApiError> {
    let tz_offset_min = parse_tz_offset(query.tz_offset.as_deref())?;
    let tz_delta = Duration::minutes(tz_offset_min);
    let now_local = (Utc::now().naive_utc() - tz_delta).date();

    let date_str = clean_opt_str(query.date.as_deref());
    let month_str = clean_opt_str(query.month.as_deref());
    let start_str = clean_opt_str(query.start_date.as_deref());
    let end_str = clean_opt_str(query.end_date.as_deref());
    let period = {
        let p = clean_opt_str(query.period.as_deref());
        if p.is_empty() {
            default_period.to_string()
        } else {
            p
        }
    };

    let fmt_utc = |local_date: NaiveDate| -> String {
        let dt = local_date.and_hms_opt(0, 0, 0).unwrap() + tz_delta;
        dt.format("%Y-%m-%d %H:%M:%S").to_string()
    };

    if !date_str.is_empty() {
        let d = NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
            .map_err(|_| ApiError::bad_request("Invalid date format (expected YYYY-MM-DD)"))?;
        let next_d = d + Duration::days(1);
        return Ok(DateWindow {
            period: "date".to_string(),
            start_utc: Some(fmt_utc(d)),
            end_utc: Some(fmt_utc(next_d)),
            start_label: Some(date_str.clone()),
            end_label: Some(date_str),
            tz_offset_min,
        });
    }

    if !month_str.is_empty() {
        let parts: Vec<&str> = month_str.split('-').collect();
        if parts.len() != 2 || parts[0].len() != 4 || parts[1].len() != 2 {
            return Err(ApiError::bad_request("Invalid month format (expected YYYY-MM)"));
        }
        let y: i32 = parts[0]
            .parse()
            .map_err(|_| ApiError::bad_request("Invalid month format (expected YYYY-MM)"))?;
        let m: u32 = parts[1]
            .parse()
            .map_err(|_| ApiError::bad_request("Invalid month format (expected YYYY-MM)"))?;
        let start_d = NaiveDate::from_ymd_opt(y, m, 1)
            .ok_or_else(|| ApiError::bad_request("Invalid month format (expected YYYY-MM)"))?;
        let end_d = if start_d.month() == 12 {
            NaiveDate::from_ymd_opt(start_d.year() + 1, 1, 1)
        } else {
            NaiveDate::from_ymd_opt(start_d.year(), start_d.month() + 1, 1)
        }
        .ok_or_else(|| ApiError::bad_request("Invalid month"))?;
        let last_d = end_d - Duration::days(1);
        return Ok(DateWindow {
            period: "month".to_string(),
            start_utc: Some(fmt_utc(start_d)),
            end_utc: Some(fmt_utc(end_d)),
            start_label: Some(start_d.format("%Y-%m-%d").to_string()),
            end_label: Some(last_d.format("%Y-%m-%d").to_string()),
            tz_offset_min,
        });
    }

    if !start_str.is_empty() || !end_str.is_empty() {
        let s_d = if !start_str.is_empty() {
            NaiveDate::parse_from_str(&start_str, "%Y-%m-%d")
                .map_err(|_| ApiError::bad_request("Invalid start_date format"))?
        } else {
            NaiveDate::from_ymd_opt(2000, 1, 1).unwrap()
        };
        let e_d = if !end_str.is_empty() {
            NaiveDate::parse_from_str(&end_str, "%Y-%m-%d")
                .map_err(|_| ApiError::bad_request("Invalid end_date format"))?
        } else {
            now_local
        };
        if s_d > e_d {
            return Err(ApiError::bad_request("start_date must not be after end_date"));
        }
        let end_excl = e_d + Duration::days(1);
        return Ok(DateWindow {
            period: "custom".to_string(),
            start_utc: Some(fmt_utc(s_d)),
            end_utc: Some(fmt_utc(end_excl)),
            start_label: Some(s_d.format("%Y-%m-%d").to_string()),
            end_label: Some(e_d.format("%Y-%m-%d").to_string()),
            tz_offset_min,
        });
    }

    match period.as_str() {
        "today" => {
            let next_d = now_local + Duration::days(1);
            let d_lbl = now_local.format("%Y-%m-%d").to_string();
            Ok(DateWindow {
                period,
                start_utc: Some(fmt_utc(now_local)),
                end_utc: Some(fmt_utc(next_d)),
                start_label: Some(d_lbl.clone()),
                end_label: Some(d_lbl),
                tz_offset_min,
            })
        }
        "week" => {
            let s_d = now_local - Duration::days(6);
            let next_d = now_local + Duration::days(1);
            Ok(DateWindow {
                period,
                start_utc: Some(fmt_utc(s_d)),
                end_utc: Some(fmt_utc(next_d)),
                start_label: Some(s_d.format("%Y-%m-%d").to_string()),
                end_label: Some(now_local.format("%Y-%m-%d").to_string()),
                tz_offset_min,
            })
        }
        "month" => {
            let s_d = now_local - Duration::days(29);
            let next_d = now_local + Duration::days(1);
            Ok(DateWindow {
                period,
                start_utc: Some(fmt_utc(s_d)),
                end_utc: Some(fmt_utc(next_d)),
                start_label: Some(s_d.format("%Y-%m-%d").to_string()),
                end_label: Some(now_local.format("%Y-%m-%d").to_string()),
                tz_offset_min,
            })
        }
        "all" => Ok(DateWindow {
            period,
            start_utc: None,
            end_utc: None,
            start_label: None,
            end_label: None,
            tz_offset_min,
        }),
        _ => Err(ApiError::bad_request("Invalid period filter")),
    }
}

fn compute_ingredient_usage_window(
    conn: &Connection,
    start_utc: Option<&str>,
    end_utc: Option<&str>,
) -> rusqlite::Result<(HashMap<i64, f64>, HashMap<i64, f64>)> {
    let mut sales_by_ing: HashMap<i64, f64> = HashMap::new();
    {
        let (sql, params_vec): (String, Vec<String>) = match (start_utc, end_utc) {
            (Some(s), Some(e)) => (
                "SELECT r.ingredient_id, COALESCE(SUM(oi.quantity * r.quantity), 0.0)
                 FROM recipes r
                 JOIN dishes d ON r.dish_id = d.id
                 JOIN order_items oi ON oi.dish_id = d.id
                 JOIN orders o ON o.id = oi.order_id
                 WHERE o.created_at >= ?1 AND o.created_at < ?2
                 GROUP BY r.ingredient_id"
                    .to_string(),
                vec![s.to_string(), e.to_string()],
            ),
            (Some(s), None) => (
                "SELECT r.ingredient_id, COALESCE(SUM(oi.quantity * r.quantity), 0.0)
                 FROM recipes r
                 JOIN dishes d ON r.dish_id = d.id
                 JOIN order_items oi ON oi.dish_id = d.id
                 JOIN orders o ON o.id = oi.order_id
                 WHERE o.created_at >= ?1
                 GROUP BY r.ingredient_id"
                    .to_string(),
                vec![s.to_string()],
            ),
            _ => (
                "SELECT r.ingredient_id, COALESCE(SUM(oi.quantity * r.quantity), 0.0)
                 FROM recipes r
                 JOIN dishes d ON r.dish_id = d.id
                 JOIN order_items oi ON oi.dish_id = d.id
                 GROUP BY r.ingredient_id"
                    .to_string(),
                Vec::new(),
            ),
        };
        let mut stmt = conn.prepare(&sql)?;
        let refs: Vec<&dyn rusqlite::ToSql> =
            params_vec.iter().map(|p| p as &dyn rusqlite::ToSql).collect();
        let rows = stmt.query_map(refs.as_slice(), |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?))
        })?;
        for row in rows {
            let (id, val) = row?;
            sales_by_ing.insert(id, val);
        }
    }

    let mut manual_by_ing: HashMap<i64, f64> = HashMap::new();
    {
        let (sql, params_vec): (String, Vec<String>) = match (start_utc, end_utc) {
            (Some(s), Some(e)) => (
                "SELECT ingredient_id, COALESCE(SUM(ABS(quantity_changed)), 0.0)
                 FROM inventory_logs
                 WHERE action LIKE 'usage%' AND created_at >= ?1 AND created_at < ?2
                 GROUP BY ingredient_id"
                    .to_string(),
                vec![s.to_string(), e.to_string()],
            ),
            (Some(s), None) => (
                "SELECT ingredient_id, COALESCE(SUM(ABS(quantity_changed)), 0.0)
                 FROM inventory_logs
                 WHERE action LIKE 'usage%' AND created_at >= ?1
                 GROUP BY ingredient_id"
                    .to_string(),
                vec![s.to_string()],
            ),
            _ => (
                "SELECT ingredient_id, COALESCE(SUM(ABS(quantity_changed)), 0.0)
                 FROM inventory_logs
                 WHERE action LIKE 'usage%'
                 GROUP BY ingredient_id"
                    .to_string(),
                Vec::new(),
            ),
        };
        let mut stmt = conn.prepare(&sql)?;
        let refs: Vec<&dyn rusqlite::ToSql> =
            params_vec.iter().map(|p| p as &dyn rusqlite::ToSql).collect();
        let rows = stmt.query_map(refs.as_slice(), |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?))
        })?;
        for row in rows {
            let (id, val) = row?;
            manual_by_ing.insert(id, val);
        }
    }

    Ok((sales_by_ing, manual_by_ing))
}

pub(crate) fn compute_reports_payload(
    conn: &Connection,
    query: &PeriodFilterQuery,
    default_period: &str,
) -> Result<ReportsResponseDto, ApiError> {
    let win = resolve_date_window(query, default_period)?;

    let (where_orders, order_params): (&str, Vec<String>) =
        match (win.start_utc.as_deref(), win.end_utc.as_deref()) {
            (Some(s), Some(e)) => (
                "WHERE o.created_at >= ?1 AND o.created_at < ?2",
                vec![s.to_string(), e.to_string()],
            ),
            (Some(s), None) => ("WHERE o.created_at >= ?1", vec![s.to_string()]),
            _ => ("", Vec::new()),
        };
    let param_refs: Vec<&dyn rusqlite::ToSql> = order_params
        .iter()
        .map(|p| p as &dyn rusqlite::ToSql)
        .collect();

    let prod_sql = format!(
        "SELECT d.id, d.name_en, d.name_ar, d.name_fr,
                COALESCE(SUM(oi.quantity), 0) AS total_qty,
                COALESCE(SUM(oi.quantity * oi.price), 0.0) AS total_rev
         FROM dishes d
         JOIN order_items oi ON oi.dish_id = d.id
         JOIN orders o ON o.id = oi.order_id
         {where_orders}
         GROUP BY d.id
         ORDER BY total_qty DESC, total_rev DESC"
    );
    let product_consumption: Vec<BestSellerDto> = {
        let mut stmt = conn.prepare(&prod_sql)?;
        let rows = stmt
            .query_map(param_refs.as_slice(), |r| {
                Ok(BestSellerDto {
                    id: r.get(0)?,
                    name_en: r.get(1)?,
                    name_ar: r.get(2)?,
                    name_fr: r.get(3)?,
                    quantity: r.get(4)?,
                    revenue: round2(r.get(5)?),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };
    let best_sellers: Vec<BestSellerDto> = product_consumption.iter().take(10).cloned().collect();
    let total_items_sold: i64 = product_consumption.iter().map(|p| p.quantity).sum();

    let summary_sql = format!(
        "SELECT COUNT(o.id), COALESCE(SUM(o.total_amount), 0.0) FROM orders o {where_orders}"
    );
    let (total_orders, total_revenue) = conn.query_row(&summary_sql, param_refs.as_slice(), |r| {
        Ok((r.get::<_, i64>(0)?, round2(r.get::<_, f64>(1)?)))
    })?;
    let average_order_value = if total_orders > 0 {
        round2(total_revenue / (total_orders as f64))
    } else {
        0.0
    };

    // Day-by-day local aggregation directly in SQLite
    let shift_minutes = -win.tz_offset_min;
    let tz_modifier = format!("{shift_minutes:+} minutes");
    let mut daily_params: Vec<&dyn rusqlite::ToSql> = param_refs.clone();
    let tz_idx = daily_params.len() + 1;
    daily_params.push(&tz_modifier);

    let day_expr = format!("date(datetime(o.created_at, ?{tz_idx}))");
    let daily_where = if where_orders.is_empty() {
        "WHERE o.created_at IS NOT NULL".to_string()
    } else {
        format!("{where_orders} AND o.created_at IS NOT NULL")
    };

    let daily_items_sql = format!(
        "SELECT {day_expr} AS local_day, COALESCE(SUM(oi.quantity), 0)
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         {daily_where}
         GROUP BY local_day"
    );
    let mut items_by_day: HashMap<String, i64> = HashMap::new();
    {
        let mut stmt = conn.prepare(&daily_items_sql)?;
        let rows = stmt.query_map(daily_params.as_slice(), |r| {
            Ok((r.get::<_, Option<String>>(0)?, r.get::<_, i64>(1)?))
        })?;
        for row in rows {
            if let (Some(day), qty) = row? {
                items_by_day.insert(day, qty);
            }
        }
    }

    let daily_orders_sql = format!(
        "SELECT {day_expr} AS local_day, COUNT(o.id), COALESCE(SUM(o.total_amount), 0.0)
         FROM orders o
         {daily_where}
         GROUP BY local_day
         ORDER BY local_day DESC"
    );
    let daily_breakdown: Vec<DailyBreakdownDto> = {
        let mut stmt = conn.prepare(&daily_orders_sql)?;
        let rows = stmt.query_map(daily_params.as_slice(), |r| {
            Ok((
                r.get::<_, Option<String>>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, f64>(2)?,
            ))
        })?;
        let mut out = Vec::new();
        for row in rows {
            if let (Some(day_key), orders_count, rev) = row? {
                let items_sold = items_by_day.get(&day_key).copied().unwrap_or(0);
                out.push(DailyBreakdownDto {
                    date: day_key,
                    orders_count,
                    items_sold,
                    revenue: round2(rev),
                });
            }
        }
        out
    };

    // Ingredient consumption over same period
    let (sales_by_ing, manual_by_ing) =
        compute_ingredient_usage_window(&conn, win.start_utc.as_deref(), win.end_utc.as_deref())?;
    let raw_ings = {
        let mut stmt = conn.prepare(
            "SELECT id, name_en, name_ar, name_fr, stock, unit, min_threshold, COALESCE(purchase_price, 0.0)
             FROM ingredients ORDER BY id ASC",
        )?;
        let rows = stmt
            .query_map([], map_ingredient_row)?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let mut ingredient_consumption = Vec::new();
    let mut total_ingredient_cost = 0.0;
    for ing in raw_ings {
        let used_from_orders = round2(sales_by_ing.get(&ing.id).copied().unwrap_or(0.0));
        let used_manual = round2(manual_by_ing.get(&ing.id).copied().unwrap_or(0.0));
        let total_used = round2(used_from_orders + used_manual);
        let total_cost = round2(total_used * ing.purchase_price);
        if total_used > 0.0 {
            total_ingredient_cost = round2(total_ingredient_cost + total_cost);
            ingredient_consumption.push(PeriodIngredientConsumptionDto {
                id: ing.id,
                name_en: ing.name_en,
                name_ar: ing.name_ar,
                name_fr: ing.name_fr,
                unit: ing.unit,
                purchase_price: ing.purchase_price,
                used_from_orders,
                used_manual,
                total_used,
                total_cost,
            });
        }
    }
    ingredient_consumption.sort_by(|a, b| {
        b.total_used
            .partial_cmp(&a.total_used)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    Ok(ReportsResponseDto {
        period: win.period,
        start_date: win.start_label,
        end_date: win.end_label,
        best_sellers,
        product_consumption,
        daily_breakdown,
        ingredient_consumption,
        summary: ReportsSummaryDto {
            total_orders,
            total_revenue,
            total_items_sold,
            average_order_value,
            total_ingredient_cost,
        },
    })
}

async fn get_reports(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<PeriodFilterQuery>,
) -> Result<Json<ReportsResponseDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    Ok(Json(compute_reports_payload(&conn, &query, "all")?))
}

// --- INVENTORY & RECIPES ---

fn compute_daily_ingredient_usage(
    conn: &Connection,
    tz_offset_min: i64,
) -> rusqlite::Result<(HashMap<i64, f64>, HashMap<i64, f64>)> {
    let tz_delta = Duration::minutes(tz_offset_min);
    let now_local = (Utc::now().naive_utc() - tz_delta).date();
    let start_utc = (now_local.and_hms_opt(0, 0, 0).unwrap() + tz_delta)
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    let end_utc = ((now_local + Duration::days(1)).and_hms_opt(0, 0, 0).unwrap() + tz_delta)
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    compute_ingredient_usage_window(conn, Some(&start_utc), Some(&end_utc))
}

fn map_ingredient_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<IngredientDto> {
    let stock = round2(r.get::<_, f64>(4)?);
    let min_threshold = round2(r.get::<_, f64>(6)?);
    let purchase_price = round2(r.get::<_, f64>(7)?);
    Ok(IngredientDto {
        id: r.get(0)?,
        name_en: r.get(1)?,
        name_ar: r.get(2)?,
        name_fr: r.get(3)?,
        stock,
        unit: r.get(5)?,
        min_threshold,
        purchase_price,
        is_low_stock: stock > 0.0 && stock <= min_threshold,
        is_out_of_stock: stock <= 0.0,
        used_today: None,
        cost_today: None,
    })
}

fn fetch_ingredient_by_id(conn: &Connection, ing_id: i64) -> Result<IngredientDto, ApiError> {
    conn.query_row(
        "SELECT id, name_en, name_ar, name_fr, stock, unit, min_threshold, COALESCE(purchase_price, 0.0)
         FROM ingredients WHERE id = ?1",
        [ing_id],
        map_ingredient_row,
    )
    .optional()?
    .ok_or_else(|| ApiError::not_found("Ingredient not found"))
}

#[derive(Deserialize)]
struct TzOnlyQuery {
    tz_offset: Option<String>,
}

async fn get_ingredients(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<TzOnlyQuery>,
) -> Result<Json<Vec<IngredientDto>>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let tz_offset_min = parse_tz_offset(query.tz_offset.as_deref())?;
    let conn = state.pool.get()?;
    let (sales_by_ing, manual_by_ing) = compute_daily_ingredient_usage(&conn, tz_offset_min)?;

    let mut stmt = conn.prepare(
        "SELECT id, name_en, name_ar, name_fr, stock, unit, min_threshold, COALESCE(purchase_price, 0.0)
         FROM ingredients ORDER BY id ASC",
    )?;
    let list = stmt
        .query_map([], map_ingredient_row)?
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .map(|mut ing| {
            let used = round2(
                sales_by_ing.get(&ing.id).copied().unwrap_or(0.0)
                    + manual_by_ing.get(&ing.id).copied().unwrap_or(0.0),
            );
            let cost = round2(used * ing.purchase_price);
            ing.used_today = Some(used);
            ing.cost_today = Some(cost);
            ing
        })
        .collect();

    Ok(Json(list))
}

#[derive(Deserialize)]
struct IngredientReq {
    name_en: Option<String>,
    name_ar: Option<String>,
    name_fr: Option<String>,
    unit: Option<String>,
    stock: Option<f64>,
    min_threshold: Option<f64>,
    purchase_price: Option<f64>,
}

async fn create_ingredient(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<IngredientReq>,
) -> Result<(StatusCode, Json<IngredientDto>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let name_en = clean_opt_str(body.name_en.as_deref());
    let name_ar = clean_opt_str(body.name_ar.as_deref());
    let name_fr = clean_opt_str(body.name_fr.as_deref());
    let unit = {
        let u = clean_opt_str(body.unit.as_deref());
        if u.is_empty() { "kg".to_string() } else { u }
    };

    if (name_en.is_empty() && name_ar.is_empty()) || unit.is_empty() {
        return Err(ApiError::bad_request("Name and unit required"));
    }

    let stock = round2(body.stock.unwrap_or(0.0));
    let min_threshold = round2(body.min_threshold.unwrap_or(10.0));
    let purchase_price = round2(body.purchase_price.unwrap_or(0.0));
    if !stock.is_finite()
        || stock < 0.0
        || !min_threshold.is_finite()
        || min_threshold < 0.0
        || !purchase_price.is_finite()
        || purchase_price < 0.0
    {
        return Err(ApiError::bad_request("Numeric fields must be non-negative"));
    }

    let final_en = if name_en.is_empty() { name_ar.clone() } else { name_en.clone() };
    let final_ar = if name_ar.is_empty() { name_en.clone() } else { name_ar.clone() };
    let final_fr = if !name_fr.is_empty() {
        name_fr
    } else if !name_en.is_empty() {
        name_en
    } else {
        name_ar
    };

    let conn = state.pool.get()?;
    conn.execute(
        "INSERT INTO ingredients (name_en, name_ar, name_fr, stock, unit, min_threshold, purchase_price)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            final_en,
            final_ar,
            final_fr,
            stock,
            unit,
            min_threshold,
            purchase_price
        ],
    )?;
    let id = conn.last_insert_rowid();

    Ok((StatusCode::CREATED, Json(fetch_ingredient_by_id(&conn, id)?)))
}

async fn update_ingredient(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(ing_id): Path<i64>,
    Json(body): Json<IngredientReq>,
) -> Result<Json<IngredientDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let mut ing = fetch_ingredient_by_id(&conn, ing_id)?;

    if let Some(v) = body.name_en.as_deref() {
        let t = v.trim();
        if !t.is_empty() {
            ing.name_en = t.to_string();
        }
    }
    if let Some(v) = body.name_ar.as_deref() {
        let t = v.trim();
        if !t.is_empty() {
            ing.name_ar = t.to_string();
        }
    }
    if let Some(v) = body.name_fr.as_deref() {
        let t = v.trim();
        if !t.is_empty() {
            ing.name_fr = t.to_string();
        }
    }
    if let Some(v) = body.unit.as_deref() {
        let t = v.trim();
        if !t.is_empty() {
            ing.unit = t.to_string();
        }
    }
    if let Some(v) = body.stock {
        if !v.is_finite() || v < 0.0 {
            return Err(ApiError::bad_request("stock must be non-negative"));
        }
        ing.stock = round2(v);
    }
    if let Some(v) = body.min_threshold {
        if !v.is_finite() || v < 0.0 {
            return Err(ApiError::bad_request("min_threshold must be non-negative"));
        }
        ing.min_threshold = round2(v);
    }
    if let Some(v) = body.purchase_price {
        if !v.is_finite() || v < 0.0 {
            return Err(ApiError::bad_request("purchase_price must be non-negative"));
        }
        ing.purchase_price = round2(v);
    }

    conn.execute(
        "UPDATE ingredients SET name_en = ?1, name_ar = ?2, name_fr = ?3, stock = ?4, unit = ?5, min_threshold = ?6, purchase_price = ?7 WHERE id = ?8",
        params![
            ing.name_en,
            ing.name_ar,
            ing.name_fr,
            ing.stock,
            ing.unit,
            ing.min_threshold,
            ing.purchase_price,
            ing.id
        ],
    )?;

    Ok(Json(fetch_ingredient_by_id(&conn, ing.id)?))
}

async fn delete_ingredient(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(ing_id): Path<i64>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let mut conn = state.pool.get()?;
    let tx = conn.transaction()?;
    let exists: i64 = tx.query_row(
        "SELECT COUNT(*) FROM ingredients WHERE id = ?1",
        [ing_id],
        |r| r.get(0),
    )?;
    if exists == 0 {
        return Err(ApiError::not_found("Ingredient not found"));
    }
    tx.execute("DELETE FROM recipes WHERE ingredient_id = ?1", [ing_id])?;
    tx.execute(
        "DELETE FROM inventory_logs WHERE ingredient_id = ?1",
        [ing_id],
    )?;
    tx.execute("DELETE FROM ingredients WHERE id = ?1", [ing_id])?;
    tx.commit()?;
    Ok(Json(json!({ "success": true })))
}

#[derive(Deserialize)]
struct LogIngredientReq {
    action_type: Option<String>,
    quantity: Option<f64>,
}

async fn log_ingredient_action(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(ing_id): Path<i64>,
    Json(body): Json<LogIngredientReq>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let action_type = body.action_type.unwrap_or_else(|| "restock".to_string());
    if action_type != "restock" && action_type != "usage" {
        return Err(ApiError::bad_request("Invalid action_type"));
    }
    let qty = round2(body.quantity.unwrap_or(0.0));
    if !qty.is_finite() || qty <= 0.0 {
        return Err(ApiError::bad_request("Quantity must be greater than 0"));
    }

    let mut conn = state.pool.get()?;
    let ing = fetch_ingredient_by_id(&conn, ing_id)?;

    let (new_stock, log_action, qty_changed) = if action_type == "restock" {
        (round2(ing.stock + qty), "restock", qty)
    } else {
        (round2((ing.stock - qty).max(0.0)), "usage (manual)", -qty)
    };

    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE ingredients SET stock = ?1 WHERE id = ?2",
        params![new_stock, ing_id],
    )?;
    tx.execute(
        "INSERT INTO inventory_logs (ingredient_id, quantity_changed, action) VALUES (?1, ?2, ?3)",
        params![ing_id, qty_changed, log_action],
    )?;
    let log_id = tx.last_insert_rowid();
    tx.commit()?;
    crate::firebase::schedule_sync(&state.pool);

    let updated_ing = fetch_ingredient_by_id(&conn, ing_id)?;
    let log_dto = conn.query_row(
        "SELECT l.id, l.ingredient_id, i.name_en, i.name_ar, i.name_fr, l.quantity_changed, l.action, l.created_at
         FROM inventory_logs l
         JOIN ingredients i ON i.id = l.ingredient_id
         WHERE l.id = ?1",
        [log_id],
        |r| {
            Ok(InventoryLogDto {
                id: r.get(0)?,
                ingredient_id: r.get(1)?,
                ingredient_name_en: r.get(2)?,
                ingredient_name_ar: r.get(3)?,
                ingredient_name_fr: r.get(4)?,
                quantity_changed: r.get(5)?,
                action: r.get(6)?,
                created_at: format_utc_iso(r.get(7)?),
            })
        },
    )?;

    Ok(Json(json!({
        "ingredient": updated_ing,
        "log": log_dto
    })))
}

async fn get_all_recipes(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Vec<RecipeIngredientDto>>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT r.ingredient_id, i.name_en, i.name_ar, i.name_fr, r.quantity, i.unit
         FROM recipes r
         JOIN ingredients i ON i.id = r.ingredient_id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(RecipeIngredientDto {
                ingredient_id: r.get(0)?,
                name_en: r.get(1)?,
                name_ar: r.get(2)?,
                name_fr: r.get(3)?,
                quantity: r.get(4)?,
                unit: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Json(rows))
}

async fn get_dish_recipes(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(dish_id): Path<i64>,
) -> Result<Json<DishRecipeResponseDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;

    let (dish_name_en, dish_name_ar, dish_name_fr, dish_price) = conn
        .query_row(
            "SELECT name_en, name_ar, name_fr, price FROM dishes WHERE id = ?1",
            [dish_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, f64>(3)?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Dish not found"))?;

    let mut stmt = conn.prepare(
        "SELECT r.ingredient_id, i.name_en, i.name_ar, i.name_fr, r.quantity, i.unit, COALESCE(i.purchase_price, 0.0)
         FROM recipes r
         JOIN ingredients i ON i.id = r.ingredient_id
         WHERE r.dish_id = ?1",
    )?;

    let mut total_est_cost = 0.0;
    let recipes = stmt
        .query_map([dish_id], |r| {
            let quantity: f64 = r.get(4)?;
            let purchase_price = round2(r.get::<_, f64>(6)?);
            let cost_per_serving = round2(quantity * purchase_price);
            Ok(DishRecipeItemDto {
                ingredient_id: r.get(0)?,
                name_en: r.get(1)?,
                name_ar: r.get(2)?,
                name_fr: r.get(3)?,
                quantity,
                unit: r.get(5)?,
                purchase_price: Some(purchase_price),
                cost_per_serving: Some(cost_per_serving),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    for item in &recipes {
        total_est_cost += item.cost_per_serving.unwrap_or(0.0);
    }

    let estimated_cost = round2(total_est_cost);
    let dish_price = round2(dish_price);
    let margin = round2(dish_price - estimated_cost);

    Ok(Json(DishRecipeResponseDto {
        dish_id,
        dish_name_en,
        dish_name_ar,
        dish_name_fr,
        dish_price,
        estimated_cost,
        margin,
        recipes,
    }))
}

#[derive(Deserialize)]
struct UpsertRecipeReq {
    ingredient_id: Option<i64>,
    quantity: Option<f64>,
}

async fn add_or_update_dish_recipe(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(dish_id): Path<i64>,
    Json(body): Json<UpsertRecipeReq>,
) -> Result<Json<RecipeIngredientDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let ingredient_id = body
        .ingredient_id
        .ok_or_else(|| ApiError::bad_request("Valid ingredient ID and quantity required"))?;
    let quantity = round3(body.quantity.unwrap_or(0.0));
    if !quantity.is_finite() || quantity <= 0.0 {
        return Err(ApiError::bad_request(
            "Valid ingredient ID and quantity required",
        ));
    }

    let conn = state.pool.get()?;
    let dish_exists: i64 =
        conn.query_row("SELECT COUNT(*) FROM dishes WHERE id = ?1", [dish_id], |r| {
            r.get(0)
        })?;
    if dish_exists == 0 {
        return Err(ApiError::not_found("Dish not found"));
    }

    let ing_opt = conn
        .query_row(
            "SELECT name_en, name_ar, name_fr, unit FROM ingredients WHERE id = ?1",
            [ingredient_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                ))
            },
        )
        .optional()?;
    let Some((name_en, name_ar, name_fr, unit)) = ing_opt else {
        return Err(ApiError::bad_request(
            "Valid ingredient ID and quantity required",
        ));
    };

    let existing_id: Option<i64> = conn
        .query_row(
            "SELECT id FROM recipes WHERE dish_id = ?1 AND ingredient_id = ?2",
            params![dish_id, ingredient_id],
            |r| r.get(0),
        )
        .optional()?;

    if let Some(rid) = existing_id {
        conn.execute(
            "UPDATE recipes SET quantity = ?1 WHERE id = ?2",
            params![quantity, rid],
        )?;
    } else {
        conn.execute(
            "INSERT INTO recipes (dish_id, ingredient_id, quantity) VALUES (?1, ?2, ?3)",
            params![dish_id, ingredient_id, quantity],
        )?;
    }

    Ok(Json(RecipeIngredientDto {
        ingredient_id,
        name_en,
        name_ar,
        name_fr,
        quantity,
        unit,
    }))
}

async fn remove_ingredient_from_dish(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path((dish_id, ingredient_id)): Path<(i64, i64)>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    conn.execute(
        "DELETE FROM recipes WHERE dish_id = ?1 AND ingredient_id = ?2",
        params![dish_id, ingredient_id],
    )?;
    Ok(Json(json!({ "success": true })))
}

pub(crate) fn compute_daily_inventory_payload(
    conn: &Connection,
    query: &PeriodFilterQuery,
) -> Result<DailyInventorySummaryDto, ApiError> {
    let win = resolve_date_window(query, "today")?;
    let (sales_by_ing, manual_by_ing) =
        compute_ingredient_usage_window(&conn, win.start_utc.as_deref(), win.end_utc.as_deref())?;

    let mut stmt = conn.prepare(
        "SELECT id, name_en, name_ar, name_fr, stock, unit, min_threshold, COALESCE(purchase_price, 0.0)
         FROM ingredients ORDER BY id ASC",
    )?;
    let raw_ingredients = stmt
        .query_map([], map_ingredient_row)?
        .collect::<Result<Vec<_>, _>>()?;

    let total_ingredients_count = raw_ingredients.len();
    let mut total_daily_cost = 0.0;
    let mut items_used_count = 0usize;
    let mut low_stock_count = 0usize;
    let mut out_of_stock_count = 0usize;
    let mut breakdown = Vec::with_capacity(total_ingredients_count);

    for ing in raw_ingredients {
        if ing.is_out_of_stock {
            out_of_stock_count += 1;
        } else if ing.is_low_stock {
            low_stock_count += 1;
        }

        let used_today = round2(
            sales_by_ing.get(&ing.id).copied().unwrap_or(0.0)
                + manual_by_ing.get(&ing.id).copied().unwrap_or(0.0),
        );
        let cost_today = round2(used_today * ing.purchase_price);

        if used_today > 0.0 {
            items_used_count += 1;
            total_daily_cost += cost_today;
        }

        breakdown.push(DailySummaryIngredientDto {
            id: ing.id,
            name_ar: ing.name_ar,
            name_en: ing.name_en,
            name_fr: ing.name_fr,
            stock: ing.stock,
            unit: ing.unit,
            purchase_price: ing.purchase_price,
            used_today,
            cost_today,
            is_low_stock: ing.is_low_stock,
            is_out_of_stock: ing.is_out_of_stock,
        });
    }

    Ok(DailyInventorySummaryDto {
        period: win.period,
        start_date: win.start_label,
        end_date: win.end_label,
        total_daily_cost: round2(total_daily_cost),
        items_used_count,
        total_ingredients_count,
        low_stock_count,
        out_of_stock_count,
        ingredients: breakdown,
    })
}

async fn get_daily_inventory_summary(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<PeriodFilterQuery>,
) -> Result<Json<DailyInventorySummaryDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    Ok(Json(compute_daily_inventory_payload(&conn, &query)?))
}

// --- RESTAURANT TABLES ---

fn fetch_table_by_id(conn: &Connection, table_id: i64) -> Result<RestaurantTableDto, ApiError> {
    let mut tbl = conn
        .query_row(
            "SELECT id, table_number, capacity, status, current_order_id FROM restaurant_tables WHERE id = ?1",
            [table_id],
            |r| {
                Ok(RestaurantTableDto {
                    id: r.get(0)?,
                    table_number: r.get(1)?,
                    capacity: r.get(2)?,
                    status: r.get(3)?,
                    current_order_id: r.get(4)?,
                    current_order: None,
                })
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::not_found("Table not found"))?;

    if let Some(oid) = tbl.current_order_id {
        tbl.current_order = fetch_order_by_id(conn, oid).ok();
    }
    Ok(tbl)
}

async fn get_tables(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Vec<RestaurantTableDto>>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;
    let conn = state.pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, table_number, capacity, status, current_order_id
         FROM restaurant_tables ORDER BY table_number ASC",
    )?;
    let mut tables = stmt
        .query_map([], |r| {
            Ok(RestaurantTableDto {
                id: r.get(0)?,
                table_number: r.get(1)?,
                capacity: r.get(2)?,
                status: r.get(3)?,
                current_order_id: r.get(4)?,
                current_order: None,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    for tbl in tables.iter_mut() {
        if let Some(oid) = tbl.current_order_id {
            tbl.current_order = fetch_order_by_id(&conn, oid).ok();
        }
    }

    Ok(Json(tables))
}

#[derive(Deserialize)]
struct AddTableReq {
    table_number: Option<i64>,
    capacity: Option<i64>,
}

async fn add_table(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<AddTableReq>,
) -> Result<(StatusCode, Json<RestaurantTableDto>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let table_num = body
        .table_number
        .ok_or_else(|| ApiError::bad_request("table_number is required"))?;
    let capacity = body.capacity.unwrap_or(4);
    if table_num <= 0 || capacity <= 0 {
        return Err(ApiError::bad_request(
            "Table number and capacity must be positive",
        ));
    }

    let conn = state.pool.get()?;
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM restaurant_tables WHERE table_number = ?1",
        [table_num],
        |r| r.get(0),
    )?;
    if exists > 0 {
        return Err(ApiError::bad_request(format!(
            "Table #{table_num} already exists"
        )));
    }

    conn.execute(
        "INSERT INTO restaurant_tables (table_number, capacity, status) VALUES (?1, ?2, 'Available')",
        params![table_num, capacity],
    )?;
    let id = conn.last_insert_rowid();

    Ok((StatusCode::CREATED, Json(fetch_table_by_id(&conn, id)?)))
}

#[derive(Deserialize)]
struct UpdateTableStatusReq {
    status: Option<String>,
}

async fn update_table_status(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(table_id): Path<i64>,
    Json(body): Json<UpdateTableStatusReq>,
) -> Result<Json<RestaurantTableDto>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager", "Cashier"])?;
    let new_status = {
        let s = clean_opt_str(body.status.as_deref());
        if s.is_empty() {
            "Available".to_string()
        } else {
            s
        }
    };
    if !valid_table_status(&new_status) {
        return Err(ApiError::bad_request("Invalid table status"));
    }

    let conn = state.pool.get()?;
    let affected = if new_status == "Available" || new_status == "Cleaning" {
        conn.execute(
            "UPDATE restaurant_tables SET status = ?1, current_order_id = NULL WHERE id = ?2",
            params![new_status, table_id],
        )?
    } else {
        conn.execute(
            "UPDATE restaurant_tables SET status = ?1 WHERE id = ?2",
            params![new_status, table_id],
        )?
    };

    if affected == 0 {
        return Err(ApiError::not_found("Table not found"));
    }

    crate::firebase::schedule_sync(&state.pool);
    Ok(Json(fetch_table_by_id(&conn, table_id)?))
}

async fn delete_table(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(table_id): Path<i64>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let mut conn = state.pool.get()?;
    let tx = conn.transaction()?;
    let status_opt: Option<String> = tx
        .query_row(
            "SELECT status FROM restaurant_tables WHERE id = ?1",
            [table_id],
            |r| r.get(0),
        )
        .optional()?;
    let Some(tbl_status) = status_opt else {
        return Err(ApiError::not_found("Table not found"));
    };
    if tbl_status == "Occupied" {
        return Err(ApiError::bad_request(
            "Cannot delete an occupied table. Clear it first.",
        ));
    }
    tx.execute("UPDATE orders SET table_id = NULL WHERE table_id = ?1", [table_id])?;
    tx.execute("DELETE FROM restaurant_tables WHERE id = ?1", [table_id])?;
    tx.commit()?;
    Ok(Json(json!({ "success": true })))
}

// --- SETTINGS & THERMAL PRINTERS ---

fn load_settings_map(conn: &Connection) -> rusqlite::Result<HashMap<String, String>> {
    let mut map = HashMap::new();
    let mut stmt = conn.prepare("SELECT key, value FROM app_settings")?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    for row in rows {
        let (k, v) = row?;
        map.insert(k, v);
    }
    map.entry("kitchen_printer_ip".to_string())
        .or_insert_with(|| "192.168.123.100".to_string());
    map.entry("kitchen_printer_port".to_string())
        .or_insert_with(|| "9100".to_string());
    map.entry("kitchen_printer_enabled".to_string())
        .or_insert_with(|| "true".to_string());
    map.entry("firebase_sync_enabled".to_string())
        .or_insert_with(|| "false".to_string());
    map.entry("firebase_db_url".to_string())
        .or_insert_with(String::new);
    map.entry("firebase_auth_token".to_string())
        .or_insert_with(String::new);
    map.entry("firebase_branch_id".to_string())
        .or_insert_with(|| "main".to_string());
    Ok(map)
}

async fn get_settings(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<HashMap<String, String>>, ApiError> {
    authenticate(&headers, &state.pool, &state.secret)?;
    let conn = state.pool.get()?;
    Ok(Json(load_settings_map(&conn)?))
}

async fn save_settings(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Json<HashMap<String, String>>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let obj = body
        .as_object()
        .ok_or_else(|| ApiError::bad_request("Expected JSON object"))?;

    let conn = state.pool.get()?;
    for (k, v) in obj {
        if !matches!(
            k.as_str(),
            "kitchen_printer_ip"
                | "kitchen_printer_port"
                | "kitchen_printer_enabled"
                | "firebase_sync_enabled"
                | "firebase_db_url"
                | "firebase_auth_token"
                | "firebase_branch_id"
        ) {
            continue;
        }
        let mut val_str = match v {
            Value::String(s) => s.clone(),
            Value::Bool(b) => if *b { "true" } else { "false" }.to_string(),
            Value::Number(n) => n.to_string(),
            _ => continue,
        };
        if k == "kitchen_printer_port" {
            let p = val_str
                .trim()
                .parse::<i64>()
                .map_err(|_| ApiError::bad_request("Invalid kitchen_printer_port"))?;
            if !(1..=65535).contains(&p) {
                return Err(ApiError::bad_request("Port must be between 1 and 65535"));
            }
        } else if k == "firebase_db_url" {
            let trimmed = val_str.trim();
            if trimmed.is_empty() {
                val_str = String::new();
            } else {
                val_str = crate::firebase::normalize_firebase_base_url(trimmed).ok_or_else(|| {
                    ApiError::bad_request("Invalid Firebase Database URL (expected https://...)")
                })?;
            }
        } else if k == "firebase_branch_id" {
            val_str = crate::firebase::sanitize_branch_id(&val_str);
        }
        conn.execute(
            "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![k, val_str],
        )?;
    }

    Ok(Json(load_settings_map(&conn)?))
}

#[derive(Deserialize)]
struct FirebaseSyncReq {
    db_url: Option<String>,
    auth_token: Option<String>,
    branch_id: Option<String>,
}

async fn sync_firebase_now(
    State(state): State<SharedState>,
    headers: HeaderMap,
    body: Option<Json<FirebaseSyncReq>>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let payload = body.map(|b| b.0).unwrap_or(FirebaseSyncReq {
        db_url: None,
        auth_token: None,
        branch_id: None,
    });
    let pool = state.pool.clone();
    let res = tokio::task::spawn_blocking(move || {
        crate::firebase::push_snapshot(
            &pool,
            payload.db_url.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            payload.auth_token.as_deref(),
            payload.branch_id.as_deref().map(str::trim).filter(|s| !s.is_empty()),
        )
    })
    .await
    .map_err(|e| ApiError::internal(format!("Sync task failed: {e}")))?;

    match res {
        Ok(synced_at) => Ok((
            StatusCode::OK,
            Json(json!({
                "success": true,
                "message": "Firebase sync succeeded",
                "synced_at": synced_at
            })),
        )),
        Err(msg) => Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "message": msg,
                "synced_at": null
            })),
        )),
    }
}

async fn print_thermal(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager", "Cashier"])?;
    let order_number = body
        .get("order_number")
        .and_then(|v| v.as_str())
        .unwrap_or("N/A")
        .to_string();
    Ok(Json(json!({
        "success": true,
        "printer": "thermal",
        "order_number": order_number,
        "message": format!("Receipt processed for order {order_number}")
    })))
}

async fn print_kitchen(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Json<Value>, ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager", "Cashier"])?;
    let order_number = body
        .get("order_number")
        .and_then(|v| v.as_str())
        .unwrap_or("N/A")
        .to_string();

    let conn = state.pool.get()?;
    if setting_or_default(&conn, "kitchen_printer_enabled", "true")
        .trim()
        .eq_ignore_ascii_case("true")
    {
        let k_ip = setting_or_default(&conn, "kitchen_printer_ip", "192.168.123.100");
        let k_port = setting_or_default(&conn, "kitchen_printer_port", "9100")
            .parse::<u16>()
            .unwrap_or(9100);
        let items = body
            .get("items")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .map(|it| KitchenTicketItem {
                        name: it
                            .get("name")
                            .or_else(|| it.get("name_en"))
                            .or_else(|| it.get("dish_name_en"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("Item")
                            .to_string(),
                        quantity: it.get("quantity").and_then(|v| v.as_i64()).unwrap_or(1),
                        notes: it
                            .get("notes")
                            .and_then(|v| v.as_str())
                            .map(str::to_string),
                    })
                    .collect()
            })
            .unwrap_or_default();

        let ticket = KitchenTicketData {
            order_number: order_number.clone(),
            table_number: body.get("table_number").and_then(|v| v.as_i64()),
            order_type: body
                .get("order_type")
                .and_then(|v| v.as_str())
                .unwrap_or("Dine in")
                .to_string(),
            time: body.get("time").and_then(|v| v.as_str()).map(str::to_string),
            date: body.get("date").and_then(|v| v.as_str()).map(str::to_string),
            items,
            notes: body
                .get("notes")
                .or_else(|| body.get("address"))
                .and_then(|v| v.as_str())
                .map(str::to_string),
        };
        print_kitchen_async(ticket, k_ip, k_port);
    }

    Ok(Json(json!({
        "success": true,
        "printer": "kitchen",
        "order_number": order_number
    })))
}

#[derive(Deserialize)]
struct TestKitchenReq {
    ip: Option<String>,
    port: Option<Value>,
}

async fn test_kitchen_print_endpoint(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<TestKitchenReq>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    require_roles(&headers, &state.pool, &state.secret, &["Manager"])?;
    let conn = state.pool.get()?;
    let ip = {
        let s = clean_opt_str(body.ip.as_deref());
        if s.is_empty() {
            setting_or_default(&conn, "kitchen_printer_ip", "192.168.123.100")
        } else {
            s
        }
    };

    let default_port = setting_or_default(&conn, "kitchen_printer_port", "9100");
    let port_num: u16 = match body.port {
        Some(Value::Number(n)) => n
            .as_i64()
            .and_then(|p| u16::try_from(p).ok())
            .filter(|&p| p >= 1)
            .ok_or_else(|| ApiError::bad_request("port must be between 1 and 65535"))?,
        Some(Value::String(s)) if !s.trim().is_empty() => s
            .trim()
            .parse::<u16>()
            .ok()
            .filter(|&p| p >= 1)
            .ok_or_else(|| ApiError::bad_request("port must be between 1 and 65535"))?,
        _ => default_port.parse::<u16>().unwrap_or(9100),
    };

    let ip_clone = ip.clone();
    let res = tokio::task::spawn_blocking(move || test_kitchen_printer(&ip_clone, port_num))
        .await
        .map_err(|_| ApiError::internal("Printer worker failed"))?;

    match res {
        Ok(msg) => Ok((
            StatusCode::OK,
            Json(json!({
                "success": true,
                "message": msg,
                "ip": ip,
                "port": port_num
            })),
        )),
        Err(msg) => Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "message": msg,
                "ip": ip,
                "port": port_num
            })),
        )),
    }
}
