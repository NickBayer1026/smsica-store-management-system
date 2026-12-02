-- ============================================================
-- Store Management System with Inventory Control and Audit Trail
-- Base database script
-- Target: PostgreSQL 16+ (tested target per proposal), pgcrypto
-- Run first: psql -U postgres -d store_management_db -f store_management_db.sql
-- ============================================================

BEGIN;

-- Schema
CREATE SCHEMA IF NOT EXISTS store;

-- Required for bcrypt hashing (crypt/gen_salt)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------
-- Base tables (prototype foundation)
-- Advanced columns/tables are added by store_advanced_objects.sql
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS store.users (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(100) NOT NULL UNIQUE,
    password    TEXT NOT NULL,
    role        VARCHAR(20) NOT NULL DEFAULT 'user'
                CHECK (role IN ('admin', 'user')),
    is_deleted  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store.products (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(200) NOT NULL,
    price       NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_deleted  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store.customers (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    email       VARCHAR(180) NOT NULL UNIQUE,
    phone       VARCHAR(30),
    address     TEXT,
    is_deleted  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store.orders (
    id           SERIAL PRIMARY KEY,
    user_id      INT NOT NULL REFERENCES store.users(id),
    product_id   INT NOT NULL REFERENCES store.products(id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    total_price  NUMERIC(12,2) NOT NULL CHECK (total_price >= 0),
    status       VARCHAR(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
    is_deleted   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful base indexes
CREATE INDEX IF NOT EXISTS idx_users_email        ON store.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role         ON store.users(role) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_products_name      ON store.products(name) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_customers_email    ON store.customers(email);
CREATE INDEX IF NOT EXISTS idx_orders_user_id     ON store.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_product_id  ON store.orders(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_status      ON store.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at  ON store.orders(created_at);

COMMIT;

-- ============================================================
-- Seed data (idempotent-ish: inserts only when table is empty)
-- Passwords are bcrypt hashes via pgcrypto. Default demo password:
--   admin@gmail.com / admin123
--   user accounts  / user123
-- ============================================================

BEGIN;

-- Users
INSERT INTO store.users (name, email, password, role)
SELECT 'Admin User', 'admin@gmail.com', crypt('admin123', gen_salt('bf')), 'admin'
WHERE NOT EXISTS (SELECT 1 FROM store.users);

INSERT INTO store.users (name, email, password, role)
SELECT seed.name, seed.email, crypt(seed.plain_password, gen_salt('bf')), seed.role
FROM (VALUES
    ('Juan Dela Cruz', 'juan@email.com',   'user123', 'user'),
    ('Ana Lopez',      'ana@email.com',    'user123', 'user'),
    ('Joma Cauresma',  'joma@email.com',   'user123', 'user'),
    ('Mark Santos',    'mark@email.com',   'user123', 'user')
) AS seed(name, email, plain_password, role)
WHERE EXISTS (SELECT 1 FROM store.users WHERE email = 'admin@gmail.com')
  AND NOT EXISTS (SELECT 1 FROM store.users WHERE email = seed.email);

-- Products
INSERT INTO store.products (name, price, stock)
SELECT seed.name, seed.price, seed.stock
FROM (VALUES
    ('Laptop',              50000.00::NUMERIC(12,2), 10),
    ('Mouse',                 500.00::NUMERIC(12,2), 50),
    ('Laptop Pro 15"',      45999.00::NUMERIC(12,2), 10),
    ('Wireless Mouse',        899.00::NUMERIC(12,2), 46),
    ('Mechanical Keyboard',  2499.00::NUMERIC(12,2), 25),
    ('USB-C Hub',           1299.00::NUMERIC(12,2), 28),
    ('External SSD 1TB',    5500.00::NUMERIC(12,2), 18),
    ('Webcam HD',           1899.00::NUMERIC(12,2), 20),
    ('Headset',             1599.00::NUMERIC(12,2), 30),
    ('Monitor 24"',         8999.00::NUMERIC(12,2), 12),
    ('Keyboard',              799.00::NUMERIC(12,2), 35),
    ('Flash Drive 64GB',      499.00::NUMERIC(12,2), 40),
    ('IPad charger',          850.00::NUMERIC(12,2), 15)
) AS seed(name, price, stock)
WHERE NOT EXISTS (SELECT 1 FROM store.products);

-- Customers (standalone directory)
INSERT INTO store.customers (name, email, phone, address)
SELECT seed.name, seed.email, seed.phone, seed.address
FROM (VALUES
    ('Walk-in Customer', 'walkin@store.local', '0000000000', 'Store Front'),
    ('Maria Reyes',      'maria.reyes@email.com', '09171234567', 'Davao City'),
    ('Carlo Dizon',      'carlo.dizon@email.com', '09179876543', 'Tagum City')
) AS seed(name, email, phone, address)
WHERE NOT EXISTS (SELECT 1 FROM store.customers);

-- Seed orders (only if no orders exist). Uses known seeded users/products.
-- These give the reports/dashboard/audit demos something to show.
INSERT INTO store.orders (user_id, product_id, quantity, total_price, status, created_at)
SELECT u.id, p.id, o.qty, o.total, o.status, o.created_at
FROM (VALUES
    ('joma@email.com', 'Laptop',          1, 50000.00::NUMERIC(12,2), 'pending',   TIMESTAMPTZ '2026-11-22 10:00:00+08'),
    ('joma@email.com', 'Wireless Mouse',  1,   899.00::NUMERIC(12,2), 'pending',   TIMESTAMPTZ '2026-11-22 10:05:00+08'),
    ('joma@email.com', 'IPad charger',    1,   850.00::NUMERIC(12,2), 'pending',   TIMESTAMPTZ '2026-11-22 10:10:00+08'),
    ('juan@email.com', 'Mouse',           4,  2000.00::NUMERIC(12,2), 'confirmed', TIMESTAMPTZ '2026-11-22 14:02:00+08')
) AS o(user_email, product_name, qty, total, status, created_at)
JOIN store.users u    ON u.email = o.user_email
JOIN store.products p ON p.name = o.product_name
WHERE NOT EXISTS (SELECT 1 FROM store.orders);

COMMIT;

-- Verification hints (run manually):
-- SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema='store' ORDER BY table_name;
-- SELECT id, name, email, role FROM store.users ORDER BY id;
-- SELECT id, name, price, stock FROM store.products ORDER BY id;
-- SELECT id, user_id, product_id, quantity, total_price, status FROM store.orders ORDER BY id;
