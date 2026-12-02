-- Demo 01: Transaction rollback on insufficient stock
-- Proposal refs: Sections 2.1, 5.7
-- Run against: store_management_db

-- Before: capture current stock/order count
SELECT id, name, stock FROM store.products WHERE id = 2;
SELECT COUNT(*) AS orders_before FROM store.orders;

BEGIN;
SELECT set_config('app.current_user_id', '2', true);

-- Intentional failure: quantity far above available stock
CALL store.sp_place_order(2, 2, 9999, 'cash', NULL, NULL);

-- This line should not be reached because CALL raises an exception.
COMMIT;

-- After error, run ROLLBACK in the SQL client/session if needed.
-- Then verify no partial changes:
ROLLBACK; -- safe if transaction is already aborted

SELECT id, name, stock FROM store.products WHERE id = 2; -- unchanged
SELECT COUNT(*) AS orders_after FROM store.orders;        -- unchanged
