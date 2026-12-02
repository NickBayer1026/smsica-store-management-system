# SQL Demo Scripts

Proposal-aligned SQL demonstrations for testing/defense (Sections 5.7, 5.8, 8.4 context).

Run in pgAdmin Query Tool or `psql` against `store_management_db` after both base and advanced scripts are applied.

## Scripts

1. `01_rollback_insufficient_stock.sql` — `sp_place_order` failure triggers rollback; stock/orders unchanged.
2. `02_status_transition_trigger.sql` — invalid status transition rejected by `trg_validate_order_status`/`fn_is_valid_status_transition`; valid transition succeeds.
3. `03_audit_trail_demo.sql` — update generates `audit_logs` row with old/new data and changed fields; visible in `vw_audit_trail`.
4. `04_hard_delete_block.sql` — physical DELETE blocked (`23001`); soft delete works and is audited.
5. `05_stock_movement_restock_demo.sql` — `sp_restock_product` updates stock and `trg_log_stock_change` records `stock_movements`.

## Notes

- These scripts **mutate data** unless you only run the failing/rolled-back parts. Use a dev/demo DB or run optional cleanup blocks.
- Adjust IDs if your data differs. Scripts assume seeded IDs from `store_management_db.sql`.
- Set `app.current_user_id` inside transactions so audit logs attribute changes to a user.