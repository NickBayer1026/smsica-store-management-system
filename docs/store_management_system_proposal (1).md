# SYSTEM PROPOSAL

**ADVANCED DATABASE SYSTEMS**

*(PostgreSQL + PL/pgSQL + RESTful API + Frontend)*

* **Proposal Submission:** November 23-27, 2026

* **System Title:** Store Management System with Inventory Control and Audit Trail

* **Group Name:** The Shard Squad

## Project Members

| No. | Name | Technical Role | Assigned Task | 
| ----- | ----- | ----- | ----- | 
| 1 | Nicholas Orlino P. Bayron | Project Manager/Team Leader + System Analyst | Requirements and scope; Use Case, DFD, IPO and System Architecture diagrams; consolidates the proposal document; maintains the schedule and the GitHub repository; coordinates the defense. | 
| 2 | Jetlee L. Uttoh | Database Designer / Administrator | ERD and table design (keys, constraints, indexes, JSONB columns); seed data; audit trail design; keeps the ERD, SQL scripts and documentation consistent. | 
| 3 | Bonifacio P. Cabasag Jr. | Database Programmer | Writes and tests the 5 functions, 5 stored procedures, 6 triggers and 5 views; prepares the SQL demonstration scripts (rollback, trigger and audit demos). | 
| 4 | Clark Cadiente | Backend Developer / API Developer | Express routes, JWT and role-based access, transaction helper (`BEGIN` / `COMMIT` / `ROLLBACK`), calls to functions and procedures, `SQLSTATE`-to-HTTP error mapping, Postman collection. | 
| 5 | Reymart Q. Calasang | UI/UX Designer / Frontend Developer + QA Tester | Screens (existing tabs plus Dashboard, Reports, Audit, Restock); frontend-to-API integration; test cases for functions, procedures, triggers and API; bug log and Postman screenshots. | 

Names are left for the group to fill in. All members take part in testing and in the live defense.

* **Course/Subject:** Advanced Database Systems

* **Instructor:** Mark L. Mascardo

* **Date Submitted:** November 23, 2026

### Technical Roles for Programming/System Projects

* **Project Manager / Team Leader** - Oversees project development, assigns responsibilities, monitors progress, and ensures deadlines are met.

* **System Analyst** - Gathers requirements, identifies business processes, and defines system functionalities.

* **UI/UX Designer / Frontend Developer** - Designs and implements the user interface.

* **Backend Developer / API Developer** - Develops backend logic, RESTful APIs, and PostgreSQL integration.

* **Database Designer / Administrator** - Designs database structures, relationships, constraints, and database objects.

* **Database Programmer** - Implements PostgreSQL functions, stored procedures, triggers, and views.

* **QA Tester / Debugger** - Tests system functionality, database operations, API integration, and identifies errors.

For four-member groups, technical roles may be combined. Each member must have clearly defined responsibilities and assigned tasks.

## 2. INTRODUCTION

### 2.1 Project Background

* **The problem.** Small retail stores that sell computer products (laptops, peripherals, storage, accessories) usually record stock and orders in notebooks or spreadsheets. Stock counts drift out of date, the same last item can be promised to two buyers, price changes silently alter old sales figures, and nobody can say who changed a record or when. Reports (what sold, what is running low) have to be rebuilt by hand.

* **Who is affected.** Store owners and staff (administrators) who must keep inventory and orders correct, and customers (regular users) who expect an order they place to be honoured and tracked.

* **Weaknesses of the current process.** The group already built a working prototype (Node.js/Express API, PostgreSQL, single-page frontend) that handles users, products, customers and orders. Reviewing it shows weaknesses that this proposal addresses by moving business rules into the database:

  * Placing an order runs as separate statements: stock is deducted first and the order is inserted afterwards. If the insert fails, the stock is already lost, because nothing is rolled back.

  * Cancelling an order does not return its stock, and order status can jump to any value (for example "pending" straight to "delivered").

  * There is no audit trail: changes cannot be traced to a user, and old values are not kept.

  * Passwords are stored as plain text, and there are no reports or low-stock alerts.

* **How an advanced database-driven system improves this.** Validation, stock control, status rules, password hashing and logging are enforced inside PostgreSQL by user-defined functions, stored procedures, triggers and views, and every multi-step operation runs in one transaction. The rules then hold no matter which client calls the database, and the API and frontend become thin and consistent.

* **Why PostgreSQL.** It provides full ACID transactions and row locking (`SELECT ... FOR UPDATE`) to prevent overselling; PL/pgSQL for functions, procedures and triggers; `CHECK`, `UNIQUE` and foreign-key constraints; views for reporting; `JSONB` with GIN indexes for flexible product metadata and order snapshots; and the `pgcrypto` extension for bcrypt password hashing.

### 2.2 Objectives

#### General Objective

To develop a web-based Store Management System integrated with PostgreSQL, using user-defined functions, stored procedures, database triggers, views and transaction management to automate order and inventory processing and to ensure data integrity, accountability and accurate reporting.

#### Specific Objectives

* To design and implement a relational PostgreSQL database (`users`, `products`, `customers`, `orders`, `audit_logs`, `stock_movements`) with keys, constraints and indexes.

* To develop 5 user-defined functions for authentication, order total computation, stock checking, status-rule validation and sales reporting.

* To implement 5 stored procedures for multi-step operations: placing, updating and deleting orders, restocking products, and registering users.

* To develop 6 database triggers that automatically maintain timestamps, write the audit trail, validate orders and status changes, log stock movements and block hard deletes.

* To apply transaction management (`BEGIN`, `COMMIT`, `ROLLBACK`) so that a failed step leaves no partial changes.

* To create 5 database views for organized reporting (order details, sales summary, low stock, user activity, audit trail).

* To implement an audit trail that records who changed what, with old and new values and timestamps.

* To develop at least 10 RESTful API endpoints (31 are planned) that call PostgreSQL functions, procedures and views, and to integrate them with the frontend.

* To demonstrate reliability through database-level tests and Postman API tests.

### 2.3 Scope and Limitations

#### Scope

* User authentication (JWT) and role-based access control for administrators and regular users.

* Management of users, products, customers and orders, using soft delete.

* Order processing with stock control, order status workflow and payment method recording (cash, GCash, PayMaya).

* PostgreSQL functions, stored procedures, triggers, views and transaction management.

* Dashboard, sales reports, low-stock alerts, audit trail and stock history.

* RESTful API integrated with a browser-based frontend.

#### Limitations

* Each order contains one product (no shopping cart or order-items table).

* The customers table is a separate contact directory; orders are linked to user accounts, not to customer records.

* Payment methods are recorded only; there is no actual payment gateway.

* No separate mobile application, e-mail/SMS notifications, external system integration, or predictive analytics.

## 3. SYSTEM OVERVIEW

### 3.1 System Description

Store Management System with Inventory Control and Audit Trail lets a store manage its catalogue, customers and orders while PostgreSQL guarantees that stock, prices and statuses stay consistent and that every change is traceable.

* **How users interact.** A user signs in from the browser. Regular users browse and filter products and place orders; administrators additionally manage users, products and customers, restock items, change order status, and open the dashboard, sales reports and audit trail.

* **How the backend talks to PostgreSQL.** The Express API validates the request, checks the JWT and role, and then uses a pooled `pg` connection to run `SELECT fn_...()`, `CALL sp_...()` or `SELECT FROM vw_...`. Multi-step operations run on one client inside `BEGIN ... COMMIT`; any error triggers `ROLLBACK`. Inside each transaction the API also stores the signed-in user id with `set_config('app.current_user_id', ..., true)` so the triggers can record who made the change.

* **How functions, procedures and triggers are used.** Functions compute and validate (login check, totals, stock check, status rules, sales report). Procedures run the business processes (place, update and delete orders, restock, register). Triggers run automatically on `INSERT`/`UPDATE`/`DELETE` to stamp timestamps, validate data, write `audit_logs` and `stock_movements`, and refuse hard deletes. Views present reports.

* **General workflow (example: placing an order).** User clicks "Place order" $\rightarrow$ frontend sends `POST /api/orders` $\rightarrow$ API validates input $\rightarrow$ `BEGIN`, `CALL sp_place_order` $\rightarrow$ the procedure locks the product row, checks stock, computes the total with `fn_calculate_order_total`, inserts the order (trigger `trg_validate_order` re-checks it), deducts stock (trigger `trg_log_stock_change` records the movement; `trg_audit_*` write audit rows) $\rightarrow$ `COMMIT` $\rightarrow$ API returns the new order and remaining stock $\rightarrow$ the order list refreshes.

