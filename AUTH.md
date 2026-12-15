# Google Sign-In and API Authentication Setup

This guide describes the authentication flow in this repository. The frontend is React/Vite; the existing backend is Node.js/Express with MySQL. This project does not contain Django or Django REST Framework, so it has no `DJANGO_SECRET_KEY` setting. To avoid adding a second backend, Google Sign-In and JWT authentication are implemented in the existing Express API.

## How sign-in works here

1. The official Google Identity Services button returns a short-lived Google ID token to the frontend.
2. The frontend sends that credential to `POST /api/auth/google/` over HTTPS in production.
3. The API verifies Google's signature, issuer, audience/client ID, expiry, and verified-email claim using Google's Node authentication library. It uses Google's `sub` value as the stable account identifier.
4. The API creates or finds a VitalFlow account and returns a short-lived VitalFlow access JWT.
5. The API sends a rotating refresh JWT in an `HttpOnly` cookie. The browser JavaScript cannot read this cookie. Access JWTs remain in memory and are sent as `Authorization: Bearer ...`; they are not stored in localStorage.
6. On an expired access token, the frontend calls the refresh endpoint, rotates the refresh token, and retries the request. Logout revokes the server-side session and clears the cookie.

The selected Google Identity Services popup flow does not use a backend OAuth callback URL. It does not need a Google client secret. Existing email/password login remains available. An existing password account is not automatically linked to a Google identity, even when the emails match.

## A. Configure Google Cloud

1. Open [Google Cloud Console](https://console.cloud.google.com/) and sign in.
2. Use the project selector at the top of the page to choose a project, or create a new project.
3. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). If prompted, configure the platform before creating a client.
4. On **Branding**, set the app name, support email, and developer contact email. Add an app logo and homepage/privacy links if Google requests them for your publishing status.
5. On **Audience**, choose **External** if users outside your Google Workspace should sign in. While the app is in testing mode, add each tester under **Test users**. An internal-only app is suitable only when every user belongs to your managed Workspace organization.
6. Open **Clients**, choose **Create client**, and select **Web application**.
7. Give the client a recognizable name, such as `VitalFlow Web`.
8. Under **Authorized JavaScript origins**, add the exact origins used by the browser:

   - Development host: `http://localhost`
   - Development frontend on Vite's default port: `http://localhost:5173`
   - Production frontend: `https://your-domain.com`

   Replace the examples with the actual site origins. An origin contains the scheme, host, and optional port; it does not contain a path. Add each development/production origin separately.

9. **Authorized redirect URIs** can remain empty for this implementation. Google Identity Services returns the ID token to the JavaScript callback; the backend verifies that token. There is no OAuth redirect callback route in this project.
10. Save the client and copy its **Client ID**. The Client ID is public application configuration; the Client Secret, if the console displays one, is not used by this flow and must not be put in Vite/frontend variables.
11. If the app stays in testing mode, every Google account that tests sign-in must be listed as a test user. Follow Google's publishing/verification prompts before opening the app to the public.

