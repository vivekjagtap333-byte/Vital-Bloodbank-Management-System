# Host the API and database for Google sign-in

The public website is a static GitHub Pages frontend. Google sign-in also needs the Node/Express API and MySQL database hosted publicly. The API source is in `server/`; keep the database private to the Railway project and never put database or JWT secrets in GitHub Actions variables.

This guide uses Railway for the API and MySQL. Railway offers a limited free plan with a monthly usage allowance; services can sleep when idle and stop when that allowance is used. Check the current [Railway pricing and limits](https://docs.railway.com/pricing) before creating services. Donor and patient information is sensitive, so use a private database, a strong account password, backups, and a plan appropriate for real users.

## 1. Create a Railway project and MySQL database

1. Sign in to [Railway](https://railway.com/) and create a project.
2. Add a **MySQL** database service from the project's **New** menu. Keep it in the same Railway project as the API so the API can use Railway's private network.
3. Open the MySQL service's **Variables** tab. Note the database name (`MYSQLDATABASE`) and the internal connection URL (`MYSQL_URL`). Do not post or commit the URL, password, or screenshots that reveal them.
4. The imported SQL file starts with `DROP DATABASE` / `CREATE DATABASE` statements. Do **not** run those statements against a hosted database. Make a separate import copy and remove the database-level `DROP DATABASE`, `CREATE DATABASE`, and `USE` statements. Import only the table definitions and records into the database Railway created. Never import into a database that already contains data you need to keep.
5. To import from MySQL Workbench, temporarily enable a MySQL TCP proxy in the Railway database service's **Settings → Networking**, then connect using the generated public host and port plus the database credentials from Railway. Select the Railway database name, then use Workbench's **Server → Data Import** with the edited copy. After the import, disable the public TCP proxy. Keep the API's database connection private using `MYSQL_URL`.

If you are unsure whether the database is empty or which SQL statements are safe to remove, stop before importing and get the dump reviewed. The SQL contains destructive commands.

## 2. Deploy the API from GitHub

1. In Railway, add a service from the GitHub repository `vivekjagtap333-byte/Vital-Bloodbank-Management-System`.
2. Open that service's **Settings → Source** and set the **Root Directory** to `/server`. Railway will detect `server/Dockerfile`.
3. In the API service's **Variables**, configure:

   ```text
   NODE_ENV=production
   FRONTEND_ORIGINS=https://vivekjagtap333-byte.github.io
   DATABASE_URL=${{MySQL.MYSQL_URL}}
   DB_SSL=false
   GOOGLE_CLIENT_ID=<the Google Web application client ID>
   JWT_SECRET=<a new private random value of at least 32 bytes>
   JWT_ACCESS_TOKEN_LIFETIME_MINUTES=15
   JWT_REFRESH_TOKEN_LIFETIME_DAYS=7
   ```

   Replace `MySQL` in the reference with the exact name of the Railway MySQL service. `DB_SSL=false` is for Railway's private in-project connection; use the provider's TLS instructions if the API or database is elsewhere. Railway supplies `PORT` to the API automatically.

4. Create `JWT_SECRET` locally in PowerShell with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   Copy the output directly into Railway's `JWT_SECRET` variable. Keep it private and persistent. Do not send it in chat or save it in this repository.

5. Generate a public HTTPS domain for the API from its **Settings → Networking**. Wait for the deployment to finish. Check `https://YOUR-API-DOMAIN/health` for `{"status":"ok"}`.
6. Before running migrations, verify the original blood-bank tables and records were imported into the new database. Then open a Railway shell for the API service and run `npm run migrate` from `/app`, or use a one-time deployment command. Confirm `/api/health/database` reports `available`. The migration adds the app's account/workspace tables and organization scope; do not run it against the wrong database.

## 3. Configure GitHub Pages build variables

In GitHub, open the repository **Settings → Secrets and variables → Actions → Variables** and create these repository variables:

```text
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=https://YOUR-API-DOMAIN/api
VITE_GOOGLE_CLIENT_ID=<the same Google Web application client ID>
```

Use the exact HTTPS API domain Railway generated. Do not use `localhost`. These are public frontend build variables; never place `DATABASE_URL`, `JWT_SECRET`, or a Google Client Secret here.

## 4. Allow the deployed site in Google Cloud

In **Google Auth Platform → Clients**, edit the Web application OAuth client and add this exact **Authorized JavaScript origin**:

```text
https://vivekjagtap333-byte.github.io
```

The repository path is not part of an origin. This GIS popup sign-in flow does not use an authorized redirect URI. While the Google consent screen is in testing mode, add your Google account under **Audience → Test users**.

## 5. Deploy and verify

1. In GitHub **Actions**, rerun **Build and deploy VitalFlow to GitHub Pages** after setting the variables. Both the `build` and `deploy` jobs must succeed.
2. Open the deployed site in a private browser window and choose **Log in → Sign in with Google**.
3. Confirm you reach the workspace and see your name. Then verify the API health endpoints and a database-backed page.

The first account created through the API claims the imported records workspace. Use the intended organization owner account first. Do not open the site to other users until the imported data, organization access, authentication, backups, and production database configuration have been reviewed.

## Account actions that must happen in your hosting account

I cannot create Railway services, view Railway credentials, import the database, or change the repository's Actions variables without authorized access to those accounts. Do these steps while signed in to Railway, GitHub, and Google Cloud. Share only the public Railway API domain when you want help checking the final configuration. Never share database URLs/passwords, `JWT_SECRET`, or a Google Client Secret.