### 3.2 Target Users

| User Type | Description | 
| ----- | ----- | 
| Administrator | Store owner or staff. Manages users, products, customers and orders; restocks items; updates order status; views the dashboard, sales reports, low-stock list, audit trail and stock history. | 
| Regular User | Registered buyer. Signs in, browses and filters products, places orders, and views only their own orders. | 
| Visitor | Not signed in. Can only register a new account (always created with the "user" role) or sign in. | 

### 3.3 Technology Stack

| Component | Technology Used | 
| ----- | ----- | 
| Frontend | HTML/CSS/JavaScript (single-page app, Tailwind utility classes), fetch API | 
| Backend | Node.js with Express.js 4; libraries: `pg`, `jsonwebtoken`, `cors`, `dotenv`; `nodemon` for development | 
| Database | PostgreSQL (schema "store"; objects tested on PostgreSQL 16), `pgcrypto` extension | 
| Database Programming | PL/pgSQL (functions, stored procedures, trigger functions) | 
| API Architecture | RESTful API, JSON, JWT bearer authentication | 
| API Testing | Postman | 
| IDE | Visual Studio Code | 
| Diagram Tool | Graphviz and Python (matplotlib) for diagrams; HTML wireframes | 
| Version Control | Git/GitHub | 

## 4. SYSTEM ARCHITECTURE AND ANALYSIS & DESIGN

### 4.1 Required System Diagrams

The proposal presents the five required diagrams. Each has its own discussion. Names of tables, functions, procedures, triggers, views and endpoints are the same as in Sections 5, 6 and 8.

#### A. System Architecture Diagram

**Figure 4.1 - System architecture (three tiers)**

* **PRESENTATION TIER — Web browser (single-page app)**

  * `index.html + style.css` (Login · Dashboard · Products · Orders · Customers · Users · Reports · Audit)

  * `script.js`: `fetch()` calls to the API, JWT sent as Bearer token

  * Communicates via HTTP / JSON (REST) to Application Tier; receives JSON error response from `errorHandler.js`

* **APPLICATION TIER — Node.js + Express.js REST API**

  * **Middleware:** `auth.js` — verify JWT; `rbac.js` — admin / user role

  * **Routes:** `/api/auth`, `/users`, `/products`, `/orders`, `/customers`, `/reports`, `/audit-logs`, `/dashboard`

  * **Controllers:** input validation, response shaping

  * **Models + transaction helper:** parameterised SQL (`pg` Pool), `BEGIN` · `set_config` · `COMMIT` / `ROLLBACK`

  * **DB errors:** `errorHandler.js` (`SQLSTATE` $\rightarrow$ HTTP status)

* **DATA TIER — PostgreSQL, schema "store"**

  * **5 User-defined functions** (invoked via `SELECT fn_*()`): `fn_authenticate_user`, `fn_calculate_order_total`, `fn_check_stock`, `fn_is_valid_status_transition`, `fn_sales_report`

  * **5 Stored procedures** (invoked via `CALL sp_*()`): `sp_place_order`, `sp_update_order_status`, `sp_soft_delete_order`, `sp_restock_product`, `sp_register_user`

  * **5 Views** (invoked via `SELECT vw_*`): `vw_order_details`, `vw_sales_summary`, `vw_low_stock`, `vw_user_activity`, `vw_audit_trail`

  * **6 Triggers** (fire on `INSERT`/`UPDATE`): `updated_at`, `audit`, `validate order`, `validate status`, `log stock`, `block hard delete`

  * **Tables** (invoked via `SELECT` / `INSERT` / `UPDATE` (soft delete)): `users`, `products`, `customers`, `orders`, `audit_logs`, `stock_movements`

**Description.** The system has three tiers. The presentation tier is the browser single-page app (`index.html`, `style.css`, `script.js`); it calls the API with `fetch()` and sends the JWT in the `Authorization: Bearer` header. The application tier is a Node.js/Express REST API: `auth.js` verifies the token, `rbac.js` checks the role, routes call controllers, controllers validate input, and models run parameterised SQL through a `pg` connection pool. A small transaction helper opens a transaction, sets `app.current_user_id` and commits or rolls back. `errorHandler.js` converts PostgreSQL error codes (`SQLSTATE`) to HTTP responses.

The data tier is PostgreSQL (schema `store`). The API reads through `SELECT fn_*()` and views, and changes data through `CALL sp_*()` or plain `INSERT`/`UPDATE` statements. Functions and procedures work on the tables; triggers fire automatically when tables change, writing the audit trail and stock history without any API code. Business rules therefore live in one place, the database.

#### B. Hierarchical Input-Process-Output (IPO) Model

**Figure 4.2 - Hierarchy chart of system modules and processes**

* **0.0 STORE MANAGEMENT SYSTEM**

  * **1.0 Authentication & User Management**

    * 1.1 Login (`fn_authenticate_user`)

    * 1.2 Register (`sp_register_user`)

    * 1.3 Verify token & role (JWT/RBAC)

    * 1.4 Admin user CRUD (soft delete)

  * **2.0 Product & Inventory**

    * 2.1 List / filter products (`JSONB @>`)

    * 2.2 Add / edit / soft-delete product

    * 2.3 Restock (`sp_restock_product`)

    * 2.4 Low-stock list (`vw_low_stock`)

  * **3.0 Customer Management**

    * 3.1 List / view customers

    * 3.2 Add / edit customer

    * 3.3 Soft-delete customer

  * **4.0 Order Processing**

    * 4.1 Validate order (`fn_check_stock`, `trg_validate_order`)

    * 4.2 Place order (`sp_place_order`)

    * 4.3 Update status (`sp_update_order_status`)

    * 4.4 Delete order (`sp_soft_delete_order`)

  * **5.0 Reports & Dashboard**

    * 5.1 Dashboard counts & totals

    * 5.2 Sales by date (`fn_sales_report`)

    * 5.3 Sales by product (`vw_sales_summary`)

    * 5.4 User activity (`vw_user_activity`)

  * **6.0 Audit Monitoring**

    * 6.1 Auto-log changes (`trg_audit_*`)

    * 6.2 Log stock moves (`trg_log_stock_change`)

    * 6.3 View audit trail (`vw_audit_trail`)

| Module | Input | Process | Output | 
| ----- | ----- | ----- | ----- | 
| 1.0 Authentication & User Management | Email and password; registration data (name, email, password, optional profile); admin-entered user data | Validate fields; `fn_authenticate_user` (bcrypt check); `sp_register_user` (duplicate check, hash, insert); issue JWT (8 h); auth + rbac middleware; triggers `trg_audit_users`, `trg_users_updated_at` | JWT and user profile; "account created"; user list (admin); 401 / 403 / 409 errors | 
| 2.0 Product & Inventory | Name, price, stock, reorder level, JSONB metadata; category filter; restock quantity | CRUD with soft delete; `JSONB @>` category filter; `sp_restock_product` (lock row, add stock); triggers `trg_log_stock_change`, `trg_audit_products`, `trg_no_hard_delete_*` | Product list; new stock level; low-stock list (`vw_low_stock`); stock movement record | 
| 3.0 Customer Management | Name, email, phone, address | Validate; `INSERT` / `UPDATE`; soft delete; triggers `trg_audit_customers`, `trg_customers_updated_at` | Customer list and details; success / error messages | 
| 4.0 Order Processing | Product id, quantity, payment method; new status; order id to delete | Open transaction; `sp_place_order` (lock product, stock check, `fn_calculate_order_total`, JSONB snapshot, deduct stock); `trg_validate_order`; `sp_update_order_status` (rules via `fn_is_valid_status_transition` in `trg_validate_order_status`; cancel returns stock); `sp_soft_delete_order`; `COMMIT` or `ROLLBACK` | Order confirmation with remaining stock; updated status; order lists (`vw_order_details`); readable error messages | 
| 5.0 Reports & Dashboard | Date range (from, to); optional filters | `fn_sales_report`; `vw_sales_summary`; `vw_user_activity`; dashboard aggregation | Daily sales table; sales by product; user activity; dashboard totals | 
| 6.0 Audit Monitoring | Filters: table, action, user, product | Triggers write `audit_logs` (old/new JSONB, changed fields, user) and `stock_movements`; read through `vw_audit_trail` | Audit trail list; stock history | 

