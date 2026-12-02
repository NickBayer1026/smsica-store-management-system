# Postman Assets

This folder contains Postman assets for the SMSICA Store Management System API (proposal Section 8.1 / 8.4).

## Files

- `SMSICA.postman_collection.json` — Collection covering the 31 API endpoints and key test cases (login success/fail, RBAC, order placement/insufficient stock, status transitions, restock, sales report, audit logs).
- `SMSICA.local.postman_environment.json` — Local environment with `baseUrl`, `token`, `adminToken`, `userToken`.
- `SMSICA.vercel.postman_environment.json` — Replace `baseUrl` with the deployed Vercel HTTPS URL.

## Use

1. Start the API: `npm run dev` (ensure `.env` DB credentials are set).
2. In Postman, import all JSON files.
3. Select the **SMSICA Local** environment.
4. Run **Auth > POST /api/auth/login (admin)** first — it stores `token`/`adminToken` in collection variables. Run **POST /api/auth/login (user)** to store `userToken`.
5. Run requests individually, or use Collection Runner for Section 8.4-style checks. Some requests mutate data (create/update/delete/restock/place order); run against a dev DB.

## Notes

- Protected endpoints use `Authorization: Bearer {{token}}` (or `adminToken`/`userToken` where noted).
- DB audit attribution depends on the API setting `app.current_user_id` inside transactions; the API already does this.
- For screenshot evidence (Section 8.4), capture request, status, and response body in Postman.