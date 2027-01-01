use std::path::Path;

use r2d2::{CustomizeConnection, Pool};
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::{params, Connection, OptionalExtension};

use crate::auth::hash_password;

pub type DbPool = Pool<SqliteConnectionManager>;

#[derive(Debug)]
struct SqlitePragmaCustomizer;

impl CustomizeConnection<Connection, rusqlite::Error> for SqlitePragmaCustomizer {
    fn on_acquire(&self, conn: &mut Connection) -> Result<(), rusqlite::Error> {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;
             PRAGMA foreign_keys = ON;",
        )
    }
}

pub fn init_pool(db_path: &Path) -> Result<DbPool, Box<dyn std::error::Error>> {
    let manager = SqliteConnectionManager::file(db_path);
    let pool = Pool::builder()
        .max_size(16)
        .connection_customizer(Box::new(SqlitePragmaCustomizer))
        .build(manager)?;

    let conn = pool.get()?;
    init_schema(&conn)?;
    seed_if_empty(&conn)?;
    Ok(pool)
}

fn ensure_column(conn: &Connection, table: &str, col_def: &str) -> rusqlite::Result<()> {
    let col_name = col_def.split_whitespace().next().unwrap_or_default();
    let pragma_sql = format!("PRAGMA table_info({})", table);
    let mut stmt = conn.prepare(&pragma_sql)?;
    let existing: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    if !existing.iter().any(|c| c == col_name) {
        let alter_sql = format!("ALTER TABLE {} ADD COLUMN {}", table, col_def);
        conn.execute(&alter_sql, [])?;
    }
    Ok(())
}

fn init_schema(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username VARCHAR(50) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL,
            name VARCHAR(100) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_en VARCHAR(50) NOT NULL,
            name_ar VARCHAR(50) NOT NULL,
            name_fr VARCHAR(50) NOT NULL,
            station VARCHAR(20) DEFAULT 'kitchen'
        );

        CREATE TABLE IF NOT EXISTS dishes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_en VARCHAR(100) NOT NULL,
            name_ar VARCHAR(100) NOT NULL,
            name_fr VARCHAR(100) NOT NULL,
            price REAL NOT NULL,
            image_url TEXT,
            is_available BOOLEAN DEFAULT 1,
            category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
            station VARCHAR(20)
        );

        CREATE TABLE IF NOT EXISTS ingredients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_en VARCHAR(100) NOT NULL,
            name_ar VARCHAR(100) NOT NULL,
            name_fr VARCHAR(100) NOT NULL,
            stock REAL NOT NULL DEFAULT 0.0,
            unit VARCHAR(20) NOT NULL,
            min_threshold REAL NOT NULL DEFAULT 10.0,
            purchase_price REAL NOT NULL DEFAULT 0.0
        );

        CREATE TABLE IF NOT EXISTS recipes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
            ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
            quantity REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS restaurant_tables (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            table_number INTEGER NOT NULL UNIQUE,
            capacity INTEGER DEFAULT 4,
            status VARCHAR(20) DEFAULT 'Available',
            current_order_id INTEGER
        );

        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            table_id INTEGER,
            table_number INTEGER,
            order_number VARCHAR(20) NOT NULL UNIQUE,
            status VARCHAR(20) DEFAULT 'Pending',
            order_type VARCHAR(20) DEFAULT 'Dine in',
            phone VARCHAR(30),
            address VARCHAR(255),
            customer_name VARCHAR(100),
            total_amount REAL NOT NULL DEFAULT 0.0,
            tax REAL NOT NULL DEFAULT 0.0,
            discount REAL NOT NULL DEFAULT 0.0,
            payment_method VARCHAR(20),
            created_at DATETIME DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
        );

        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            dish_id INTEGER NOT NULL REFERENCES dishes(id),
            quantity INTEGER NOT NULL DEFAULT 1,
            price REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS inventory_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
            quantity_changed REAL NOT NULL,
            action VARCHAR(50) NOT NULL,
            created_at DATETIME DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            key VARCHAR(100) NOT NULL UNIQUE,
            value TEXT NOT NULL
        );",
    )?;

    // Idempotent column migrations for databases created with older schema
    ensure_column(conn, "categories", "station VARCHAR(20) DEFAULT 'kitchen'")?;
    ensure_column(conn, "dishes", "station VARCHAR(20)")?;
    ensure_column(
        conn,
        "ingredients",
        "purchase_price REAL NOT NULL DEFAULT 0.0",
    )?;
    ensure_column(conn, "orders", "table_number INTEGER")?;
    ensure_column(conn, "orders", "phone VARCHAR(30)")?;
    ensure_column(conn, "orders", "address VARCHAR(255)")?;
    ensure_column(conn, "orders", "customer_name VARCHAR(100)")?;
    migrate_legacy_orders_fk(conn)?;

    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS ix_dishes_category_id ON dishes (category_id);
        CREATE INDEX IF NOT EXISTS ix_recipes_dish_id ON recipes (dish_id);
        CREATE INDEX IF NOT EXISTS ix_recipes_ingredient_id ON recipes (ingredient_id);
        CREATE INDEX IF NOT EXISTS ix_orders_status ON orders (status);
        CREATE INDEX IF NOT EXISTS ix_orders_created_at ON orders (created_at);
        CREATE INDEX IF NOT EXISTS ix_orders_status_created_at ON orders (status, created_at);
        CREATE INDEX IF NOT EXISTS ix_order_items_order_id ON order_items (order_id);
        CREATE INDEX IF NOT EXISTS ix_order_items_dish_id ON order_items (dish_id);
        CREATE INDEX IF NOT EXISTS ix_inventory_logs_ingredient_id ON inventory_logs (ingredient_id);
        CREATE INDEX IF NOT EXISTS ix_inventory_logs_created_at ON inventory_logs (created_at);",
    )
}