**Description.** The hierarchy chart breaks the system into six modules and their smaller processes (1.1-6.3). The table shows, for each module, the inputs (user-entered data and parameters), the processes (API validation, functions, procedures, triggers, transactions) and the outputs (results, reports, messages).

#### C. Data Flow Diagram (DFD)

**Figure 4.3 - Context diagram (Level 0)**

* **External Entities:** Administrator, Regular User

* **Central Process:** `0. Store Management System`

* **Flows:**

  * Administrator $\rightarrow$ `0. Store Management System`: Credentials, product details, customer data, restock details, report and audit requests

  * `0. Store Management System` $\rightarrow$ Administrator: Authentication result, dashboard, reports, low-stock alerts, audit trail

  * Regular User $\rightarrow$ `0. Store Management System`: Login or registration, product queries, order requests, order history queries

  * `0. Store Management System` $\rightarrow$ Regular User: Product catalogue, order confirmation, order status, order history

**Figure 4.4 - Level 1 DFD**

* **External Entity:** Administrator

* **Processes:**

  * `1.0 Authenticate and Manage Users` (reads/writes `D1 Users`)

  * `2.0 Manage Products and Inventory` (reads/writes `D2 Products`, outputs Order Status Updates to `4.0`, Activity and Stock Changes to `D5 Audit Logs` and `D6 Stock Movements`)

  * `3.0 Manage Customers` (writes Customer Records to `D3 Customers`, Customer Activity to `D5 Audit Logs`)

  * `4.0 Process Orders` (queries/updates `D2 Products`, writes Order Records to `D4 Orders`, Order Activity to `D5 Audit Logs`, Stock Movement Records to `D6 Stock Movements`)

  * `5.0 Generate Reports and Dashboard` (reads from `D1 Users`, `D2 Products` Inventory Records, and `D4 Orders` Sales and Order Records; outputs reports/dashboard to Administrator)

  * `6.0 Monitor Audit Trail` (reads Audit Records from `D5 Audit Logs` and Stock Movement Records from `D6 Stock Movements`; outputs Audit Trail and Stock History to Administrator)

| Data store | PostgreSQL table | Used by processes | 
| ----- | ----- | ----- | 
| D1 | `store.users` | 1.0 (login, registration, user CRUD); 5.0 (`vw_user_activity`) | 
| D2 | `store.products` | 2.0 (product CRUD, restock); 4.0 (stock check and deduction); 5.0 (`vw_low_stock`) | 
| D3 | `store.customers` | 3.0 (customer CRUD) | 
| D4 | `store.orders` | 4.0 (place, update, delete orders); 5.0 (sales views and report function) | 
| D5 | `store.audit_logs` | Written by triggers on D1-D4; read by 6.0 through `vw_audit_trail` | 
| D6 | `store.stock_movements` | Written by `trg_log_stock_change` when D2 stock changes; read by 6.0 | 

**Description.** The context diagram shows one system and two external entities: the Administrator and the Regular User (a Visitor is a Regular User who has not yet signed in). Level 1 splits the system into six processes that match the six modules in the IPO model. Each process reads or writes the tables listed above through the API, functions, procedures and views. D5 and D6 are written by database triggers, not by the API, which is why no API process writes to them. The DFD is consistent with the ERD (Section 6) and the endpoints (Section 8).

#### D. Entity Relationship Diagram (ERD)

The complete ERD is Figure 6.1 in Section 6; the same diagram is used here and no second ERD exists. The database has six tables in the `store` schema. `users`, `products` and `customers` hold master data. `orders` links a user to a product (one user can place many orders; one product can appear in many orders). `audit_logs` stores one row for every change to the four master/transaction tables, and `stock_movements` stores every stock change with its reason. The detailed explanation of attributes, keys, cardinalities and constraints is in Section 6.2.

#### E. Use Case Diagram

**Figure 4.5 - Use case diagram**

* **System Boundary:** Store Management System

* **Actors & Use Cases:**

  * **Visitor:** Register Account

  * **Regular User:** Log In, Browse / Filter Products, Place Order, View Own Orders

  * **Administrator:** Manage Users, Manage Products, Restock Product, Manage Customers, View All Orders, Update Order Status, Delete Order, Dashboard & Sales Reports, View Low-Stock List, View Audit Trail & Stock History

* **Diagram Notes:**

  * Every use case except "Register Account" requires "Log In" (`<<include>>`), for both roles.

  * Admin and user permissions are enforced by the RBAC middleware (`rbac.js`).

| Use case | Visitor | Regular User | Administrator | 
| ----- | ----- | ----- | ----- | 
| Register account | ✓ |  |  | 
| Log in | ✓ | ✓ | ✓ | 
| Browse / filter products |  | ✓ | ✓ (via Manage Products) | 
| Place order |  | ✓ |  | 
| View own orders |  | ✓ |  | 
| View all orders; update status; delete order |  |  | ✓ | 
| Manage users; manage products; manage customers |  |  | ✓ | 
| Restock product; view low-stock list |  |  | ✓ | 
| Dashboard and sales reports |  |  | ✓ | 
| View audit trail and stock history |  |  | ✓ | 

**Description.** Three actors use the system. The Visitor can register or log in. The Regular User can browse products and place and view their own orders. The Administrator manages all records, controls the order workflow and inventory, and is the only actor who can see reports and the audit trail. Permissions are enforced twice: by the `rbac` middleware in the API and by the database (the order procedures and triggers reject invalid operations whoever calls them).

### 4.2 System Flow

The general workflow, with the "place an order" example:

1. The user interacts with the frontend: selects a product, quantity and payment method, and clicks Place order.

2. The frontend sends `POST /api/orders` with the JWT in the `Authorization` header.

3. The backend verifies the token and role, and validates the submitted values (product id, quantity $\ge 1$, payment method).

4. The backend opens a transaction (`BEGIN`), sets `app.current_user_id`, and invokes `CALL store.sp_place_order(...)`.

5. PostgreSQL executes the procedure: locks the product row, checks stock, calls `fn_calculate_order_total`, inserts the order and deducts the stock.

6. Triggers fire automatically: `trg_validate_order` (before the insert), then `trg_log_stock_change` and `trg_audit_orders` / `trg_audit_products` (after the changes).

7. PostgreSQL returns the new order id and remaining stock to the backend, which commits (`COMMIT`). If any step failed, the backend issues `ROLLBACK` and nothing is saved.

8. The backend sends the JSON response (201 with the order, or 400/404/409 with a message).

9. The user sees the confirmation or the error message, and the order and product lists refresh.

GUI screenshots and wireframes are in Section 9. They are interface designs and are not counted as additional diagrams. Class, Sequence and Activity diagrams are not required and are not included.

## 5. ADVANCED DATABASE DESIGN

All objects below are implemented in `store_management_db.sql` (base tables) and `store_advanced_objects.sql` (new columns and tables, functions, procedures, triggers and views). The second script was run on PostgreSQL 16 and every object was tested, including the rollback case.

### 5.1 Database Tables

| Table Name | Description | Purpose | 
| ----- | ----- | ----- | 
| `users` | Accounts with role (`admin` / `user`), bcrypt password hash and JSONB profile | Authentication, access control and user management | 
| `products` | Catalogue items with price, stock, reorder level and JSONB metadata (brand, category, tags, warranty) | Inventory and product management | 
| `customers` | Customer contact directory (name, email, phone, address) | Customer management | 
| `orders` | One product ordered by one user, with quantity, total, status, payment method and JSONB snapshot of the product at order time | Order processing (transactions) | 
| `audit_logs` | One row per `INSERT`/`UPDATE`/`DELETE` on `users`, `products`, `customers` and `orders`, with old and new values | Audit trail and monitoring | 
| `stock_movements` | One row per stock change (order, restock, cancel, delete) with before/after quantity | Inventory history and traceability | 

### 5.2 Database Structure

The system uses a boolean `is_deleted` flag for soft deletion (already used by the prototype) instead of a `deleted_at` timestamp; `updated_at` is maintained by a trigger.

