-- ============================================================
-- Store Management System with Inventory Control and Audit Trail
-- Advanced database objects script
-- Run after: store_management_db.sql
-- Target: PostgreSQL 16+ (schema "store"), pgcrypto
--   psql -U postgres -d store_management_db -f store_advanced_objects.sql
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1) New columns on base tables
-- ------------------------------------------------------------

ALTER TABLE store.users
    ADD COLUMN IF NOT EXISTS profile    JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

ALTER TABLE store.products
    ADD COLUMN IF NOT EXISTS reorder_level INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at    TIMESTAMPTZ;

ALTER TABLE store.customers
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

ALTER TABLE store.orders
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'cash',
    ADD COLUMN IF NOT EXISTS order_meta     JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at     TIMESTAMPTZ;

-- Constraints added idempotently
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_products_reorder_level_nonneg' AND conrelid = 'store.products'::regclass
    ) THEN
        ALTER TABLE store.products
            ADD CONSTRAINT chk_products_reorder_level_nonneg CHECK (reorder_level >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_orders_payment_method' AND conrelid = 'store.orders'::regclass
    ) THEN
        ALTER TABLE store.orders
            ADD CONSTRAINT chk_orders_payment_method CHECK (payment_method IN ('cash', 'gcash', 'paymaya'));
    END IF;
END $$;

-- Backfill updated_at for existing rows
UPDATE store.users     SET updated_at = COALESCE(updated_at, created_at);
UPDATE store.products  SET updated_at = COALESCE(updated_at, created_at);
UPDATE store.customers SET updated_at = COALESCE(updated_at, created_at);
UPDATE store.orders    SET updated_at = COALESCE(updated_at, created_at);

ALTER TABLE store.users     ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE store.products  ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE store.customers ALTER COLUMN updated_at SET DEFAULT NOW();
ALTER TABLE store.orders    ALTER COLUMN updated_at SET DEFAULT NOW();

ALTER TABLE store.users     ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE store.products  ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE store.customers ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE store.orders    ALTER COLUMN updated_at SET NOT NULL;

