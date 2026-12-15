# Authentication Setup

The React/Vite frontend uses the existing Node.js/Express API. Google Identity Services returns an ID token to the browser callback; the API validates it with `google-auth-library` and the configured Google Client ID. The API then returns a VitalFlow access JWT and places a rotating refresh JWT in an HttpOnly cookie. Access tokens are held in JavaScript memory only. `src/services/api.js` refreshes an expired access token once and retries the request.

This repository has no Django/DRF application. No second backend was added. The detailed beginner steps for configuring Google Cloud, local and production origins, environment variables, troubleshooting, and required credentials are in [AUTH.md](AUTH.md).

## Required configuration

Frontend `.env.local`:

```dotenv
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=http://localhost:8000/api
VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
```

API `server/.env`:

```dotenv
NODE_ENV=development
PORT=8000
FRONTEND_ORIGINS=http://localhost:5173
DATABASE_URL=mysql://USER:PASSWORD@127.0.0.1:3306/Blood_Bank_Management_System
DB_SSL=false
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
JWT_SECRET=locally-generated-random-value-at-least-32-bytes
JWT_ACCESS_TOKEN_LIFETIME_MINUTES=15
JWT_REFRESH_TOKEN_LIFETIME_DAYS=7
```

Use the same Google Web client ID in the frontend and API. No Google client secret is used by this ID-token flow. Keep `server/.env` and `.env.local` out of Git. Production must use HTTPS, secure cookies, the exact website origin in `FRONTEND_ORIGINS`, and a persistent private `JWT_SECRET`.

## Account-linking behavior

Google identity is keyed by Google's `sub`. If a Google identity already exists, the user signs in. A new verified Google identity creates a workspace. If its verified email matches an existing password account that has no Google identity linked, the API links that Google identity to the existing account and signs the user in. It keeps the existing workspace and password. If that email is already linked to a different Google identity, the API returns `409`.

## Database migration

After importing the supplied SQL database, run `npm run migrate` from `server/`. Migration `003_google_jwt.js` changes only the VitalFlow-owned `users` authentication table (allows a null password hash for Google-only accounts and adds Google profile fields) and creates `auth_sessions` for hashed, rotating refresh-token sessions. It does not drop or recreate the supplied blood-bank tables. Review and back up the database before production migrations.