Official references: [Get a Google API client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [Display the Sign in with Google button](https://developers.google.com/identity/gsi/web/guides/display-button), [Verify Google ID tokens on your server](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token), [Google OAuth consent and publishing](https://support.google.com/cloud/answer/10311615).

## B. Credentials and where they go

| Variable | Required? | Where to get it / what it is for |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Yes for the browser button | The Web application Client ID from Google Cloud. It is public and is compiled into the frontend. |
| `GOOGLE_CLIENT_ID` | Yes for Google verification | The same Web application Client ID, configured privately on the API. The API uses it as the expected token audience. |
| `GOOGLE_CLIENT_SECRET` | No | Not used by the Google Identity Services ID-token flow implemented here. Do not add it to the frontend. |
| `JWT_SECRET` | Yes | Generate a random secret locally. It signs VitalFlow access and refresh JWTs. Never commit or share it. |
| `DATABASE_URL` | Yes | MySQL connection URL from the local or hosted database setup. |
| `DB_SSL` | Required setting; value depends on database host | Set `true` when the MySQL provider requires TLS; otherwise use `false` only for local development. |
| `DB_SERVER_PUBLIC_KEY` | Optional, local MySQL only | Trusted MySQL RSA public-key file path if local `caching_sha2_password` authentication requires it while TLS is disabled. |
| `FRONTEND_ORIGINS` | Yes | Exact frontend origins allowed to call the API, comma-separated. |
| `VITE_API_BASE_URL` | Yes | Frontend build setting pointing to the API base, for example `http://localhost:8000/api`. |
| `JWT_ACCESS_TOKEN_LIFETIME_MINUTES` | Optional; defaults to 15 | Access-token lifetime. The API clamps this to 5–60 minutes. |
| `JWT_REFRESH_TOKEN_LIFETIME_DAYS` | Optional; defaults to 7 | Rotating refresh-token lifetime. The API clamps this to 1–30 days. |

`DJANGO_SECRET_KEY`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` are not settings used by this Node backend. The MySQL fields are provided together in `DATABASE_URL`.

## C. Create the local environment files

There are two environment files because the frontend and API run as separate processes:

- Project root: `.env.local` for Vite. This file is ignored by Git.
- `server/.env` for the API. This file is ignored by Git.

Start from the examples if either file is missing:

```powershell
Copy-Item .env.example .env.local
Copy-Item server/.env.example server/.env
```

Put these values in the root `.env.local`:

```dotenv
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=http://localhost:8000/api
VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
```

Put these values in `server/.env`; preserve the existing `DATABASE_URL` and database credentials if already configured:

```dotenv
NODE_ENV=development
PORT=8000
FRONTEND_ORIGINS=http://localhost:5173
DATABASE_URL=mysql://YOUR_USER:YOUR_PASSWORD@127.0.0.1:3306/Blood_Bank_Management_System
DB_SSL=false
DB_SERVER_PUBLIC_KEY=C:/path/to/mysql/data/public_key.pem
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
JWT_SECRET=replace-with-a-random-secret-of-at-least-32-bytes
JWT_ACCESS_TOKEN_LIFETIME_MINUTES=15
JWT_REFRESH_TOKEN_LIFETIME_DAYS=7
```

Generate a suitable JWT secret in a local terminal with:

```powershell
node -p "require('node:crypto').randomBytes(48).toString('base64url')"
```

Copy that output into `JWT_SECRET`. Do not paste the generated value into chat, documentation, source files, or GitHub. Replace all placeholders; do not include angle brackets or surrounding quote marks. `DB_SERVER_PUBLIC_KEY` is optional and can be omitted when TLS is enabled or the database does not require it. If a MySQL password contains URL-reserved characters, URL-encode those characters in `DATABASE_URL`.

After changing either environment file, stop and restart the corresponding Vite or API process. Vite variables are public build-time values; set the production `VITE_*` values in the frontend hosting provider and rebuild/redeploy. Set API variables in the API hosting provider. Use separate Google clients/credentials and secrets for development and production when practical.

## D. Local and production Google configuration

For local development, add both `http://localhost` and `http://localhost:5173` as Google authorized JavaScript origins. Google recommends adding the host and the port-specific origin for localhost testing. The API origin is `http://localhost:8000`, but it is **not** a redirect URI and is not the JavaScript origin. Set the frontend origin in `FRONTEND_ORIGINS`; set the same client ID in the Vite and API environment files.

For production, add the exact HTTPS frontend origin (for example `https://your-domain.com`) to Google Authorized JavaScript origins and `FRONTEND_ORIGINS`. Set `VITE_API_BASE_URL` to the deployed API URL (for example `https://api.your-domain.com/api`). Configure the API's `GOOGLE_CLIENT_ID` with the same audience and run both site and API over HTTPS. This backend sets `Secure; SameSite=None` refresh cookies in production. The API CORS allowlist must use the frontend origin, not the API URL.

Because this flow uses a JavaScript callback, redirect URI mismatch is avoided by leaving redirect URIs unset. If the app later changes to redirect UX, its actual backend callback URL must be added as an authorized redirect URI and documented separately.

## E. Apply the database migration and run locally

1. Ensure MySQL is running and the supplied `Blood_Bank_Management_System` schema has already been imported. The provided SQL starts with `DROP DATABASE`; do not rerun it against data you need.
2. Configure `server/.env` as above.
3. From the `server` directory run `npm ci`, then `npm run migrate`, then `npm run dev`.
4. From the project root run `npm run dev` and open the Vite URL (normally `http://localhost:5173`).
5. Visit `#/login` or `#/signup`, choose **Continue with Google**, and use a Google account listed as a test user if the consent screen is still in testing mode.
6. Confirm the API at `http://localhost:8000/api/health` and database at `http://localhost:8000/api/health/database`. These endpoints reveal only status, not connection details.

The first account created after the workspace migration claims the imported records workspace. Create the intended owner account before opening the application to other users. Do not run migrations against production until you have a database backup and have reviewed the SQL.

## F. Troubleshooting

| Error | What to check |
| --- | --- |
| `400: redirect_uri_mismatch` | This flow does not use a redirect URI. Confirm no redirect UX/callback URL was configured in code. If changing flows, add the exact callback URL Google reports under **Authorized redirect URIs**. |
| `origin_mismatch` or Google says the origin is invalid | Add the exact frontend origin, including `http`/`https` and any port, under **Authorized JavaScript origins**. Do not add a page path or trailing slash. |
| `403: access_denied` | Check the consent screen/audience, app publishing status, requested Google account, and whether that account is listed as a test user. |
| Invalid Google Client ID / Google button missing | Ensure the Web application Client ID is in both `VITE_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_ID`; restart Vite and the API. Check the browser console and that the Google GIS script can load. |
| OAuth consent screen not configured | Finish Google Auth Platform Branding, Audience, and required contact information, then save. |
| App is in testing mode | Add the account under **Audience → Test users**, or complete Google's publishing/verification requirements before public use. |
| Invalid or expired Google ID token | Retry Google sign-in. Confirm browser/API clocks are correct and that API `GOOGLE_CLIENT_ID` exactly matches the frontend client. The API will not accept a raw email as proof. |
| Existing email conflict | A verified Google identity with the same email is linked to the existing password account, preserving its workspace and password. If the email is linked to a different Google identity, use that Google account or contact the workspace administrator. |
| CORS or failed preflight | Set `FRONTEND_ORIGINS` to the exact frontend origin. Ensure the browser uses the URL/port in that setting and that the API allows `Authorization` and credentialed requests. Restart the API after changes. |
| MySQL/database connection error | Check `DATABASE_URL`, MySQL availability/firewall, database name, user grants, and `DB_SSL`. Visit `/api/health/database`; it returns only available/unavailable. |
| JWT authentication failure | Check that `JWT_SECRET` is identical across API instances, has at least 32 bytes, and is not being regenerated at restart. Check system clocks. Sign in again if the refresh session expired or was revoked. |
| Refresh cookie missing in production | Both frontend and API must use HTTPS; allow the exact frontend origin and `credentials: true`; do not block cookies in the browser. The API cookie is HttpOnly and cannot be read by JavaScript. |

## Credentials I Need to Configure Manually

- [ ] `VITE_GOOGLE_CLIENT_ID` — Google Cloud Console → Google Auth Platform → Clients → Web application. **Required** for the frontend button.
- [ ] `GOOGLE_CLIENT_ID` — the same Google Web application Client ID in `server/.env` / API host. **Required** for server verification.
- [ ] `JWT_SECRET` — generate locally using the command above. **Required**; use a different secret in production and keep it private.
- [ ] `DATABASE_URL` — from the MySQL provider. **Required** for authentication, migrations, and workspace data.
- [ ] `DB_SSL` — database-provider TLS requirements. **Required setting**; use `true` for a remote provider that requires SSL.
- [ ] `DB_SERVER_PUBLIC_KEY` — optional local MySQL RSA public key file path when TLS is disabled; omit it when not needed.
- [ ] `FRONTEND_ORIGINS` — the actual local or production site origin. **Required** for secure CORS and mutation-origin checks.
- [ ] `VITE_API_BASE_URL` — the actual local or deployed API base URL. **Required** for frontend API calls.
- [ ] `GOOGLE_CLIENT_SECRET` — **not required** by this ID-token verification flow; do not configure it in the frontend.
- [ ] `DJANGO_SECRET_KEY` — **not applicable**; this repository's backend is Node/Express, not Django.
