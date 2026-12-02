-- Demo 03: Audit trail and changed fields
-- Proposal refs: Sections 5.5 trg_audit_*, 5.8, 5.6 vw_audit_trail

-- Perform a tracked update
BEGIN;
SELECT set_config('app.current_user_id', '1', true); -- admin

UPDATE store.products
SET price = price + 1
WHERE id = 3 AND is_deleted = FALSE
RETURNING id, name, price, updated_at;

COMMIT;

-- View audit trail entries
SELECT performed_at, performed_by_name, table_name, record_id, action, changed_fields, old_data, new_data
FROM store.vw_audit_trail
WHERE table_name = 'products' AND record_id = 3
ORDER BY performed_at DESC, id DESC
LIMIT 5;

-- Optional cleanup: revert price change
-- BEGIN;
-- SELECT set_config('app.current_user_id', '1', true);
-- UPDATE store.products SET price = price - 1 WHERE id = 3;
-- COMMIT;