-- ------------------------------------------------------------
-- 2) New tables: audit_logs, stock_movements
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS store.audit_logs (
    id             BIGSERIAL PRIMARY KEY,
    table_name     VARCHAR(50) NOT NULL,
    record_id      INT NOT NULL,
    action         VARCHAR(10) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_data       JSONB,
    new_data       JSONB,
    changed_fields TEXT[],
    performed_by   INT REFERENCES store.users(id) ON DELETE SET NULL,
    db_user        NAME NOT NULL DEFAULT current_user,
    performed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store.stock_movements (
    id           BIGSERIAL PRIMARY KEY,
    product_id   INT NOT NULL REFERENCES store.products(id),
    order_id     INT REFERENCES store.orders(id),
    change_qty   INT NOT NULL CHECK (change_qty <> 0),
    stock_before INT NOT NULL CHECK (stock_before >= 0),
    stock_after  INT NOT NULL CHECK (stock_after >= 0),
    reason       VARCHAR(20) NOT NULL CHECK (reason IN ('order', 'restock', 'cancel', 'order_deleted', 'adjustment')),
    performed_by INT REFERENCES store.users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 3) Indexes (JSONB GIN + reporting/support indexes)
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_users_profile_gin       ON store.users USING GIN (profile);
CREATE INDEX IF NOT EXISTS idx_products_metadata_gin   ON store.products USING GIN (metadata);
CREATE INDEX IF NOT EXISTS idx_orders_order_meta_gin   ON store.orders USING GIN (order_meta);

CREATE INDEX IF NOT EXISTS idx_audit_logs_table_record ON store.audit_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_by ON store.audit_logs(performed_by);
CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_at ON store.audit_logs(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action       ON store.audit_logs(action);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON store.stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_order   ON store.stock_movements(order_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON store.stock_movements(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_low_stock      ON store.products(stock, reorder_level) WHERE is_deleted = FALSE;

COMMIT;

-- ============================================================
-- Functions, procedures, triggers, views
-- Use a fresh transaction; objects are CREATE OR REPLACE where possible.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 4) Helper: current app user from transaction-local setting
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION store.fn_current_app_user()
RETURNS INT
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::INT;
$$;

-- ------------------------------------------------------------
-- 5) User-defined functions (5)
-- ------------------------------------------------------------

-- 5.1 fn_calculate_order_total
CREATE OR REPLACE FUNCTION store.fn_calculate_order_total(
    p_product_id INT,
    p_quantity   INT
)
RETURNS NUMERIC(12,2)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_price NUMERIC(12,2);
BEGIN
    IF p_quantity IS NULL OR p_quantity < 1 THEN
        RAISE EXCEPTION 'Quantity must be at least 1.'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT p.price INTO v_price
    FROM store.products p
    WHERE p.id = p_product_id
      AND p.is_deleted = FALSE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN ROUND(v_price * p_quantity, 2);
END;
$$;

-- 5.2 fn_check_stock
CREATE OR REPLACE FUNCTION store.fn_check_stock(
    p_product_id INT,
    p_quantity   INT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_stock INT;
BEGIN
    IF p_quantity IS NULL OR p_quantity < 1 THEN
        RETURN FALSE;
    END IF;

    SELECT p.stock INTO v_stock
    FROM store.products p
    WHERE p.id = p_product_id
      AND p.is_deleted = FALSE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    RETURN v_stock >= p_quantity;
END;
$$;

-- 5.3 fn_authenticate_user
CREATE OR REPLACE FUNCTION store.fn_authenticate_user(
    p_email    VARCHAR,
    p_password TEXT
)
RETURNS TABLE (
    id      INT,
    name    VARCHAR,
    email   VARCHAR,
    role    VARCHAR,
    profile JSONB
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT u.id, u.name, u.email, u.role, u.profile
    FROM store.users u
    WHERE lower(u.email) = lower(p_email)
      AND u.is_deleted = FALSE
      AND u.password = crypt(p_password, u.password);
END;
$$;

-- 5.4 fn_is_valid_status_transition
CREATE OR REPLACE FUNCTION store.fn_is_valid_status_transition(
    p_old VARCHAR,
    p_new VARCHAR
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    IF p_old = p_new THEN
        RETURN TRUE;
    END IF;

    RETURN CASE
        WHEN p_old = 'pending'   AND p_new IN ('confirmed', 'cancelled') THEN TRUE
        WHEN p_old = 'confirmed' AND p_new IN ('shipped', 'cancelled')   THEN TRUE
        WHEN p_old = 'shipped'   AND p_new = 'delivered'                 THEN TRUE
        ELSE FALSE
    END;
END;
$$;

-- 5.5 fn_sales_report
CREATE OR REPLACE FUNCTION store.fn_sales_report(
    p_from DATE,
    p_to   DATE
)
RETURNS TABLE (
    sales_date   DATE,
    orders_count BIGINT,
    units_sold   BIGINT,
    revenue      NUMERIC(12,2)
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
        RAISE EXCEPTION 'Invalid date range: "from" must be on or before "to".'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT
        o.created_at::date AS sales_date,
        COUNT(*)::BIGINT AS orders_count,
        COALESCE(SUM(o.quantity), 0)::BIGINT AS units_sold,
        COALESCE(SUM(o.total_price), 0)::NUMERIC(12,2) AS revenue
    FROM store.orders o
    WHERE o.is_deleted = FALSE
      AND o.status <> 'cancelled'
      AND o.created_at::date BETWEEN p_from AND p_to
    GROUP BY o.created_at::date
    ORDER BY sales_date;
END;
$$;

-- ------------------------------------------------------------
-- 6) Stored procedures (5)
-- ------------------------------------------------------------

-- 6.1 sp_place_order
CREATE OR REPLACE PROCEDURE store.sp_place_order(
    IN    p_user_id         INT,
    IN    p_product_id      INT,
    IN    p_quantity        INT,
    IN    p_payment_method  VARCHAR,
    INOUT p_order_id        INT DEFAULT NULL,
    INOUT p_stock_remaining INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_product      store.products%ROWTYPE;
    v_user_exists  BOOLEAN;
    v_total        NUMERIC(12,2);
    v_payment      VARCHAR(20);
BEGIN
    v_payment := lower(COALESCE(p_payment_method, 'cash'));

    IF v_payment NOT IN ('cash', 'gcash', 'paymaya') THEN
        RAISE EXCEPTION 'Invalid payment method. Use cash, gcash, or paymaya.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_quantity IS NULL OR p_quantity < 1 THEN
        RAISE EXCEPTION 'Quantity must be at least 1.'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT EXISTS(
        SELECT 1 FROM store.users u WHERE u.id = p_user_id AND u.is_deleted = FALSE
    ) INTO v_user_exists;
    IF NOT v_user_exists THEN
        RAISE EXCEPTION 'User not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_product
    FROM store.products
    WHERE id = p_product_id
      AND is_deleted = FALSE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_product.stock < p_quantity THEN
        RAISE EXCEPTION 'Insufficient stock. Only % unit(s) available for "%".',
            v_product.stock, v_product.name
            USING ERRCODE = 'P0001';
    END IF;

    v_total := store.fn_calculate_order_total(p_product_id, p_quantity);

    -- Make stock-change reason visible to trg_log_stock_change
    PERFORM set_config('app.stock_reason', 'order', true);
    PERFORM set_config('app.stock_order_id', '', true);

    INSERT INTO store.orders (
        user_id, product_id, quantity, total_price, status, payment_method, order_meta
    ) VALUES (
        p_user_id,
        p_product_id,
        p_quantity,
        v_total,
        'pending',
        v_payment,
        jsonb_build_object(
            'product_name', v_product.name,
            'unit_price', v_product.price,
            'currency', 'PHP',
            'ordered_at', NOW(),
            'product_metadata', v_product.metadata
        )
    )
    RETURNING id INTO p_order_id;

    PERFORM set_config('app.stock_order_id', p_order_id::text, true);

    UPDATE store.products
    SET stock = stock - p_quantity
    WHERE id = p_product_id
    RETURNING stock INTO p_stock_remaining;

    PERFORM set_config('app.stock_reason', '', true);
    PERFORM set_config('app.stock_order_id', '', true);
END;
$$;

-- 6.2 sp_update_order_status
CREATE OR REPLACE PROCEDURE store.sp_update_order_status(
    IN    p_order_id       INT,
    IN    p_status         VARCHAR,
    INOUT p_stock_restored INT DEFAULT 0
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_order store.orders%ROWTYPE;
    v_new   VARCHAR(20);
BEGIN
    p_stock_restored := 0;
    v_new := lower(COALESCE(p_status, ''));

    SELECT * INTO v_order
    FROM store.orders
    WHERE id = p_order_id
      AND is_deleted = FALSE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM set_config('app.stock_reason', CASE WHEN v_new = 'cancelled' THEN 'cancel' ELSE '' END, true);
    PERFORM set_config('app.stock_order_id', p_order_id::text, true);

    UPDATE store.orders
    SET status = v_new
    WHERE id = p_order_id;

    IF v_new = 'cancelled' AND v_order.status <> 'cancelled' THEN
        UPDATE store.products
        SET stock = stock + v_order.quantity
        WHERE id = v_order.product_id;
        p_stock_restored := v_order.quantity;
    END IF;

    PERFORM set_config('app.stock_reason', '', true);
    PERFORM set_config('app.stock_order_id', '', true);
END;
$$;

-- 6.3 sp_soft_delete_order
CREATE OR REPLACE PROCEDURE store.sp_soft_delete_order(
    IN    p_order_id       INT,
    INOUT p_stock_restored INT DEFAULT 0
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_order store.orders%ROWTYPE;
BEGIN
    p_stock_restored := 0;

    SELECT * INTO v_order
    FROM store.orders
    WHERE id = p_order_id
      AND is_deleted = FALSE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM set_config('app.stock_reason', 'order_deleted', true);
    PERFORM set_config('app.stock_order_id', p_order_id::text, true);

    UPDATE store.orders
    SET is_deleted = TRUE
    WHERE id = p_order_id;

    IF v_order.status NOT IN ('delivered', 'cancelled') THEN
        UPDATE store.products
        SET stock = stock + v_order.quantity
        WHERE id = v_order.product_id;
        p_stock_restored := v_order.quantity;
    END IF;

    PERFORM set_config('app.stock_reason', '', true);
    PERFORM set_config('app.stock_order_id', '', true);
END;
$$;

-- 6.4 sp_restock_product
CREATE OR REPLACE PROCEDURE store.sp_restock_product(
    IN    p_product_id INT,
    IN    p_quantity   INT,
    INOUT p_new_stock  INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_exists BOOLEAN;
BEGIN
    IF p_quantity IS NULL OR p_quantity < 1 THEN
        RAISE EXCEPTION 'Restock quantity must be at least 1.'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT EXISTS(
        SELECT 1 FROM store.products WHERE id = p_product_id AND is_deleted = FALSE
    ) INTO v_exists;

    IF NOT v_exists THEN
        RAISE EXCEPTION 'Product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM set_config('app.stock_reason', 'restock', true);
    PERFORM set_config('app.stock_order_id', '', true);

    UPDATE store.products
    SET stock = stock + p_quantity
    WHERE id = p_product_id
    RETURNING stock INTO p_new_stock;

    PERFORM set_config('app.stock_reason', '', true);
END;
$$;

-- 6.5 sp_register_user
CREATE OR REPLACE PROCEDURE store.sp_register_user(
    IN    p_name     VARCHAR,
    IN    p_email    VARCHAR,
    IN    p_password TEXT,
    IN    p_role     VARCHAR DEFAULT 'user',
    IN    p_profile  JSONB DEFAULT '{}'::jsonb,
    INOUT p_user_id  INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_role VARCHAR(20);
BEGIN
    IF p_name IS NULL OR btrim(p_name) = '' THEN
        RAISE EXCEPTION 'Name is required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_email IS NULL OR btrim(p_email) = '' THEN
        RAISE EXCEPTION 'Email is required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_password IS NULL OR length(p_password) < 3 THEN
        RAISE EXCEPTION 'Password must be at least 3 characters.' USING ERRCODE = 'P0001';
    END IF;

    v_role := lower(COALESCE(p_role, 'user'));
    IF v_role NOT IN ('admin', 'user') THEN
        RAISE EXCEPTION 'Invalid role. Use admin or user.' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1 FROM store.users WHERE lower(email) = lower(p_email) AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'Email already exists.'
            USING ERRCODE = '23505';
    END IF;

    INSERT INTO store.users (name, email, password, role, profile)
    VALUES (
        btrim(p_name),
        lower(btrim(p_email)),
        crypt(p_password, gen_salt('bf')),
        v_role,
        COALESCE(p_profile, '{}'::jsonb)
    )
    RETURNING id INTO p_user_id;
END;
$$;

-- ------------------------------------------------------------
-- 7) Trigger functions (6) and triggers (15)
-- ------------------------------------------------------------

-- 7.1 updated_at trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

-- 7.2 audit trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_old JSONB;
    v_new JSONB;
    v_changed TEXT[];
    v_record_id INT;
    v_actor INT;
BEGIN
    v_actor := store.fn_current_app_user();

    IF TG_OP = 'INSERT' THEN
        v_new := to_jsonb(NEW);
        v_new := v_new - 'password';
        v_record_id := (v_new ->> 'id')::INT;
        INSERT INTO store.audit_logs (table_name, record_id, action, old_data, new_data, changed_fields, performed_by)
        VALUES (TG_TABLE_NAME, v_record_id, 'INSERT', NULL, v_new, NULL, v_actor);
        RETURN NEW;

    ELSIF TG_OP = 'UPDATE' THEN
        v_old := to_jsonb(OLD) - 'password';
        v_new := to_jsonb(NEW) - 'password';

        SELECT COALESCE(array_agg(key ORDER BY key), ARRAY[]::TEXT[])
        INTO v_changed
        FROM (
            SELECT key
            FROM jsonb_object_keys(v_old || v_new) AS key
            WHERE v_old -> key IS DISTINCT FROM v_new -> key
        ) diff;

        -- Ignore updates that change nothing important (only updated_at or nothing)
        IF v_changed IS NULL
           OR array_length(v_changed, 1) IS NULL
           OR (array_length(v_changed, 1) = 1 AND v_changed[1] = 'updated_at') THEN
            RETURN NEW;
        END IF;

        v_record_id := COALESCE((v_new ->> 'id')::INT, (v_old ->> 'id')::INT);
        INSERT INTO store.audit_logs (table_name, record_id, action, old_data, new_data, changed_fields, performed_by)
        VALUES (TG_TABLE_NAME, v_record_id, 'UPDATE', v_old, v_new, v_changed, v_actor);
        RETURN NEW;

    ELSIF TG_OP = 'DELETE' THEN
        v_old := to_jsonb(OLD) - 'password';
        v_record_id := (v_old ->> 'id')::INT;
        INSERT INTO store.audit_logs (table_name, record_id, action, old_data, new_data, changed_fields, performed_by)
        VALUES (TG_TABLE_NAME, v_record_id, 'DELETE', v_old, NULL, NULL, v_actor);
        RETURN OLD;
    END IF;

    RETURN NULL;
END;
$$;

-- 7.3 validate order trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_validate_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_exists BOOLEAN;
    v_product store.products%ROWTYPE;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM store.users u WHERE u.id = NEW.user_id AND u.is_deleted = FALSE
    ) INTO v_user_exists;
    IF NOT v_user_exists THEN
        RAISE EXCEPTION 'User not found or inactive.' USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_product
    FROM store.products p
    WHERE p.id = NEW.product_id
      AND p.is_deleted = FALSE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product not found or inactive.' USING ERRCODE = 'P0002';
    END IF;

    IF NEW.quantity IS NULL OR NEW.quantity < 1 THEN
        RAISE EXCEPTION 'Quantity must be at least 1.' USING ERRCODE = 'P0001';
    END IF;

    IF v_product.stock < NEW.quantity THEN
        RAISE EXCEPTION 'Insufficient stock. Only % unit(s) available for "%".',
            v_product.stock, v_product.name
            USING ERRCODE = 'P0001';
    END IF;

    NEW.total_price := ROUND(v_product.price * NEW.quantity, 2);

    IF NEW.order_meta IS NULL OR NEW.order_meta = '{}'::jsonb THEN
        NEW.order_meta := jsonb_build_object(
            'product_name', v_product.name,
            'unit_price', v_product.price,
            'currency', 'PHP',
            'ordered_at', NOW(),
            'product_metadata', v_product.metadata
        );
    END IF;

    RETURN NEW;
END;
$$;

-- 7.4 validate status transition trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_validate_status()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT store.fn_is_valid_status_transition(OLD.status, NEW.status) THEN
            RAISE EXCEPTION 'Invalid status change: "%" cannot become "%".', OLD.status, NEW.status
                USING ERRCODE = 'P0001';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- 7.5 stock movement logging trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_log_stock_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_reason VARCHAR(20);
    v_order_id INT;
    v_actor INT;
BEGIN
    IF NEW.stock IS NOT DISTINCT FROM OLD.stock THEN
        RETURN NEW;
    END IF;

    v_reason := NULLIF(current_setting('app.stock_reason', true), '');
    IF v_reason IS NULL THEN
        v_reason := 'adjustment';
    END IF;

    v_order_id := NULLIF(current_setting('app.stock_order_id', true), '')::INT;
    v_actor := store.fn_current_app_user();

    INSERT INTO store.stock_movements (
        product_id, order_id, change_qty, stock_before, stock_after, reason, performed_by
    ) VALUES (
        NEW.id,
        v_order_id,
        NEW.stock - OLD.stock,
        OLD.stock,
        NEW.stock,
        v_reason,
        v_actor
    );

    RETURN NEW;
END;
$$;

-- 7.6 prevent hard delete trigger function
CREATE OR REPLACE FUNCTION store.fn_trg_prevent_hard_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Hard delete is not allowed on %. Use soft delete (is_deleted = TRUE).', TG_TABLE_NAME
        USING ERRCODE = '23001';
END;
$$;

-- Bind triggers

-- updated_at triggers (4)
DROP TRIGGER IF EXISTS trg_users_updated_at     ON store.users;
DROP TRIGGER IF EXISTS trg_products_updated_at  ON store.products;
DROP TRIGGER IF EXISTS trg_customers_updated_at ON store.customers;
DROP TRIGGER IF EXISTS trg_orders_updated_at    ON store.orders;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON store.users
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_set_updated_at();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON store.products
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_set_updated_at();

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON store.customers
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_set_updated_at();

CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON store.orders
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_set_updated_at();

-- audit triggers (4)
DROP TRIGGER IF EXISTS trg_audit_users     ON store.users;
DROP TRIGGER IF EXISTS trg_audit_products  ON store.products;
DROP TRIGGER IF EXISTS trg_audit_customers ON store.customers;
DROP TRIGGER IF EXISTS trg_audit_orders    ON store.orders;

CREATE TRIGGER trg_audit_users
    AFTER INSERT OR UPDATE OR DELETE ON store.users
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_audit();

CREATE TRIGGER trg_audit_products
    AFTER INSERT OR UPDATE OR DELETE ON store.products
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_audit();

CREATE TRIGGER trg_audit_customers
    AFTER INSERT OR UPDATE OR DELETE ON store.customers
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_audit();

CREATE TRIGGER trg_audit_orders
    AFTER INSERT OR UPDATE OR DELETE ON store.orders
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_audit();

-- order validation/status triggers (2)
DROP TRIGGER IF EXISTS trg_validate_order        ON store.orders;
DROP TRIGGER IF EXISTS trg_validate_order_status ON store.orders;

CREATE TRIGGER trg_validate_order
    BEFORE INSERT ON store.orders
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_validate_order();

CREATE TRIGGER trg_validate_order_status
    BEFORE UPDATE OF status ON store.orders
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION store.fn_trg_validate_status();

-- stock movement trigger (1)
DROP TRIGGER IF EXISTS trg_log_stock_change ON store.products;
CREATE TRIGGER trg_log_stock_change
    AFTER UPDATE OF stock ON store.products
    FOR EACH ROW
    WHEN (OLD.stock IS DISTINCT FROM NEW.stock)
    EXECUTE FUNCTION store.fn_trg_log_stock_change();

-- hard delete blockers (4)
DROP TRIGGER IF EXISTS trg_no_hard_delete_users     ON store.users;
DROP TRIGGER IF EXISTS trg_no_hard_delete_products  ON store.products;
DROP TRIGGER IF EXISTS trg_no_hard_delete_customers ON store.customers;
DROP TRIGGER IF EXISTS trg_no_hard_delete_orders    ON store.orders;

CREATE TRIGGER trg_no_hard_delete_users
    BEFORE DELETE ON store.users
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_prevent_hard_delete();

CREATE TRIGGER trg_no_hard_delete_products
    BEFORE DELETE ON store.products
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_prevent_hard_delete();

CREATE TRIGGER trg_no_hard_delete_customers
    BEFORE DELETE ON store.customers
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_prevent_hard_delete();

CREATE TRIGGER trg_no_hard_delete_orders
    BEFORE DELETE ON store.orders
    FOR EACH ROW EXECUTE FUNCTION store.fn_trg_prevent_hard_delete();

-- ------------------------------------------------------------
-- 8) Views (5)
-- ------------------------------------------------------------

CREATE OR REPLACE VIEW store.vw_order_details AS
SELECT
    o.id          AS order_id,
    o.created_at,
    o.updated_at,
    o.status,
    o.payment_method,
    o.quantity,
    o.total_price,
    o.is_deleted,
    u.id          AS user_id,
    u.name        AS user_name,
    u.email       AS user_email,
    p.id          AS product_id,
    p.name        AS product_name,
    p.metadata ->> 'category' AS product_category,
    o.order_meta
FROM store.orders o
JOIN store.users u    ON u.id = o.user_id
JOIN store.products p ON p.id = o.product_id
WHERE o.is_deleted = FALSE;

CREATE OR REPLACE VIEW store.vw_sales_summary AS
SELECT
    p.id AS product_id,
    p.name AS product_name,
    COALESCE(p.metadata ->> 'category', 'Uncategorized') AS category,
    COUNT(o.id) FILTER (WHERE o.status <> 'cancelled')::BIGINT AS orders_count,
    COALESCE(SUM(o.quantity) FILTER (WHERE o.status <> 'cancelled'), 0)::BIGINT AS units_sold,
    COALESCE(SUM(o.total_price) FILTER (WHERE o.status <> 'cancelled'), 0)::NUMERIC(12,2) AS revenue,
    COUNT(o.id) FILTER (WHERE o.status = 'cancelled')::BIGINT AS cancelled_count
FROM store.products p
LEFT JOIN store.orders o
    ON o.product_id = p.id
   AND o.is_deleted = FALSE
WHERE p.is_deleted = FALSE
GROUP BY p.id, p.name, p.metadata ->> 'category';

CREATE OR REPLACE VIEW store.vw_low_stock AS
SELECT
    p.id,
    p.name,
    p.stock,
    p.reorder_level,
    CASE
        WHEN p.stock <= 0 THEN 'OUT OF STOCK'
        ELSE 'LOW'
    END AS stock_status,
    p.price,
    p.metadata
FROM store.products p
WHERE p.is_deleted = FALSE
  AND p.stock <= p.reorder_level
ORDER BY p.stock ASC, p.name ASC;

CREATE OR REPLACE VIEW store.vw_user_activity AS
SELECT
    u.id AS user_id,
    u.name,
    u.email,
    u.role,
    u.is_deleted,
    COUNT(o.id) FILTER (WHERE o.is_deleted = FALSE)::BIGINT AS order_count,
    COALESCE(SUM(o.total_price) FILTER (WHERE o.is_deleted = FALSE AND o.status <> 'cancelled'), 0)::NUMERIC(12,2) AS total_spent,
    MAX(o.created_at) FILTER (WHERE o.is_deleted = FALSE) AS last_order_at,
    MAX(a.performed_at) AS last_audit_at
FROM store.users u
LEFT JOIN store.orders o     ON o.user_id = u.id
LEFT JOIN store.audit_logs a ON a.performed_by = u.id
WHERE u.is_deleted = FALSE
GROUP BY u.id, u.name, u.email, u.role, u.is_deleted;

CREATE OR REPLACE VIEW store.vw_audit_trail AS
SELECT
    a.id,
    a.performed_at,
    a.performed_by,
    u.name AS performed_by_name,
    a.table_name,
    a.record_id,
    a.action,
    a.changed_fields,
    a.old_data,
    a.new_data,
    a.db_user
FROM store.audit_logs a
LEFT JOIN store.users u ON u.id = a.performed_by
ORDER BY a.performed_at DESC, a.id DESC;

COMMIT;

-- ------------------------------------------------------------
-- Verification hints
-- ------------------------------------------------------------
-- SELECT routine_name, routine_type FROM information_schema.routines
-- WHERE routine_schema='store' ORDER BY routine_type, routine_name;
-- SELECT table_name FROM information_schema.views WHERE table_schema='store' ORDER BY table_name;
-- SELECT tgname, relname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
-- JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='store' AND NOT t.tgisinternal ORDER BY relname, tgname;
