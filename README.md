# SMSICA Store Management System

A PostgreSQL-backed store management application with inventory control, order processing, JWT authentication, reports, and audit logging.

## Local development

```powershell
Copy-Item .env.example .env
npm install
npm start
```

Load the database in a PostgreSQL instance:

```powershell
psql -d store_management_db -f store_management_db.sql
psql -d store_management_db -f store_advanced_objects.sql
```

Open `http://localhost:5000`.

## Deploy to Supabase + GitHub + Vercel

### 1. Create the Supabase database

1. Create a Supabase project.
2. In Supabase SQL Editor, run `store_management_db.sql`, then `store_advanced_objects.sql`.
3. Copy the project's PostgreSQL connection details (or direct URI) from Database settings.

### 2. Publish the repository to GitHub

```powershell
git init
git add .
git commit -m "Prepare SMSICA for Vercel deployment"
git branch -M main
git remote add origin https://github.com/<OWNER>/<REPOSITORY>.git
git push -u origin main
```

Do not commit `.env` or `.env.local`.

### 3. Deploy on Vercel

1. Import the GitHub repository in Vercel.
2. Add these Project Environment Variables:
   - `DATABASE_URL`: Supabase PostgreSQL URI
   - `JWT_SECRET`: a long random value
   - `JWT_EXPIRES_IN`: `8h`
   - `DB_SSL`: `true`
3. Deploy.
4. Vercel serves the browser app and Express API from the same HTTPS domain.

Optional individual DB variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`) are supported when `DATABASE_URL` is not set.

## API testing

Import `postman/SMSICA.postman_collection.json` and `postman/SMSICA.local.postman_environment.json`. Set `baseUrl` to the deployed Vercel URL, then run the login requests first.

## Health check

`GET /api/health`
