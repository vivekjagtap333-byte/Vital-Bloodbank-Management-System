# VitalFlow API

Node.js 22 + Express API, MySQL, Google Identity Services verification, and VitalFlow JWT authentication. This is the existing backend for the React/Vite frontend; no Django sidecar has been created. Every operational record is scoped to the authenticated account's organization.

## Local setup

1. Use Node.js 22.12+ and npm. Start a local/managed MySQL 8 database and import the supplied SQL once. **The SQL begins with `DROP DATABASE`; do not run it against data you need.**
2. Create `server/.env` from `.env.example`; set `DATABASE_URL`, `DB_SSL`, a random `JWT_SECRET` of at least 32 bytes, the Google Web application Client ID, and local `FRONTEND_ORIGINS`.
3. Install and migrate:

   ```powershell
   Set-Location server
   npm ci
   npm run migrate
   npm run dev
   ```

4. In root `.env.local`, set `VITE_ENABLE_SEED_DATA=false`, `VITE_API_BASE_URL=http://localhost:8000/api`, and the same Google Client ID as `VITE_GOOGLE_CLIENT_ID`. Start Vite from the project root with `npm run dev`.
5. Open the frontend, visit **Log in** or **Create account**, and try the Google button. The Google test account must be added as a test user while the consent screen is in testing mode.

See [AUTH.md](../AUTH.md) for step-by-step Google Console setup, credentials, local/production origins, and troubleshooting. See [DATABASE_SETUP.md](../DATABASE_SETUP.md) for schema mapping and migration details, and [API_DOCUMENTATION.md](../API_DOCUMENTATION.md) for the route contract.

## Authentication and security

- Google Identity Services' ID token is verified server-side with `google-auth-library`, using `GOOGLE_CLIENT_ID` as the audience. Google profile claims are trusted only after verification; the stable Google `sub` identifies the external account.
- Successful sign-in returns a short-lived VitalFlow access JWT. Refresh JWTs are HttpOnly cookies, stored hashed in `auth_sessions`, rotated on refresh, and revoked on logout. Access JWTs are held in frontend memory and sent using the Bearer authorization header, not localStorage.
- Existing email/password accounts remain available. Google sign-in never silently links an existing email account.
- Protected routes verify the access JWT and active server-side session, then scope records to the user's organization. Authentication endpoints are rate limited. Mutation requests require JSON and an allowlisted `Origin`; CORS is restricted to `FRONTEND_ORIGINS`.
- Production requires HTTPS. Refresh cookies are `Secure; SameSite=None`; use the exact HTTPS frontend origin in the API allowlist. Keep `server/.env` private and do not put secrets in `VITE_*` values.
- The Google Identity Services ID-token flow does not use `GOOGLE_CLIENT_SECRET` or a redirect URI.

## API and schema

The API is mounted at `/api`; application health is `GET /api/health`, database health is `GET /api/health/database`. Authentication paths are `/api/auth/google`, `/api/auth/signup`, `/api/auth/login`, `/api/auth/token/refresh`, `/api/auth/token/verify`, `/api/auth/me`, and `/api/auth/logout`.

The migrations create VitalFlow account/workspace/auth tables and add organization scope to the imported donor, hospital, recipient, blood-bank, stock, donation, request, and appointment tables. Existing operational rows are assigned to the imported workspace. They do not drop the supplied schema. The first created account claims the imported workspace, so create the intended owner before opening the site to other users. Back up production before running migrations.

## Tests

Run `npm test` from `server/`. Current automated tests cover Google token claim validation and mocked verifier failures, plus JWT signatures, expiry, issuer/audience, and access/refresh token purpose. They do not need real Google credentials. Database/API integration checks require an isolated MySQL test database; they have not been run against the user's data.

## Deployment

Deploy `server/` as a Node service and the frontend as a separate static Vite site. Configure API host variables: `NODE_ENV=production`, host-provided `PORT`, exact HTTPS `FRONTEND_ORIGINS`, managed MySQL `DATABASE_URL`, provider TLS setting `DB_SSL=true` when required, `GOOGLE_CLIENT_ID`, a persistent random `JWT_SECRET`, and JWT lifetimes. Configure frontend build variables: `VITE_ENABLE_SEED_DATA=false`, `VITE_API_BASE_URL=https://YOUR-API-HOST/api`, and the matching `VITE_GOOGLE_CLIENT_ID`.

On Google Auth Platform, add the exact production frontend origin to Authorized JavaScript origins. This GIS popup callback flow uses no redirect URI. Both frontend and API must use HTTPS. Run migrations once from a controlled release/migration job, not concurrently from every API replica.