fn migrate_legacy_orders_fk(conn: &Connection) -> rusqlite::Result<()> {
    let ddl: Option<String> = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'",
            [],
            |r| r.get(0),
        )
        .optional()?;
    let Some(ddl_str) = ddl else {
        return Ok(());
    };
    if !ddl_str.contains("REFERENCES tables") && !ddl_str.contains("REFERENCES \"tables\"") {
        return Ok(());
    }

    conn.execute_batch(
        "PRAGMA foreign_keys = OFF;
         BEGIN IMMEDIATE;
         CREATE TABLE orders_new (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             table_id INTEGER REFERENCES restaurant_tables(id),
             table_number INTEGER,
             order_number VARCHAR(20) NOT NULL UNIQUE,
             status VARCHAR(20) DEFAULT 'Pending',
             order_type VARCHAR(20) DEFAULT 'Dine in',
             phone VARCHAR(30),
             address VARCHAR(255),
             customer_name VARCHAR(100),
             total_amount REAL NOT NULL DEFAULT 0.0,
             tax REAL NOT NULL DEFAULT 0.0,
             discount REAL NOT NULL DEFAULT 0.0,
             payment_method VARCHAR(20),
             created_at DATETIME DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
         );
         INSERT INTO orders_new (
             id, table_id, table_number, order_number, status, order_type,
             phone, address, customer_name, total_amount, tax, discount, payment_method, created_at
         )
         SELECT
             id,
             CASE WHEN table_id IN (SELECT id FROM restaurant_tables) THEN table_id ELSE NULL END,
             table_number, order_number, status, order_type,
             phone, address, customer_name, total_amount, tax, discount, payment_method, created_at
         FROM orders;
         DROP TABLE orders;
         ALTER TABLE orders_new RENAME TO orders;
         COMMIT;
         PRAGMA foreign_keys = ON;",
    )
}

fn ensure_defaults(conn: &Connection) -> rusqlite::Result<()> {
    let table_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM restaurant_tables", [], |r| r.get(0))?;
    if table_count == 0 {
        for num in 1..=8 {
            conn.execute(
                "INSERT INTO restaurant_tables (table_number, capacity, status) VALUES (?1, 4, 'Available')",
                params![num],
            )?;
        }
    }

    let default_settings = [
        ("kitchen_printer_ip", "192.168.123.100"),
        ("kitchen_printer_port", "9100"),
        ("kitchen_printer_enabled", "true"),
        ("firebase_sync_enabled", "false"),
        ("firebase_db_url", ""),
        ("firebase_auth_token", ""),
        ("firebase_branch_id", "main"),
    ];
    for (k, v) in default_settings {
        conn.execute(
            "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?1, ?2)",
            params![k, v],
        )?;
    }
    Ok(())
}