#### Table: `users`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `SERIAL` | `PRIMARY KEY` | Unique user id | 
| `name` | `VARCHAR(100)` | `NOT NULL` | Full name | 
| `email` | `VARCHAR(100)` | `NOT NULL, UNIQUE` | Login e-mail | 
| `password` | `TEXT` | `NOT NULL` | bcrypt hash created with pgcrypto `crypt()` | 
| `role` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'user', CHECK IN ('admin', 'user')` | Access role | 
| `profile` | `JSONB` | `NOT NULL, DEFAULT '{}'` | Flexible profile data (city, preferences, avatar color) | 
| `is_deleted` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Soft-delete flag | 
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `created_at DEFAULT NOW()`; `updated_at` set by trigger | Creation and last modification time | 

#### Table: `products`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `SERIAL` | `PRIMARY KEY` | Unique product id | 
| `name` | `VARCHAR(200)` | `NOT NULL` | Product name | 
| `price` | `NUMERIC(12,2)` | `NOT NULL, CHECK (price >= 0)` | Current unit price (PHP) | 
| `stock` | `INTEGER` | `NOT NULL, DEFAULT 0, CHECK (stock >= 0)` | Units on hand; can never go negative | 
| `reorder_level` | `INTEGER` | `NOT NULL, DEFAULT 10, CHECK (reorder_level >= 0)` | Low-stock threshold used by `vw_low_stock` | 
| `metadata` | `JSONB` | `NOT NULL, DEFAULT '{}'`; GIN index | Brand, category, tags, warranty_months | 
| `is_deleted` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Soft-delete flag | 
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `created_at DEFAULT NOW()`; `updated_at` set by trigger | Creation and last modification time | 

#### Table: `customers`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `SERIAL` | `PRIMARY KEY` | Unique customer id | 
| `name` | `VARCHAR(120)` | `NOT NULL` | Customer name | 
| `email` | `VARCHAR(180)` | `NOT NULL, UNIQUE` | Contact e-mail | 
| `phone` | `VARCHAR(30)` | `NULL` | Phone number | 
| `address` | `TEXT` | `NULL` | Address | 
| `is_deleted` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Soft-delete flag | 
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `created_at DEFAULT NOW()`; `updated_at` set by trigger | Creation and last modification time | 

#### Table: `orders`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `SERIAL` | `PRIMARY KEY` | Unique order id | 
| `user_id` | `INT` | `NOT NULL, FOREIGN KEY` $\rightarrow$ `users(id)` | Buyer | 
| `product_id` | `INT` | `NOT NULL, FOREIGN KEY` $\rightarrow$ `products(id)` | Ordered product | 
| `quantity` | `INT` | `NOT NULL, CHECK (quantity > 0)` | Units ordered | 
| `total_price` | `NUMERIC(12,2)` | Computed by `trg_validate_order` | Price $\times$ quantity at order time | 
| `status` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'pending', CHECK IN (pending, confirmed, shipped, delivered, cancelled)` | Order workflow state | 
| `payment_method` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'cash', CHECK IN (cash, gcash, paymaya)` | Recorded payment method | 
| `order_meta` | `JSONB` | `NOT NULL, DEFAULT '{}'`; GIN index | Snapshot: product name, unit price, currency, time, product metadata | 
| `is_deleted` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Soft-delete flag | 
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `created_at DEFAULT NOW()`; `updated_at` set by trigger | Creation and last modification time | 

#### Table: `audit_logs`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Log entry id | 
| `table_name` | `VARCHAR(50)` | `NOT NULL` | Table that changed | 
| `record_id` | `INT` | `NOT NULL` (no FK, by design) | Id of the changed row; kept even if the row is later removed | 
| `action` | `VARCHAR(10)` | `NOT NULL, CHECK IN ('INSERT', 'UPDATE', 'DELETE')` | Operation type | 
| `old_data` / `new_data` | `JSONB` | `NULL` | Row before/after the change (password excluded) | 
| `changed_fields` | `TEXT[]` | `NULL` | Names of the columns that changed (`UPDATE` only) | 
| `performed_by` | `INT` | `FOREIGN KEY` $\rightarrow$ `users(id) ON DELETE SET NULL` | Application user responsible | 
| `db_user` | `NAME` | `NOT NULL, DEFAULT current_user` | Database role that ran the statement | 
| `performed_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Time of the change | 

#### Table: `stock_movements`

| Field Name | Data Type | Constraint | Description | 
| ----- | ----- | ----- | ----- | 
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Movement id | 
| `product_id` | `INT` | `NOT NULL, FOREIGN KEY` $\rightarrow$ `products(id)` | Product whose stock changed | 
| `order_id` | `INT` | `FOREIGN KEY` $\rightarrow$ `orders(id)`, `NULL` for restocks | Related order | 
| `change_qty` | `INT` | `NOT NULL, CHECK (change_qty <> 0)` | Signed change (- sold, + added) | 
| `stock_before` / `stock_after` | `INT` | `NOT NULL, CHECK (>= 0)` | Quantity before and after | 
| `reason` | `VARCHAR(20)` | `NOT NULL, CHECK IN (order, restock, cancel, order_deleted, adjustment)` | Why the stock changed | 
| `performed_by` | `INT` | `FOREIGN KEY` $\rightarrow$ `users(id) ON DELETE SET NULL` | User responsible | 
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Time of the change | 

### 5.3 User-Defined Functions

| Function Name | Parameters | Return Type | Purpose | 
| ----- | ----- | ----- | ----- | 
| `fn_calculate_order_total` | `p_product_id INT, p_quantity INT` | `NUMERIC(12,2)` | Computes price $\times$ quantity from the current product price | 
| `fn_check_stock` | `p_product_id INT, p_quantity INT` | `BOOLEAN` | Tells whether enough stock exists | 
| `fn_authenticate_user` | `p_email VARCHAR, p_password TEXT` | `TABLE (id, name, email, role, profile)` | Verifies login against the bcrypt hash | 
| `fn_is_valid_status_transition` | `p_old VARCHAR, p_new VARCHAR` | `BOOLEAN` | Applies the order status workflow rules | 
| `fn_sales_report` | `p_from DATE, p_to DATE` | `TABLE (sales_date, orders_count, units_sold, revenue)` | Daily sales between two dates, cancelled orders excluded | 

#### Discussion

* `fn_calculate_order_total` rejects quantities below 1, reads the price of the non-deleted product and returns the rounded total; an unknown product raises "not found" (`SQLSTATE P0002`). It is called by `sp_place_order` and by `trg_validate_order`, so a client can never supply its own total. API: indirectly through `POST /api/orders`.

* `fn_check_stock` returns `FALSE` if the product is missing, deleted or short of stock. API: `GET /api/products/:id/availability?quantity=n`, used by the order form to warn before submitting.

* `fn_authenticate_user` compares the typed password with the stored hash using `crypt(password, hash)`, ignores soft-deleted users and never returns the password. Zero rows means invalid credentials, so the API answers 401 without saying which part was wrong. API: `POST /api/auth/login`.

* `fn_is_valid_status_transition` allows only `pending` $\rightarrow$ `confirmed` / `cancelled`, `confirmed` $\rightarrow$ `shipped` / `cancelled` and `shipped` $\rightarrow$ `delivered`; `delivered` and `cancelled` are final. It is `IMMUTABLE` and is called by trigger function `fn_trg_validate_status`.

* `fn_sales_report` rejects an invalid range, then groups non-deleted, non-cancelled orders by day (orders, units, revenue). API: `GET /api/reports/sales?from=&to=`.

### 5.4 Stored Procedures

| Procedure Name | Parameters | Purpose | 
| ----- | ----- | ----- | 
| `sp_place_order` | `IN user_id, product_id, quantity, payment_method; INOUT order_id, stock_remaining` | Validates, creates the order and deducts stock | 
| `sp_update_order_status` | `IN order_id, status; INOUT stock_restored` | Changes status; a cancelled order returns its stock | 
| `sp_soft_delete_order` | `IN order_id; INOUT stock_restored` | Soft-deletes an order and returns stock if it was still open | 
| `sp_restock_product` | `IN product_id, quantity; INOUT new_stock` | Adds received stock to a product | 
| `sp_register_user` | `IN name, email, password, role, profile; INOUT user_id` | Creates a user with a bcrypt-hashed password | 

#### Discussion

Procedures do not commit by themselves. They run inside the transaction opened by the API, so an exception in any step cancels the whole operation.

