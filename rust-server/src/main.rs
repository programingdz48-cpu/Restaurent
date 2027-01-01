#![cfg_attr(all(not(debug_assertions), not(test)), windows_subsystem = "windows")]

mod auth;
mod db;
mod error;
mod firebase;
mod models;
mod printer;
mod routes;
#[cfg(test)]
mod tests;

use std::{
    fs,
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::Command,
    sync::Arc,
    time::Duration,
};

use axum::{
    extract::Request,
    http::{header, Method, StatusCode},
    response::{IntoResponse, Response},
    Router,
};
use rand::RngCore;
use rust_embed::RustEmbed;
use tower_http::{
    compression::CompressionLayer,
    cors::{AllowOrigin, CorsLayer},
    limit::RequestBodyLimitLayer,
};

use auth::RateLimiter;
use routes::{api_router, AppState, SharedState};

#[derive(RustEmbed)]
#[folder = "../frontend/dist"]
struct FrontendAssets;

fn resolve_data_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("RESTOFLOW_DATA_DIR") {
        let p = PathBuf::from(custom);
        if !p.as_os_str().is_empty() {
            return p;
        }
    }
    if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local_app).join("RestoFlow");
    }
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("data")))
        .unwrap_or_else(|| PathBuf::from("./data"))
}

fn load_or_create_secret(data_dir: &Path) -> Vec<u8> {
    if let Ok(env_key) = std::env::var("RESTOFLOW_SECRET_KEY") {
        if !env_key.trim().is_empty() {
            return env_key.into_bytes();
        }
    }
    let key_file = data_dir.join(".secret_key");
    if let Ok(existing) = fs::read_to_string(&key_file) {
        let trimmed = existing.trim();
        if !trimmed.is_empty() {
            return trimmed.as_bytes().to_vec();
        }
    }
    let mut raw = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut raw);
    let hex_key = hex::encode(raw);
    let _ = fs::write(&key_file, &hex_key);
    hex_key.into_bytes()
}

fn is_allowed_origin(origin: &header::HeaderValue) -> bool {
    let Ok(s) = origin.to_str() else {
        return false;
    };
    let rest = if let Some(r) = s.strip_prefix("http://") {
        r
    } else if let Some(r) = s.strip_prefix("https://") {
        r
    } else {
        return false;
    };
    let host = rest.split(':').next().unwrap_or("");
    host == "localhost"
        || host == "127.0.0.1"
        || host.starts_with("192.168.")
        || host.starts_with("10.")
}

pub fn build_app(state: SharedState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin, _| is_allowed_origin(origin)))
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);

    Router::new()
        .nest("/api", api_router())
        .fallback(serve_frontend)
        .layer(RequestBodyLimitLayer::new(5 * 1024 * 1024))
        .layer(CompressionLayer::new())
        .layer(cors)
        .with_state(state)
}

async fn serve_frontend(req: Request) -> Response {
    let raw_path = req.uri().path().trim_start_matches('/');
    let target = if raw_path.is_empty() {
        "index.html"
    } else {
        raw_path
    };

    if let Some(asset) = FrontendAssets::get(target) {
        let mime = mime_guess::from_path(target).first_or_octet_stream();
        let cache = if target.starts_with("assets/") {
            "public, max-age=31536000, immutable"
        } else {
            "no-cache"
        };
        return (
            [
                (header::CONTENT_TYPE, mime.as_ref().to_string()),
                (header::CACHE_CONTROL, cache.to_string()),
            ],
            asset.data.into_owned(),
        )
            .into_response();
    }

    if let Some(index) = FrontendAssets::get("index.html") {
        return (
            [
                (header::CONTENT_TYPE, "text/html; charset=utf-8".to_string()),
                (header::CACHE_CONTROL, "no-cache".to_string()),
            ],
            index.data.into_owned(),
        )
            .into_response();
    }

    (StatusCode::NOT_FOUND, "Frontend bundle not found").into_response()
}

fn open_app_browser(url: &str) {
    #[cfg(target_os = "windows")]
    {
        let candidates = [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        ];
        for exe in candidates {
            if Path::new(exe).exists() {
                if Command::new(exe).arg(format!("--app={url}")).spawn().is_ok() {
                    return;
                }
            }
        }
        let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("xdg-open").arg(url).spawn();
    }
}

fn is_port_already_running(port: u16) -> bool {
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("RESTOFLOW_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(5000);

    let no_browser = std::env::args().any(|a| a == "--no-browser")
        || std::env::var("RESTOFLOW_NO_BROWSER").as_deref() == Ok("1");

    let local_url = format!("http://127.0.0.1:{port}");

    // Single-instance behavior: if already running, just open the UI and exit cleanly
    if is_port_already_running(port) {
        if !no_browser {
            open_app_browser(&local_url);
        }
        return;
    }

    let data_dir = resolve_data_dir();
    let upload_dir = data_dir.join("uploads");
    if let Err(err) = fs::create_dir_all(&upload_dir) {
        eprintln!("Failed to create data directory {}: {err}", data_dir.display());
        return;
    }

    let db_path = data_dir.join("restoflow.db");
    let pool = match db::init_pool(&db_path) {
        Ok(p) => p,
        Err(err) => {
            let _ = fs::write(
                data_dir.join("startup_error.log"),
                format!("Failed to initialize SQLite DB: {err}\n"),
            );
            eprintln!("Failed to initialize SQLite DB: {err}");
            return;
        }
    };

    let secret = load_or_create_secret(&data_dir);
    let state = Arc::new(AppState {
        pool,
        secret,
        upload_dir,
        rate_limiter: RateLimiter::new(),
    });

    let app = build_app(state);
    let bind_addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = match tokio::net::TcpListener::bind(bind_addr).await {
        Ok(l) => l,
        Err(err) => {
            let _ = fs::write(
                data_dir.join("startup_error.log"),
                format!("Failed to bind {bind_addr}: {err}\n"),
            );
            eprintln!("Failed to bind {bind_addr}: {err}");
            return;
        }
    };

    println!("RestoFlow Rust Server running on {local_url}");
    println!("Data directory: {}", data_dir.display());

    if !no_browser {
        let launch_url = local_url.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(350)).await;
            open_app_browser(&launch_url);
        });
    }

    if let Err(err) = axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    {
        let _ = fs::write(
            data_dir.join("startup_error.log"),
            format!("Server error: {err}\n"),
        );
    }
}