fn seed_if_empty(conn: &Connection) -> rusqlite::Result<()> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
    if user_count > 0 {
        return ensure_defaults(conn);
    }

    let mgr_pw = hash_password("123");
    let cas_pw = hash_password("123");
    let chf_pw = hash_password("123");

    conn.execute(
        "INSERT INTO users (username, password, role, name) VALUES (?1, ?2, 'Manager', 'Sakib Mahamud')",
        params!["manager", mgr_pw],
    )?;
    conn.execute(
        "INSERT INTO users (username, password, role, name) VALUES (?1, ?2, 'Cashier', 'John Cashier')",
        params!["cashier", cas_pw],
    )?;
    conn.execute(
        "INSERT INTO users (username, password, role, name) VALUES (?1, ?2, 'Chef', 'Chef Pierre')",
        params!["chef", chf_pw],
    )?;

    let cats = [
        ("Steak", "ستيك", "Steak", "kitchen"),
        ("Salad", "سلطة", "Salade", "kitchen"),
        ("Pizza", "بيتزا", "Pizza", "kitchen"),
        ("Noodle", "نودلز", "Nouilles", "kitchen"),
        ("Fruits", "فواكه", "Fruits", "bar"),
        ("Drinks", "مشروبات", "Boissons", "bar"),
        ("Pasta", "باستا", "Pâtes", "kitchen"),
    ];
    let mut cat_ids = Vec::new();
    for (en, ar, fr, station) in cats {
        conn.execute(
            "INSERT INTO categories (name_en, name_ar, name_fr, station) VALUES (?1, ?2, ?3, ?4)",
            params![en, ar, fr, station],
        )?;
        cat_ids.push(conn.last_insert_rowid());
    }

    let dishes = [
        ("Beef Steak", "ستيك لحم بقر", "Steak de Bœuf", 62.00, "/images/beef_steak.webp", cat_ids[0]),
        ("Fresh Garden Salad", "سلطة الحديقة الطازجة", "Salade Verte du Jardin", 24.99, "/images/garden_salad.webp", cat_ids[1]),
        ("Jalapeno Pizza 12\"", "بيتزا هالبينو ١٢ بوصة", "Pizza Jalapeno 12\"", 28.00, "/images/jalapeno_pizza.webp", cat_ids[2]),
        ("Chicken Chow Mein", "تشاو مين دجاج", "Chow Mein au Poulet", 22.00, "/images/chicken_chow_mein.webp", cat_ids[3]),
        ("Mix Fruits", "فواكه مشكلة", "Salade de Fruits Mixte", 19.00, "/images/mix_fruits.webp", cat_ids[4]),
    ];
    let mut dish_ids = Vec::new();
    for (en, ar, fr, price, img, cat_id) in dishes {
        conn.execute(
            "INSERT INTO dishes (name_en, name_ar, name_fr, price, image_url, is_available, category_id, station) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, NULL)",
            params![en, ar, fr, price, img, cat_id],
        )?;
        dish_ids.push(conn.last_insert_rowid());
    }

    // Seed 3 demo orders matching zero-tax pricing
    conn.execute(
        "INSERT INTO orders (order_number, status, order_type, total_amount, tax, discount, payment_method) VALUES ('F0951', 'Preparing', 'Dine in', 81.99, 0.0, 5.00, NULL)",
        [],
    )?;
    let o1 = conn.last_insert_rowid();
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 1, 62.00)", params![o1, dish_ids[0]])?;
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 1, 24.99)", params![o1, dish_ids[1]])?;

    conn.execute(
        "INSERT INTO orders (order_number, status, order_type, total_amount, tax, discount, payment_method) VALUES ('F0952', 'Pending', 'Take away', 50.00, 0.0, 0.00, NULL)",
        [],
    )?;
    let o2 = conn.last_insert_rowid();
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 1, 28.00)", params![o2, dish_ids[2]])?;
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 1, 22.00)", params![o2, dish_ids[3]])?;

    conn.execute(
        "INSERT INTO orders (order_number, status, order_type, total_amount, tax, discount, payment_method) VALUES ('F0953', 'Served', 'Dine in', 111.98, 0.0, 0.00, 'Cash')",
        [],
    )?;
    let o3 = conn.last_insert_rowid();
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 1, 62.00)", params![o3, dish_ids[0]])?;
    conn.execute("INSERT INTO order_items (order_id, dish_id, quantity, price) VALUES (?1, ?2, 2, 24.99)", params![o3, dish_ids[1]])?;

    ensure_defaults(conn)
}

pub fn format_utc_iso(raw: Option<String>) -> Option<String> {
    let s = raw?;
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.ends_with('Z') || trimmed.contains('+') {
        return Some(trimmed.to_string());
    }
    Some(format!("{}Z", trimmed.replace(' ', "T")))
}