* `sp_place_order` (API: `POST /api/orders`): (1) validate the payment method; (2) lock the product row with `SELECT ... FOR UPDATE` so two buyers cannot take the last unit; (3) raise "Insufficient stock" if stock is short; (4) compute the total; (5) insert the order with a JSONB snapshot of the product; (6) deduct the stock. It returns the order id and remaining stock.

* `sp_update_order_status` (API: `PATCH /api/orders/:id/status`): lock the order, update the status (the trigger rejects invalid transitions), and when the new status is "cancelled", add the quantity back to the product.

* `sp_soft_delete_order` (API: `DELETE /api/orders/:id`): lock the order, set `is_deleted = TRUE`, and return stock unless the order was delivered or cancelled.

* `sp_restock_product` (API: `POST /api/products/:id/restock`): reject quantities below 1, lock the product, add the quantity; `trg_log_stock_change` records it as "restock".

* `sp_register_user` (API: `POST /api/auth/register` and `POST /api/users`): require a password of at least 3 characters, reject a duplicate e-mail (409), hash the password and insert the user.

### 5.5 Database Triggers

| Trigger Name | Table(s) | Event | Timing | Purpose | 
| ----- | ----- | ----- | ----- | ----- | 
| `trg_users_updated_at`, `trg_products_updated_at`, `trg_customers_updated_at`, `trg_orders_updated_at` | `users`, `products`, `customers`, `orders` | `UPDATE` | `BEFORE` | Sets `updated_at` automatically | 
| `trg_audit_users`, `trg_audit_products`, `trg_audit_customers`, `trg_audit_orders` | `users`, `products`, `customers`, `orders` | `INSERT`, `UPDATE`, `DELETE` | `AFTER` | Writes old/new values, changed fields and user to `audit_logs` | 
| `trg_validate_order` | `orders` | `INSERT` | `BEFORE` | Checks active user and product, enough stock; sets the correct `total_price` | 
| `trg_validate_order_status` | `orders` | `UPDATE OF status` (when it changes) | `BEFORE` | Rejects invalid status changes using `fn_is_valid_status_transition` | 
| `trg_log_stock_change` | `products` | `UPDATE OF stock` (when it changes) | `AFTER` | Records every stock change in `stock_movements` | 
| `trg_no_hard_delete_users` / `_products` / `_customers` / `_orders` | `users`, `products`, `customers`, `orders` | `DELETE` | `BEFORE` | Blocks physical deletion; enforces soft delete | 

#### Discussion

* Audit triggers run `AFTER` the change, once per row. The function compares `to_jsonb(OLD)` and `to_jsonb(NEW)`, lists the columns that differ, removes the password from both copies, and reads the responsible user from `app.current_user_id`. An `UPDATE` that changes nothing important writes no row.

* Validation triggers run `BEFORE` the change so a bad row is never written: an order for a missing user, a deleted product, too many units, or an illegal status change raises an exception and the statement fails.

* `trg_log_stock_change` runs `AFTER` a stock update. The reason (`order`, `restock`, `cancel`, `order_deleted`) and the order id come from transaction-local settings that the procedures set, so history is complete even if someone updates stock directly (reason `"adjustment"`).

* Hard-delete blockers raise `restrict_violation`, so history and foreign keys stay intact. This also explains why the audit `DELETE` branch is rarely used.

* **Trigger vs. trigger function.** A trigger (created with `CREATE TRIGGER`) is the rule that says when to run: which table, which event (`INSERT` / `UPDATE` / `DELETE`), `BEFORE` or `AFTER`, and an optional `WHEN` condition. A trigger function is the PL/pgSQL function (`RETURNS trigger`) that holds the logic and can use `NEW`, `OLD`, `TG_OP` and `TG_TABLE_NAME`. One function can serve several triggers: `fn_trg_audit` is bound to four tables. The six trigger functions are `fn_trg_set_updated_at`, `fn_trg_audit`, `fn_trg_validate_order`, `fn_trg_validate_status`, `fn_trg_log_stock_change` and `fn_trg_prevent_hard_delete`; they are bound by 15 triggers.

### 5.6 Database Views

| View Name | Purpose | 
| ----- | ----- | 
| `vw_order_details` | Active orders joined with user name/e-mail and product name/category; used by the order lists | 
| `vw_sales_summary` | Per product: orders, units sold, revenue and cancelled count (cancelled excluded from revenue); used by reports and dashboard | 
| `vw_low_stock` | Products at or below their reorder level, labelled `LOW` or `OUT OF STOCK` | 
| `vw_user_activity` | Per user: order count, total spent, last order time and last audited action | 
| `vw_audit_trail` | `audit_logs` joined with the user name, newest first; used by Audit Monitoring | 

#### Discussion

Views hide joins and aggregation from the API, so each report endpoint is a single `SELECT`. They also limit what is exposed: for example `vw_audit_trail` never contains passwords, and soft-deleted rows are filtered out once, inside the view.

### 5.7 Transaction Management

Operations that need a transaction: placing an order (insert order + deduct stock), cancelling or deleting an order (change order + return stock), restocking (update stock + movement log), and registering a user (check + insert). The API runs each on one pooled client:

```
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.current_user_id', $1, true)", [String(userId)]);
  const { rows } = await client.query(
    'CALL store.sp_place_order($1::int,$2::int,$3::int,$4::varchar,NULL::int,NULL::int)',
    [userId, productId, quantity, payment]);
  await client.query('COMMIT');
  return rows[0]; // { p_order_id, p_stock_remaining }
} catch (err) {
  await client.query('ROLLBACK');
  throw err; // errorHandler maps the SQLSTATE to an HTTP status
} finally { client.release(); }

```

* **`BEGIN` / `COMMIT` / `ROLLBACK`.** Nothing becomes permanent until `COMMIT`. After an error PostgreSQL aborts the transaction, so `ROLLBACK` is required before the connection is reused.

* **Consistency.** `CHECK (stock >= 0)`, foreign keys and the validation triggers guarantee that a committed state is valid; row locks serialize buyers of the same product.

* **Error handling.** Exceptions raised by procedures and triggers carry a message and an `SQLSTATE` that the API turns into 400, 404 or 409 responses (Section 8.3).

* **Rollback example.** A customer orders 9,999 units of a product that has 46 in stock. `sp_place_order` raises "Insufficient stock", the API rolls back, and the order count and the product stock stay unchanged. In the tested prototype run the stock stayed at 46 and no order row was added. The same demonstration in SQL:

```
BEGIN;
SELECT set_config('app.current_user_id', '2', true);
CALL store.sp_place_order(2, 2, 9999, 'cash', NULL, NULL);
-- ERROR: Insufficient stock. Only 46 unit(s) available for "Mouse".
ROLLBACK;
SELECT stock FROM store.products WHERE id = 2; -- still 46

```

**Fix to the current prototype:** the existing order controller deducts stock and inserts the order in two separate queries without a transaction, so a failed insert would lose stock. The procedure-in-transaction design above removes that risk.

### 5.8 Audit Trail and Database Logging

* **What is logged:** every `INSERT`, `UPDATE` and `DELETE` on `users`, `products`, `customers` and `orders` (soft deletes appear as an `UPDATE` of `is_deleted`), plus every stock change in `stock_movements`.

* **Old and new values:** `old_data` and `new_data` hold the full row as JSONB and `changed_fields` lists the columns that differ. Password values are removed; a password change shows only `"password"` in the changed fields.

* **Responsible user:** the API sets `app.current_user_id` from the JWT inside each transaction (`set_config(..., true)` is transaction-local). The trigger stores it in `performed_by`, and `db_user` records the database role.

* **Timestamps:** `performed_at` defaults to `NOW()`, the transaction start time.

* **Automatic:** logging is done by triggers, so it cannot be skipped by an API bug or a direct SQL change.

```
SELECT performed_at, performed_by_name, table_name, record_id, action, changed_fields
FROM store.vw_audit_trail WHERE table_name = 'products' LIMIT 5;

```

### 5.9 Advanced Database Implementation Summary

| Database Component | Minimum Required | Provided | Purpose | 
| ----- | ----- | ----- | ----- | 
| Tables | Based on requirements | 6 | Data storage | 
| User-Defined Functions | 5 | 5 | Computation, validation, authentication, reporting | 
| Stored Procedures | 5 | 5 | Multi-step business processes | 
| Triggers | 5 | 6 trigger functions, 15 triggers | Automated timestamps, validation, auditing, stock log, delete protection | 
| Views | 5 | 5 | Data presentation and reporting | 
| Audit Trail | At least 1 | 2 (`audit_logs`, `stock_movements`) | Activity monitoring | 

