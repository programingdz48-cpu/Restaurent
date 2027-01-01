use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::http::HeaderMap;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, Mac};
use pbkdf2::pbkdf2_hmac;
use rand::RngCore;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::{
    db::DbPool,
    error::ApiError,
    models::UserDto,
};

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_COOKIE_NAME: &str = "restoflow_session";
const TOKEN_TTL_SECS: u64 = 86_400;
const PBKDF2_ITERATIONS: u32 = 100_000;
pub const LOGIN_RATE_LIMIT_MAX: usize = 10;
const LOGIN_RATE_LIMIT_WINDOW: Duration = Duration::from_secs(300);

#[derive(Debug, Serialize, Deserialize)]
struct TokenClaims {
    user_id: i64,
    role: String,
    exp: u64,
}

pub struct RateLimiter {
    failures: Mutex<HashMap<String, Vec<Instant>>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self {
            failures: Mutex::new(HashMap::new()),
        }
    }

    pub fn is_blocked(&self, key: &str) -> bool {
        let now = Instant::now();
        let mut map = self.failures.lock().expect("rate limiter mutex poisoned");
        if let Some(entries) = map.get_mut(key) {
            entries.retain(|&ts| now.duration_since(ts) < LOGIN_RATE_LIMIT_WINDOW);
            if entries.is_empty() {
                map.remove(key);
                return false;
            }
            return entries.len() >= LOGIN_RATE_LIMIT_MAX;
        }
        false
    }

    pub fn record_failure(&self, key: &str) {
        let now = Instant::now();
        let mut map = self.failures.lock().expect("rate limiter mutex poisoned");
        let entries = map.entry(key.to_string()).or_default();
        entries.retain(|&ts| now.duration_since(ts) < LOGIN_RATE_LIMIT_WINDOW);
        entries.push(now);
    }

    pub fn clear(&self, key: &str) {
        let mut map = self.failures.lock().expect("rate limiter mutex poisoned");
        map.remove(key);
    }
}

pub fn hash_password(raw: &str) -> String {
    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);
    let mut dk = [0u8; 32];
    pbkdf2_hmac::<Sha256>(raw.as_bytes(), &salt, PBKDF2_ITERATIONS, &mut dk);
    format!(
        "$pbkdf2-sha256${}${}${}",
        PBKDF2_ITERATIONS,
        hex::encode(salt),
        hex::encode(dk)
    )
}

pub fn is_password_hashed(stored: &str) -> bool {
    stored.starts_with("$pbkdf2-sha256$")
}

pub fn verify_password(raw: &str, stored: &str) -> bool {
    if raw.is_empty() {
        return false;
    }
    if let Some(rest) = stored.strip_prefix("$pbkdf2-sha256$") {
        let parts: Vec<&str> = rest.split('$').collect();
        if parts.len() != 3 {
            return false;
        }
        let Ok(iters) = parts[0].parse::<u32>() else {
            return false;
        };
        let (Ok(salt), Ok(expected)) = (hex::decode(parts[1]), hex::decode(parts[2])) else {
            return false;
        };
        if expected.len() != 32 {
            return false;
        }
        let mut actual = [0u8; 32];
        pbkdf2_hmac::<Sha256>(raw.as_bytes(), &salt, iters, &mut actual);
        return bool::from(actual.ct_eq(&expected));
    }
    // Plaintext fallback (will be upgraded on login)
    !stored.starts_with("scrypt:") && !stored.starts_with("pbkdf2:") && raw == stored
}

pub fn generate_token(user: &UserDto, secret: &[u8]) -> Result<String, ApiError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| ApiError::internal("System clock error"))?
        .as_secs();

    let claims = TokenClaims {
        user_id: user.id,
        role: user.role.clone(),
        exp: now + TOKEN_TTL_SECS,
    };
    let json = serde_json::to_vec(&claims).map_err(|_| ApiError::internal("Token serialize error"))?;
    let payload_b64 = URL_SAFE_NO_PAD.encode(json);

    let mut mac = HmacSha256::new_from_slice(secret).map_err(|_| ApiError::internal("HMAC error"))?;
    mac.update(payload_b64.as_bytes());
    let sig_b64 = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());

    Ok(format!("{payload_b64}.{sig_b64}"))
}

pub fn verify_token(token: &str, secret: &[u8]) -> Option<i64> {
    let (payload_b64, sig_b64) = token.split_once('.')?;
    let sig_bytes = URL_SAFE_NO_PAD.decode(sig_b64).ok()?;

    let mut mac = HmacSha256::new_from_slice(secret).ok()?;
    mac.update(payload_b64.as_bytes());
    mac.verify_slice(&sig_bytes).ok()?;

    let payload_bytes = URL_SAFE_NO_PAD.decode(payload_b64).ok()?;
    let claims: TokenClaims = serde_json::from_slice(&payload_bytes).ok()?;

    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    if claims.exp < now {
        return None;
    }
    Some(claims.user_id)
}

pub fn extract_token(headers: &HeaderMap) -> Option<String> {
    if let Some(cookie_hdr) = headers.get(axum::http::header::COOKIE) {
        if let Ok(raw) = cookie_hdr.to_str() {
            for part in raw.split(';') {
                let trimmed = part.trim();
                if let Some(val) = trimmed.strip_prefix(&format!("{SESSION_COOKIE_NAME}=")) {
                    if !val.is_empty() {
                        return Some(val.to_string());
                    }
                }
            }
        }
    }
    if let Some(auth_hdr) = headers.get(axum::http::header::AUTHORIZATION) {
        if let Ok(raw) = auth_hdr.to_str() {
            if let Some(bearer) = raw.strip_prefix("Bearer ") {
                let t = bearer.trim();
                if !t.is_empty() {
                    return Some(t.to_string());
                }
            }
        }
    }
    None
}

pub fn authenticate(headers: &HeaderMap, pool: &DbPool, secret: &[u8]) -> Result<UserDto, ApiError> {
    let token = extract_token(headers).ok_or_else(|| ApiError::unauthorized("Authentication required"))?;
    let user_id = verify_token(&token, secret).ok_or_else(|| ApiError::unauthorized("Invalid or expired token"))?;

    let conn = pool.get()?;
    let user = conn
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
        .optional()?;

    user.ok_or_else(|| ApiError::unauthorized("Invalid or expired token"))
}

pub fn require_roles(
    headers: &HeaderMap,
    pool: &DbPool,
    secret: &[u8],
    allowed: &[&str],
) -> Result<UserDto, ApiError> {
    let user = authenticate(headers, pool, secret)?;
    if !allowed.iter().any(|&r| r == user.role) {
        return Err(ApiError::forbidden("Insufficient permissions"));
    }
    Ok(user)
}
