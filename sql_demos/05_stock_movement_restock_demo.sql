-- Demo 05: Restock procedure + stock movement logging
-- Proposal refs: Sections 5.4 sp_restock_product, 5.5 trg_log_stock_change, 8.2 Example 4

SELECT id, name, stock FROM store.products WHERE id = 7;

BEGIN;
SELECT set_config('app.current_user_id', '1', true);
CALL store.sp_restock_product(7, 5, NULL);
COMMIT;

SELECT id, name, stock, updated_at FROM store.products WHERE id = 7;

SELECT sm.created_at, p.name AS product_name, sm.change_qty, sm.stock_before, sm.stock_after, sm.reason, sm.performed_by
FROM store.stock_movements sm
JOIN store.products p ON p.id = sm.product_id
WHERE sm.product_id = 7
ORDER BY sm.created_at DESC, sm.id DESC
LIMIT 5;

-- Optional cleanup: reverse restock
-- BEGIN;
-- SELECT set_config('app.current_user_id', '1', true);
-- UPDATE store.products SET stock = stock - 5 WHERE id = 7;
-- COMMIT;