Each object has a role in a real process of the store (ordering, inventory, security, reporting). None were added only to reach the required count.

## 6. ERD (ENTITY RELATIONSHIP DIAGRAM)

### 6.1 ERD Diagram

**Figure 6.1 - Entity Relationship Diagram of the `store` schema** (`PK` = primary key, `FK` = foreign key, `UQ` = unique, `NN` = not null)

* **`store.customers`:** `id` (PK), `name`, `email` (UQ), `phone`, `address`, `is_deleted`, `created_at`, `updated_at`

* **`store.users`:** `id` (PK), `name`, `email` (UQ), `password`, `role`, `profile`, `is_deleted`, `created_at`, `updated_at`

* **`store.products`:** `id` (PK), `name`, `price`, `stock`, `metadata`, `is_deleted`, `created_at`, `updated_at`, `reorder_level`

* **`store.orders`:** `id` (PK), `user_id` (FK $\rightarrow$ `users.id`), `product_id` (FK $\rightarrow$ `products.id`), `quantity`, `total_price`, `status`, `order_meta`, `is_deleted`, `created_at`, `payment_method`, `updated_at`

* **`store.audit_logs`:** `id` (PK), `table_name`, `record_id`, `action`, `old_data`, `new_data`, `changed_fields`, `performed_by` (FK $\rightarrow$ `users.id`), `db_user`, `performed_at`

* **`store.stock_movements`:** `id bigserial` (PK), `product_id integer` (FK $\rightarrow$ `products.id`), `order_id integer` (FK $\rightarrow$ `orders.id`), `change_qty integer`, `stock_before integer`, `stock_after integer`, `reason character varying(20)`, `performed_by integer` (FK $\rightarrow$ `users.id`), `created_at timestamp with time zone`

| Relationship | Cardinality | Implemented by | 
| ----- | ----- | ----- | 
| `users` $\rightarrow$ `orders` | 1 : M (a user places zero or many orders) | `orders.user_id` $\rightarrow$ `users.id` | 
| `products` $\rightarrow$ `orders` | 1 : M (a product appears in zero or many orders) | `orders.product_id` $\rightarrow$ `products.id` | 
| `products` $\rightarrow$ `stock_movements` | 1 : M | `stock_movements.product_id` $\rightarrow$ `products.id` | 
| `orders` $\rightarrow$ `stock_movements` | 0..1 : M (restocks have no order) | `stock_movements.order_id` $\rightarrow$ `orders.id` | 
| `users` $\rightarrow$ `audit_logs` | 0..1 : M (system changes may have no user) | `audit_logs.performed_by` $\rightarrow$ `users.id` | 
| `users` $\rightarrow$ `stock_movements` | 0..1 : M | `stock_movements.performed_by` $\rightarrow$ `users.id` | 
| `customers` | No relationship (standalone directory) |  | 

No many-to-many relationship exists, so no junction table is needed. (A user and a product are related M:N through `orders`; the `orders` table itself is the associative entity, carrying quantity, price and status.)

### 6.2 ERD Discussion and Description

* **Entities.** `users` (accounts), `products` (catalogue and stock), `customers` (contacts), `orders` (sales transactions), `audit_logs` (change history), `stock_movements` (inventory history).

* **Attributes and data types.** Money uses `NUMERIC(12,2)` to avoid rounding errors; times use `TIMESTAMPTZ`; flexible data uses `JSONB` (`profile`, `metadata`, `order_meta`, `old`/`new` data); history keys use `BIGSERIAL` because logs grow fastest; `TEXT[]` stores changed column names.

* **Keys.** Every table has a surrogate primary key. Foreign keys are `orders.user_id`, `orders.product_id`, `stock_movements.product_id` / `order_id` / `performed_by` and `audit_logs.performed_by`. `audit_logs.record_id` deliberately has no foreign key because it points to four different tables and must survive any later change.

* **Integrity and constraints.** `PRIMARY KEY`, `FOREIGN KEY`, `NOT NULL`, `UNIQUE` (user and customer e-mail) and `CHECK` constraints (`price >= 0`, `stock >= 0`, `quantity > 0`, role, status, payment method, audit action, stock reason) reject invalid data even if the API is bypassed.

* **Normalization.** The master tables are in third normal form: each fact is stored once and every non-key column depends only on the key. Two deliberate denormalizations exist: `orders.order_meta` keeps a snapshot of the product name and unit price so past orders do not change when the catalogue changes, and `orders.total_price` stores the computed total for fast reporting (kept correct by `trg_validate_order`).

* **Support for advanced operations.** Foreign keys and locks make the procedures safe; `CHECK` constraints and triggers enforce business rules; `is_deleted` flags and `updated_at` support soft delete and tracking; `audit_logs` and `stock_movements` are filled by triggers; views join and aggregate the tables for reports; GIN indexes on `JSONB` speed up `@>` category searches; transactions keep the multi-table changes atomic.

### 6.3 ERD and PostgreSQL Implementation Consistency

The ERD was drawn from the actual scripts (`store_management_db.sql` + `store_advanced_objects.sql`), so its tables, columns, keys, types and constraints match the database. If the schema changes during implementation, this ERD, the DFD data stores and the API table will be updated together. Section 4.1(D) refers to this same ERD; there is no second ERD.

## 7. SYSTEM MODULES

| Module Name | Description | Database Integration | 
| ----- | ----- | ----- | 
| Authentication | Login, registration, JWT, role-based access | `fn_authenticate_user`, `sp_register_user`; `users` table | 
| User & Customer Management | Admin management of users and customers with soft delete | `users`, `customers`; `trg_audit_*`, `trg_*_updated_at`, `trg_no_hard_delete_*` | 
| Product & Inventory | Catalogue, category filter, restock, low-stock list, stock history | `sp_restock_product`, `fn_check_stock`; `vw_low_stock`; `trg_log_stock_change` | 
| Order Processing | Place, update status, cancel and delete orders with stock control | `sp_place_order`, `sp_update_order_status`, `sp_soft_delete_order`; `fn_calculate_order_total`, `fn_is_valid_status_transition`; `trg_validate_order`, `trg_validate_order_status` | 
| Reporting | Dashboard, sales by date, sales by product, user activity | `fn_sales_report`; `vw_sales_summary`, `vw_user_activity`, `vw_order_details` | 
| Audit Monitoring | Audit trail and stock movement history | `trg_audit_*`, `trg_log_stock_change`; `audit_logs`, `stock_movements`; `vw_audit_trail` | 

## 8. API DESIGN AND POSTGRESQL INTEGRATION

### 8.1 API Endpoints

31 endpoints are planned: 22 already exist in the prototype (those marked "Changed" are re-pointed to database objects) and 9 are new.

