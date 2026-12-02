-- Demo 02: Order status workflow validation (trigger + function)
-- Proposal refs: Sections 5.3 fn_is_valid_status_transition, 5.5 trg_validate_order_status

-- Pick a pending order (adjust ID as needed)
SELECT order_id, status, user_name, product_name
FROM store.vw_order_details
WHERE status = 'pending'
ORDER BY order_id DESC
LIMIT 1;

-- Invalid transition: pending -> shipped should fail
BEGIN;
SELECT set_config('app.current_user_id', '1', true);
CALL store.sp_update_order_status(/*order_id*/ 1, 'shipped', NULL);
ROLLBACK;

-- Valid transition: pending -> confirmed
BEGIN;
SELECT set_config('app.current_user_id', '1', true);
CALL store.sp_update_order_status(/*order_id*/ 1, 'confirmed', NULL);
COMMIT;

SELECT order_id, status, updated_at
FROM store.vw_order_details
WHERE order_id = 1;

-- Optional: cancel to demonstrate stock restoration
-- BEGIN;
-- SELECT set_config('app.current_user_id', '1', true);
-- CALL store.sp_update_order_status(1, 'cancelled', NULL);
-- COMMIT;
