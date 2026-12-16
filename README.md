# VitalFlow — Blood Bank Management System

**Live Frontend:** https://vivekjagtap333-byte.github.io/Vital-Bloodbank-Management-System/

A full-stack Blood Bank Management System built with **React 18 + Vite** (frontend), **Node.js + Express 5** (backend REST API), and **MySQL 8** (relational database), featuring organization-scoped workspaces, email/password + Google Identity Services authentication, and transactional blood inventory management.

## Architecture

- **Frontend (`/`)**: React 18 + Vite static SPA using hash-based routing (`#landing`, `#login`, `#signup`, `#overview`, `#stock`, `#requests`, `#donations`, `#donors`, `#recipients`, `#appointments`, `#banks`, `#hospitals`, `#help`) and a centralized API client (`src/services/api.js`).
- **Backend (`/server`)**: Express 5 REST API with `mysql2`, `bcryptjs`, `jose` (access/refresh JWTs), `google-auth-library`, `helmet`, `cors`, and `express-rate-limit`.
- **Database**: MySQL 8 (`Blood_Bank_Management_System`) with `organizations`, `users`, `auth_sessions`, `record_sequences`, and organization-scoped operational tables (`donor`, `hospital`, `recipient`, `blood_bank`, `blood_stock`, `blood_donation`, `blood_request`, `appointment`).

## Prerequisites

- Node.js `22.12+` (or `20.19+` for frontend)
- npm `10+`
- MySQL `8.x`

## Local Setup

### 1. MySQL Setup

1. Create a MySQL database (e.g. `Blood_Bank_Management_System`).
2. If starting from an empty database, import the non-destructive base schema:
   ```powershell
   mysql -u root -p Blood_Bank_Management_System < server/sql/schema.sql
   ```
3. Run the API migrations from `server/`:
   ```powershell
   Set-Location server
   npm ci
   Copy-Item .env.example .env
   # Edit server/.env with your MySQL credentials and a 32+ byte JWT_SECRET
   npm run migrate
   ```

### 2. Backend Setup

```powershell
Set-Location server
npm run dev
```

Verify health:
- `GET http://localhost:8000/health` (process liveness)
- `GET http://localhost:8000/api/health` (API + MySQL connectivity)

### 3. Frontend Setup

```powershell
npm ci
Copy-Item .env.example .env.local
# Set VITE_ENABLE_SEED_DATA=false and VITE_API_BASE_URL=http://localhost:8000/api
npm run dev
```

For a standalone browser demo without a backend, set `VITE_ENABLE_SEED_DATA=true` in `.env.local`.

## Environment Variables

### Frontend (`.env.local` / GitHub Actions Variables)

| Variable | Description |
| --- | --- |
| `VITE_ENABLE_SEED_DATA` | `false` for live backend mode, `true` for local demo mode |
| `VITE_API_BASE_URL` | Backend API base URL (e.g. `https://your-backend-domain.com/api`) |
| `VITE_GOOGLE_CLIENT_ID` | Public Google Web OAuth Client ID |

### Backend (`server/.env`)

| Variable | Description |
| --- | --- |
| `PORT` | Server port (default `8000`, or `5000` / host-assigned) |
| `NODE_ENV` | `development` or `production` |
| `DATABASE_URL` | MySQL connection URL (or use `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) |
| `DB_SSL` | `true` for TLS-enabled hosted MySQL, `false` for local |
| `FRONTEND_ORIGINS` | Comma-separated allowed frontend origins (e.g. `https://vivekjagtap333-byte.github.io`) |
| `GOOGLE_CLIENT_ID` | Same Google Web OAuth Client ID |
| `JWT_SECRET` | Random secret (at least 32 bytes) |

## API Endpoints

- **Health**: `GET /health`, `GET /api/health`, `GET /api/health/database`
- **Auth**: `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/token/refresh`, `POST /api/auth/token/verify`, `GET /api/auth/me`, `POST /api/auth/logout`
- **Resources** (Bearer JWT required):
  - `/api/donors`, `/api/recipients`, `/api/blood-stock`, `/api/blood-requests`, `/api/blood-donations`, `/api/appointments`, `/api/blood-banks`, `/api/hospitals`

## Deployment

- **Frontend (GitHub Pages)**: Automatically built and deployed via `.github/workflows/deploy-pages.yml` on push to `main`. Configure `VITE_ENABLE_SEED_DATA=false`, `VITE_API_BASE_URL`, and `VITE_GOOGLE_CLIENT_ID` in GitHub **Settings → Secrets and variables → Actions → Variables**.
- **Backend & MySQL**: GitHub Pages only hosts static files. Deploy `server/` to a Node.js host (e.g. Railway using `server/Dockerfile`) with a managed MySQL 8 database. Set `FRONTEND_ORIGINS=https://vivekjagtap333-byte.github.io` and run `npm run migrate` once after database initialization.

## Troubleshooting

- **CORS / 403 Origin Error**: Ensure `FRONTEND_ORIGINS` on the backend includes the exact frontend origin (`https://vivekjagtap333-byte.github.io` or `http://localhost:5173`) with no trailing slash.
- **`/api/health` returns 503**: Check `DATABASE_URL` / `DB_*` credentials, MySQL network access, and `DB_SSL`.
- **Google Sign-In fails**: Verify both `VITE_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_ID` match and the frontend origin is listed under Google Cloud **Authorized JavaScript origins**.