| Endpoint | Method | Description | PostgreSQL Integration | Access | Status | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| `/api/auth/login` | `POST` | Sign in, return JWT | Function `fn_authenticate_user` | Public | Changed | 
| `/api/auth/register` | `POST` | Public sign-up (role `user`) | Procedure `sp_register_user` + `trg_audit_users` | Public | Changed | 
| `/api/auth/me` | `GET` | Current user | `SELECT users` | Logged in | Existing | 
| `/api/users` | `GET` | List users | `SELECT users` | Admin | Existing | 
| `/api/users` | `POST` | Create user with role | Procedure `sp_register_user` | Admin | Changed | 
| `/api/users/:id` | `PUT` | Update user (password re-hashed) | `UPDATE` + `trg_users_updated_at` + `trg_audit_users` | Admin | Changed | 
| `/api/users/:id` | `DELETE` | Soft delete user | `UPDATE is_deleted` + `trg_audit_users`; hard delete blocked by trigger | Admin | Existing | 
| `/api/products` | `GET` | List products; `?category=` filter | `SELECT` / `JSONB @>` | Logged in | Existing | 
| `/api/products/:id` | `GET` | Product details | `SELECT products` | Logged in | Existing | 
| `/api/products` | `POST` | Add product | `INSERT` + `trg_audit_products` | Admin | Existing | 
| `/api/products/:id` | `PUT` | Update product | `UPDATE` + `trg_products_updated_at` + `trg_audit_products` | Admin | Existing | 
| `/api/products/:id` | `DELETE` | Soft delete product | `UPDATE is_deleted` + `trg_audit_products` | Admin | Existing | 
| `/api/products/:id/restock` | `POST` | Add stock | Procedure `sp_restock_product` + `trg_log_stock_change` | Admin | New | 
| `/api/products/:id/availability` | `GET` | Check stock for `?quantity=` | Function `fn_check_stock` | Logged in | New | 
| `/api/products/low-stock` | `GET` | Products at or below reorder level | View `vw_low_stock` | Admin | New | 
| `/api/customers` | `GET` | List customers | `SELECT customers` | Admin\* | Existing | 
| `/api/customers/:id` | `GET` | Customer details | `SELECT customers` | Admin\* | Existing | 
| `/api/customers` | `POST` | Add customer | `INSERT` + `trg_audit_customers` | Admin | Existing | 
| `/api/customers/:id` | `PUT` | Update customer | `UPDATE` + triggers | Admin | Existing | 
| `/api/customers/:id` | `DELETE` | Soft delete customer | `UPDATE is_deleted` + `trg_audit_customers` | Admin | Existing | 
| `/api/orders` | `GET` | Own orders (user) or all (admin) | View `vw_order_details` | Logged in | Changed | 
| `/api/orders/:id` | `GET` | Order details | View `vw_order_details` | Owner/Admin | Changed | 
| `/api/orders` | `POST` | Place order | Procedure `sp_place_order` (+ `fn_calculate_order_total`, triggers) in a transaction | Regular user | Changed | 
| `/api/orders/:id/status` | `PATCH` | Change order status | Procedure `sp_update_order_status` + `trg_validate_order_status` | Admin | Changed | 
| `/api/orders/:id` | `DELETE` | Soft delete order, return stock | Procedure `sp_soft_delete_order` | Admin | Changed | 
| `/api/reports/sales` | `GET` | Daily sales for `?from=&to=` | Function `fn_sales_report` | Admin | New | 
| `/api/reports/products` | `GET` | Sales by product | View `vw_sales_summary` | Admin | New | 
| `/api/reports/users` | `GET` | User activity | View `vw_user_activity` | Admin | New | 
| `/api/dashboard` | `GET` | Totals, low-stock count, revenue | Views `vw_sales_summary`, `vw_low_stock` + counts | Admin | New | 
| `/api/audit-logs` | `GET` | Audit trail (`?table=&action=&user_id=`) | View `vw_audit_trail` | Admin | New | 
| `/api/stock-movements` | `GET` | Stock history (`?product_id=`) | `SELECT stock_movements` | Admin | New | 

*\* The customer tab is already hidden from regular users in the UI; the planned change adds `rbac('admin')` to these two routes so the API enforces it as well. `/api/products/low-stock` must be registered before `/api/products/:id`.*

### 8.2 Sample API Request and Response

#### Example 1 - `POST /api/orders` (stored procedure, transaction)

* **Request body:** `{"product_id": 2, "quantity": 4, "payment_method": "gcash"}` with header `Authorization: Bearer <JWT>`

* **Backend processing:** parse and validate input $\rightarrow$ `BEGIN` $\rightarrow$ `set_config('app.current_user_id', ...)` $\rightarrow$ `CALL store.sp_place_order(...)` $\rightarrow$ `COMMIT` $\rightarrow$ read the order from `vw_order_details`.

* **Success (201):**

```
{ "message": "Order created.",
  "order": { "order_id": 5, "product_name": "Mouse", "quantity": 4,
             "total_price": "2000.00", "status": "pending", "payment_method": "gcash" },
  "stock_remaining": 46 }

```

* **Error (400, quantity above stock; the transaction is rolled back):**

```
{ "message": "Insufficient stock. Only 46 unit(s) available for \"Mouse\"." }

```

#### Example 2 - `PATCH /api/orders/5/status` (procedure + trigger)

* **Request body:** `{"status": "shipped"}` for an order that is still `"pending"`.

* **Processing:** `CALL sp_update_order_status(5, 'shipped', NULL)`; the `UPDATE` fires `trg_validate_order_status`, which calls `fn_is_valid_status_transition`.

* **Error (400):**

```
{ "message": "Invalid status change: \"pending\" cannot become \"shipped\"." }

```

* **Success (200) for `"confirmed"`:** `{"message": "Order status updated to \"confirmed\".", "order": {...}}`. For `"cancelled"` the response also contains `stock_restored`.

#### Example 3 - `GET /api/reports/sales?from=2026-11-01&to=2026-11-30` (function)

* **Processing:** `SELECT * FROM store.fn_sales_report($1, $2)`.

* **Success (200), using the four seed orders:**

```
[ { "sales_date": "2026-11-22", "orders_count": "4", "units_sold": "7", "revenue": "54597.00" } ]

```

* **Error (400) when `from` is after `to`:** `{"message": "Invalid date range: \"from\" must be on or before \"to\"."}`

#### Example 4 - `POST /api/products/7/restock` (procedure)

* **Request body:** `{"quantity": 5}`.

* **Processing:** `CALL sp_restock_product(7, 5, NULL)`, then `trg_log_stock_change` adds a `"restock"` row.

* **Success (200):** `{"message": "Product restocked.", "stock": 23}`.

* **Error (400) for quantity 0:** `"Restock quantity must be at least 1."`

### 8.3 API and Database Integration Discussion

Models call database objects with parameterised queries (`$1`, `$2`, ...), never by string concatenation. Functions are read with `SELECT * FROM store.fn_...()`, procedures with `CALL store.sp_...()`; for procedures with `INOUT` parameters, `pg` returns one row whose fields are the `INOUT` values (for example `p_order_id`, `p_stock_remaining`), and the call passes `NULL::int` for them. The API checks input first (400 for missing or malformed values) and the database enforces the rules again, so rules hold for every client.

Exceptions raised in PL/pgSQL reach Node as errors with a code (`SQLSTATE`) and a readable message. `errorHandler.js` will map them as follows (the first three exist today):

| SQLSTATE | Meaning/source | HTTP status | 
| ----- | ----- | ----- | 
| `23505` | Unique violation (duplicate e-mail) | `409` | 
| `23503` | Foreign key violation | `400` | 
| `23502` | Not-null violation | `400` | 
| `23514` | `CHECK` violation (invalid status, negative stock) | `400` (new) | 
| `P0001` | `RAISE EXCEPTION` from procedures/triggers (insufficient stock, invalid transition, invalid range) - message returned as is | `400` (new) | 
| `P0002` | `no_data_found` (product, order or user not found) | `404` (new) | 
| `23001` | `restrict_violation` (hard delete attempted) | `409` (new) | 

Any failed multi-step operation is rolled back before the error is returned, so the client never sees a partial result.

### 8.4 Postman API Testing

The group will run a Postman collection against the running system and paste the screenshots below (request, status code and response body). Planned cases:

| \# | Request | Shows | Expected | Screenshot | 
| ----- | ----- | ----- | ----- | ----- | 
| 1 | `POST /api/auth/login` (valid, then wrong password) | Function | `200 + JWT / 401` | \[insert\] | 
| 2 | `GET /api/products?category=Peripherals` | JSONB query | `200` list | \[insert\] | 
| 3 | `POST /api/products` | POST + audit trigger | `201` | \[insert\] | 
| 4 | `PUT /api/products/:id` | PUT + triggers | `200` | \[insert\] | 
| 5 | `DELETE /api/products/:id` | Soft delete | `200`, `is_deleted = true` | \[insert\] | 
| 6 | `POST /api/orders` (valid, then quantity above stock) | Procedure + `ROLLBACK` | `201 / 400`, stock unchanged | \[insert\] | 
| 7 | `PATCH /api/orders/:id/status` (valid, then illegal) | Procedure + trigger | `200 / 400` | \[insert\] | 
| 8 | `POST /api/products/:id/restock` | Procedure | `200` new stock | \[insert\] | 
| 9 | `GET /api/reports/sales` (valid, then `from > to`) | Function | `200 / 400` | \[insert\] | 
| 10 | `GET /api/audit-logs` | View + audit trail | `200` rows for steps 3-8 | \[insert\] | 
| 11 | Any admin endpoint with a user token | RBAC | `403` | \[insert\] | 

*Included Postman Screenshot Sample (Page 31):*

