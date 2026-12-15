# Production Deployment

VitalFlow is a React/Vite static frontend and a separate Node.js/Express API connected to MySQL. Do not deploy database credentials or signing keys in the static frontend. This is not a Django deployment because the existing project has no Django backend.

## 1. Prepare MySQL

Create a private managed MySQL 8 database. Import the supplied SQL only if the target database is empty: it starts with a `DROP DATABASE` statement. Run `npm run migrate` once from `server/` using a controlled release job after taking a backup. Review [DATABASE_SETUP.md](DATABASE_SETUP.md) for the schema mapping and migrations.

## 2. Deploy the API

Deploy `server/` as a Node.js 22.12+ service. Install with `npm ci` and start with `npm start`. Configure these secret/host variables in the API provider:

```dotenv
NODE_ENV=production
PORT=<provided by host>
FRONTEND_ORIGINS=https://your-domain.com
DATABASE_URL=mysql://USER:PASSWORD@MYSQL_HOST:3306/Blood_Bank_Management_System
DB_SSL=true
GOOGLE_CLIENT_ID=<Google Web application Client ID>
JWT_SECRET=<private random value, 32 bytes or longer>
JWT_ACCESS_TOKEN_LIFETIME_MINUTES=15
JWT_REFRESH_TOKEN_LIFETIME_DAYS=7
```

Set `DB_SSL` according to the managed database provider's TLS requirements. Keep `JWT_SECRET` persistent across instances and restarts. All API auth endpoints require HTTPS in production; the refresh cookie is `Secure; HttpOnly; SameSite=None`.

Check `GET https://api.your-domain.com/health` for process liveness and `GET https://api.your-domain.com/api/health/database` for database availability. The latter reports only a status and no sensitive connection details.

## 3. Deploy the frontend

Deploy the project root as a Vite static site using `npm ci` and `npm run build`; publish `dist/`. Configure these public build variables in the frontend host:

```dotenv
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=https://api.your-domain.com/api
VITE_GOOGLE_CLIENT_ID=<same Google Web application Client ID>
```

`VITE_GOOGLE_CLIENT_ID` is public by design. Never put `DATABASE_URL`, `JWT_SECRET`, or a Google Client Secret in a `VITE_*` variable. Rebuild after changing Vite variables.

### GitHub Pages for this repository

The workflow in `.github/workflows/deploy-pages.yml` builds and deploys the Vite `dist/` output whenever code is pushed to `main`. In the repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source. The workflow configures the correct `/Vital-Bloodbank-Management-System/` project-site path.

Without build variables, the published site opens in demo mode. To use the live API, add these as repository **Actions variables** under **Settings → Secrets and variables → Actions → Variables**:

```text
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=https://your-api-host.example/api
VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
```

The API must be deployed separately; a local URL such as `http://localhost:8000/api` is not reachable by website visitors. Set `GOOGLE_CLIENT_ID`, MySQL connection settings, `JWT_SECRET`, and `FRONTEND_ORIGINS` on the API host. Once configured, pushing to `main` rebuilds the frontend with these variables.

## 4. Configure Google Identity Services

Follow the numbered steps in [AUTH.md](AUTH.md). Add the exact frontend HTTPS origin to Google Authorized JavaScript origins and the API `FRONTEND_ORIGINS`. This implementation uses Google Identity Services popup UX with backend ID-token verification, so it does not need an authorized redirect URI or Google Client Secret. Add test accounts while the Google consent screen is in testing mode.

## 5. Verify before opening the site

- Create the intended owner account first; the first account claims the imported records workspace.
- Test Google signup/login, password login, refresh, logout, and an unauthenticated API request.
- Confirm a user cannot read or mutate another organization's records.
- Test on the production HTTPS domain; browser cookie and CORS behavior differs from localhost.
- Check [API_DOCUMENTATION.md](API_DOCUMENTATION.md) and [AUTHENTICATION_SETUP.md](AUTHENTICATION_SETUP.md) for request details.

Do not call this production-ready until production credentials are set, database migrations are reviewed/applied, HTTPS and CORS are verified, and an isolated production-like integration check has passed.
