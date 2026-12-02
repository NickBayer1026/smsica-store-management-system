-- Demo 04: Hard delete blocked, soft delete allowed
-- Proposal refs: Section 5.5 trg_no_hard_delete_*

-- Attempt hard delete (should fail with restrict_violation / 23001)
BEGIN;
SELECT set_config('app.current_user_id', '1', true);
DELETE FROM store.customers WHERE id = 2;
ROLLBACK;

-- Soft delete (expected path)
BEGIN;
SELECT set_config('app.current_user_id', '1', true);
UPDATE store.customers
SET is_deleted = TRUE
WHERE id = 2 AND is_deleted = FALSE
RETURNING id, name, email, is_deleted;
COMMIT;

-- Verify audit log captured soft delete as UPDATE (is_deleted changed)
SELECT performed_at, performed_by_name, table_name, record_id, action, changed_fields, new_data->>'is_deleted' AS is_deleted
FROM store.vw_audit_trail
WHERE table_name = 'customers' AND record_id = 2
ORDER BY performed_at DESC, id DESC
LIMIT 5;

-- Optional cleanup: restore customer
-- BEGIN;
-- SELECT set_config('app.current_user_id', '1', true);
-- UPDATE store.customers SET is_deleted = FALSE WHERE id = 2;
-- COMMIT;