* **Request:** `POST http://localhost:5000/api/auth/login`

* **Status:** `200 OK` (`5 ms`, `567 B`)

* **Response Body:**

```
{
  "user": {
    "id": 5,
    "name": "Ana Lopez",
    "email": "ana@email.com",
    "role": "user"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}

```

## 9. USER INTERFACE (UI)

### 9.1 System Screens / Pages

| Page | Description | Status | 
| ----- | ----- | ----- | 
| Login / Register | Sign in or create an account (role "user") | Existing | 
| Users (admin) | List, add, edit, soft-delete users | Existing | 
| Products | Browse (all users); add, edit, delete (admin); Restock button and low-stock badge | Existing + restock | 
| Orders | Place order (user); all orders, status dropdown, delete (admin) | Existing | 
| Customers (admin) | List, add, edit, soft-delete customers | Existing | 
| Dashboard & Reports (admin) | Totals, sales report by date range, sales by product, low-stock alerts | New | 
| Audit Monitoring (admin) | Audit trail with filters and stock movement history | New | 

### 9.2 GUI Design / Wireframes

The Login, Dashboard & Reports and Audit Monitoring screens below are design mockups with sample data; Users, Products, Orders and Customers already exist in the prototype.

* **Figure 9.1 - Login / Register (mockup):**

  * Header: Store Management System (`PostgreSQL · Express · REST API`)

  * Tabs: `Sign in` / `Register`

  * Fields: `Email` (`admin@gmail.com`), `Password` (`••••••••`), `Sign in` button

  * Flow note: `POST /api/auth/login -> fn_authenticate_user() -> JWT (8h)`

* **Figure 9.2 - Dashboard & Reports (mockup, new screen):**

  * Top navigation: `Users`, `Products`, `Orders`, `Customers`, `Dashboard & Reports`, `Audit` (`Admin User · admin · Logout`)

  * Summary cards: Active users (`5`), Products (`10`), Orders (not cancelled) (`4`), Revenue (PHP) (`54,597`), Low-stock items (`2`)

  * **Sales report `fn_sales_report(from, to)`:** Date filters (`2026-11-01` to `2026-11-30`), `Run` button; Table rows: `2026-11-20` (2 orders, 4 units, ₱ 3,298), `2026-11-21` (1 order, 3 units, ₱ 1,500), `2026-11-22` (4 orders, 7 units, ₱ 54,597)

  * **Sales by product `vw_sales_summary`:** Horizontal bar chart (`Laptop`, `External SSD`, `Wireless Mouse`, `USB-C Hub`)

  * **Low-stock alerts `vw_low_stock`:** `Laptop` (Stock: 10, Reorder level: 10, Status: `LOW`, `Restock` button), `Laptop Pro 15"` (Stock: 10, Reorder level: 10, Status: `LOW`, `Restock` button); Flow note: `Restock -> POST /api/products/:id/restock -> sp_restock_product()`

* **Figure 9.3 - Audit Monitoring (mockup, new screen):**

  * Filters: `Table: all`, `Action: all`, `User: all`, `Filter` button

  * Audit log table (`GET /api/audit-logs -> vw_audit_trail (filled automatically by trg_audit_* triggers; passwords are never logged)`):

    * `11-22 14:02` | `Juan Dela Cruz` | `orders` | `#5` | `INSERT` | `—` | `qty 4 · gcash · ₱2,000`

    * `11-22 14:02` | `Juan Dela Cruz` | `products` | `#2` | `UPDATE` | `stock` | `50 -> 46`

    * `11-22 14:10` | `Admin User` | `orders` | `#5` | `UPDATE` | `status` | `pending -> confirmed`

    * `11-22 14:15` | `Admin User` | `products` | `#7` | `UPDATE` | `stock` | `18 -> 23`

    * `11-22 14:21` | `Admin User` | `customers` | `#3` | `SOFT DELETE` | `is_deleted` | `false -> true`

  * **Stock history `stock_movements`:**

    * `11-22 14:02` | `Mouse` | `-4` | `50 -> 46` | `order`

    * `11-22 14:15` | `External SSD 1TB` | `+5` | `18 -> 23` | `restock`

* **User Portal Prototype Screenshots (Page 34):**

  * **Products Tab (Browse available items):** Summary cards (`Active Users: —`, `Products: 13`, `Orders: 3`); Items listed: `#1 Laptop` (Generic, ₱50,000.00, 3 IN STOCK), `#2 Mouse` (Logitech, ₱500.00, 45 IN STOCK), `#3 Laptop Pro 15"` (Dell, ₱45,999.00, 10 IN STOCK), `#4 Wireless Mouse` (HP, ₱899.00, 46 IN STOCK), `#5 Mechanical Keyboard` (Keychron, ₱2,499.00, 25 IN STOCK), `#6 USB-C Hub` (Anker, ₱1,299.00, 28 IN STOCK), `#7 External SSD 1TB` (Samsung, ₱5,500.00, 16 IN STOCK).

  * **Orders Tab (Your order history & total):** Logged in as `Joma Cauresma (USER)` with `+ New Order` button; Orders listed: `#26 Joma Cauresma` (`IPad charger`, Qty 1, ₱850.00, `PAYMAYA`, `PENDING`), `#25 Joma Cauresma` (`Wireless Mouse`, Qty 1, ₱899.00, `GCASH`, `PENDING`), `#24 Joma Cauresma` (`Laptop`, Qty 1, ₱50,000.00, `CASH`, `PENDING`).

### 9.3 Frontend and Backend Integration

`script.js` wraps `fetch()` in one `api(method, path, body)` helper that adds the JWT to every request and shows server messages as toasts. Each tab loads its data from its endpoint (for example the Orders tab calls `GET /api/orders`); buttons call the matching endpoint (`POST /api/orders`, `PATCH /api/orders/:id/status`, `POST /api/products/:id/restock`). The API then runs the procedure, function or view in PostgreSQL, so every button on the screen results in a real database operation that appears in the audit trail. Admin-only tabs are hidden for regular users and the API refuses their requests with 403.

## 10. IMPLEMENTATION PLAN (CALENDAR OF ACTIVITIES AND GANTT CHART)

| Date | Activities | 
| ----- | ----- | 
| November 16-22 | System conceptualization; baseline prototype (CRUD, JWT, RBAC, soft delete) - completed | 
| November 23-25 | Proposal finalization; database design and PostgreSQL implementation (tables, functions, procedures, triggers, views) | 
| November 26-27 | Proposal submission; backend API and advanced database integration (transactions, error mapping, new endpoints) | 
| November 28-29 | Frontend development (Dashboard, Reports, Audit, Restock) and system integration | 
| November 30-December 3 | Testing, debugging, Postman collection and documentation | 
| December 4-6 | Final system preparation and demo rehearsal | 
| December 7 | Final system presentation and defense | 

**Figure 10.1 - Gantt chart**

* **Conceptualization + baseline prototype (done):** Nov 16 – Nov 22

* **Proposal document + 5 diagrams:** Nov 22 – Nov 26

* **Database design + PostgreSQL objects:** Nov 23 – Nov 26

* **Backend API + DB integration:** Nov 26 – Nov 29

* **Proposal submission window:** Nov 23 – Nov 27

* **Frontend: dashboard, reports, audit:** Nov 28 – Nov 30

* **System integration:** Nov 28 – Dec 01

* **Testing, Postman, documentation:** Nov 30 – Dec 04

* **Final preparation & rehearsal:** Dec 04 – Dec 07

* **Final presentation and defense:** Dec 07 – Dec 08 (Milestone marker: Defense Dec 7)

## 11. CONCLUSION

The Store Management System addresses stock errors, untraceable changes and manual reporting in a small computer-products store. Compared with the current prototype, it moves the important rules into PostgreSQL: orders and stock are changed together in one transaction, order statuses follow a fixed workflow, cancelled orders return stock, passwords are hashed, and every change is logged with old and new values and the responsible user.

Functions compute and validate, stored procedures run the multi-step processes, and triggers automate timestamps, validation, auditing and stock history without extra application code. Constraints, row locking and transactions protect integrity and consistency, and views give administrators dashboards, sales reports, low-stock alerts and an audit trail. Administrators gain accurate inventory and accountability; regular users get reliable orders. The system also shows the practical use of the advanced PostgreSQL concepts of the course in an integrated frontend, API and database.