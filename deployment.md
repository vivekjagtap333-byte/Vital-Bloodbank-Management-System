# VitalFlow deployment guide

## 1. Project overview

VitalFlow is a responsive React 18 frontend for blood bank operations. It has a public landing page, login and sign-up screens, a demo workspace, seed-data mode, and a configurable HTTP API mode. The account screens are UI only until an authentication backend is connected. The frontend does not connect directly to MySQL and does not include a backend server.

## 2. Technology stack and versions

- React and React DOM: 18.3.1
- Vite: 8.4.0
- JavaScript ES modules, HTML, and custom CSS
- npm is the configured package manager
- Node.js: use Node 20.19+ or Node 22.12+

The frontend does not use a router package, UI framework, or CSS framework. Views use hash navigation.

## 3. System requirements

- Windows, macOS, or Linux
- Node.js 20.19+ or 22.12+, which includes npm
- Git for version control and GitHub deployment
- A modern browser
- For backend mode: an HTTP API reachable from the browser, with CORS configured for the frontend origin

## 4. Project structure

```text
index.html                 Vite HTML entry
app.js                     Existing VitalFlow screens and interactions
styles.css                 Responsive design system
seed.js                    Sample records
src/services/api.js        API base URL, endpoints, requests, and errors
src/services/dataSource.js Seed-mode local storage service
public/404.html            Vercel static not-found page
public-pages.css           Landing and account page styles
package.json               Scripts and pinned direct dependencies
.env.example               Environment variable template
.gitignore                 Excludes secrets and build output
project-audit.md            Audit findings and limitations
deployment.md               This guide
```

## 5. Installation

Install Node.js 20.19+ or 22.12+, then open PowerShell in the project folder and run:

```powershell
npm install
```

Commit the generated `package-lock.json` so local and Vercel installs use the same dependency tree.

## 6. Local development

Copy the example environment file and start Vite:

```powershell
Copy-Item .env.example .env.local
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. The `.env.local` file is ignored by Git. After changing environment variables, restart the dev server.

## 7. Environment variables

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_ENABLE_SEED_DATA` | `true` | Uses sample records and local browser storage. |
| `VITE_ENABLE_SEED_DATA` | `false` | Uses the configured backend only; sample data is not shown. |
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | Backend API base URL. |

Only put public configuration in `VITE_*` variables: Vite embeds these values in the browser bundle. Never put database passwords, private API keys, signing secrets, or server credentials in frontend variables.

## 8. Enable or disable seed data

For a demo, set this in `.env.local`:

```dotenv
VITE_ENABLE_SEED_DATA=true
```

Changes are stored in the current browser's local storage. Clear the `vitalflow-data` local storage key to restore the original seed records.

For a backend, set:

```dotenv
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=https://api.example.com/api
```

In backend mode, failed requests show an error and the interface stays empty; it does not use seed records as a fallback. CRUD writes go to the backend. Backend mode is not useful until the backend implements the API contract below.

## 9. Future backend configuration

The endpoint map is centralized in `src/services/api.js`. The frontend expects these JSON routes relative to `VITE_API_BASE_URL`:

| Frontend data | Route | Used for |
| --- | --- | --- |
| Donors | `GET/POST /donors`, `PUT/DELETE /donors/:id` | Donor list and CRUD |
| Blood banks | `GET /blood-banks` | Stock and donation form choices |
| Hospitals | `GET /hospitals` | Recipient and request form choices |
| Blood stock | `GET/POST /blood-stock`, `PUT/DELETE /blood-stock/:id` | Inventory |
| Recipients | `GET/POST /recipients`, `PUT/DELETE /recipients/:id` | Recipient list and CRUD |
| Blood requests | `GET/POST /blood-requests`, `PUT/DELETE /blood-requests/:id`, `PATCH /blood-requests/:id` | Requests and fulfillment |
| Donations | `GET/POST /blood-donations`, `PUT/DELETE /blood-donations/:id` | Donation records |
| Appointments | `GET/POST /appointments`, `PUT/DELETE /appointments/:id` | Appointment records |

Each `GET` may return an array or `{ "data": [] }`. For safe frontend integration, return normalized objects using the existing seed keys such as `id`, `bloodGroup`, `bankId`, and `expiry`; translate MySQL snake_case names in the backend. The API should return JSON error bodies with a `message` field and `204 No Content` for successful empty mutations where appropriate. The backend must enforce database constraints and authorization; client validation is only for usability.

The request client supports JSON, a timeout, credentialed requests, and an optional `Authorization: Bearer` header from `sessionStorage['vitalflow-token']`. No login flow issues this token today. Prefer a backend-managed HttpOnly, Secure, SameSite cookie for a real authenticated deployment. Configure backend CORS to allow the exact Vercel domain and credentials if cookie sessions are used.

## 10. Production build

After installing dependencies, run:

```powershell
npm run build
npm run preview
```

Vite writes static assets into `dist/`. Open the preview URL printed by Vite to check the production bundle. The npm lockfile is included; use `npm ci` for clean, reproducible installs. Run dependency checks with:

```powershell
npm audit
```

## 11. Create a Vercel account

1. Visit [vercel.com](https://vercel.com/) and sign in or create an account.
2. Use the account that can access your GitHub repository.

## 12. Create or choose a GitHub repository

Create an empty repository on GitHub, or use the existing repository if this project is already connected. Do not add a second README or license if you are importing this existing project.

## 13. Commit and push the project

This folder is already a Git repository. Check its branch and remote first:

```powershell
git status
git branch --show-current
git remote -v
```

If there is no remote, add the GitHub repository URL:

```powershell
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
```

Then commit and push (use the branch name shown by `git branch`, commonly `main`):

```powershell
git add .
git commit -m "Prepare VitalFlow for Vercel"
git push -u origin main
```

Do not add `.env`, `.env.local`, credentials, or database passwords. `.gitignore` excludes local environment files. If the current branch is not `main`, replace `main` with its actual name or rename it intentionally before pushing.

## 14. Connect GitHub to Vercel

1. In Vercel, choose **Add New → Project**.
2. Authorize GitHub if asked.
3. Import the repository containing VitalFlow.

## 15. Vercel project settings

Vercel detects Vite from `package.json`. Use these settings if they are not filled automatically:

- Framework preset: **Vite**
- Install command: `npm install`
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: the folder containing this `package.json`

No `vercel.json` rewrite is required: views use hash routes, and Vercel serves `public/404.html` for missing paths.

## 16. Production environment variables

For seed demo deployment, set `VITE_ENABLE_SEED_DATA` to `true`. For backend deployment, set it to `false` and add `VITE_API_BASE_URL` with the public API base URL. Add variables in **Project → Settings → Environment Variables** for the intended Production, Preview, and Development targets. Vite exposes `VITE_*` values to visitors, so never add secrets. Trigger a new deployment after changing them.

## 17. Deploy the project

Choose **Deploy** in Vercel. Vercel installs npm dependencies, runs the Vite production build, and publishes `dist/`. A failed build must be fixed before treating the deployment as successful.

## 18. Test the deployed application

Open the deployment URL and check:

1. The overview loads in the selected seed/backend mode.
2. Inventory, requests, donors, recipients, donations, and appointments open.
3. Search, filters, forms, editing, deletion, export, and request completion behave as expected.
4. Hash navigation survives refresh and browser back/forward.
5. A nonexistent path shows the custom 404 page; a bad hash shows the in-app not-found view.
6. The layout works at desktop, tablet, and mobile widths.
7. Backend mode handles unavailable API and unauthorized responses without displaying seed records.

For production, test against a staging backend first. Browser testing has not been completed in the current environment.

## 19. Configure a custom domain

1. In Vercel, open **Project → Settings → Domains**.
2. Add the domain and follow the displayed DNS instructions at your registrar.
3. Wait for Vercel to verify DNS and TLS, then open the domain over HTTPS.
4. Add the custom domain to the backend's CORS allowlist if backend mode is enabled.

## 20. Troubleshooting

- **Build says Node is unsupported:** select Node 20.19+ or 22.12+ in Vercel project settings.
- **`vite` or React module not found:** run `npm install` locally and confirm `package.json` is committed.
- **Blank or failed page:** inspect browser dev tools and Vercel build logs; check that `dist` is the output directory.
- **Backend requests fail:** verify the public base URL, HTTPS certificate, route paths, JSON responses, backend health, and CORS policy.
- **Seed records appear when unexpected:** check the Production value of `VITE_ENABLE_SEED_DATA`, then redeploy.
- **API returns 401:** implement the backend sign-in/session flow; the frontend currently has no login screen.
- **Vercel cannot find the repository:** reconnect GitHub in Vercel and verify repository access.

## 21. Update the project after deployment

Make and review changes locally. Before pushing, run `npm install` if dependencies changed, `npm run build`, and `npm audit`. Commit the lockfile with dependency changes.

## 22. Redeploy changes

Push the production branch:

```powershell
git add .
git commit -m "Update frontend functionality"
git push origin main
```

Vercel automatically builds and deploys pushes to the configured production branch. Push other branches to create preview deployments. Replace `main` if Vercel is configured to use another production branch.

## 23. Configure a future backend

1. Build and deploy an authenticated backend API that connects to MySQL server-side.
2. Map the API routes in `src/services/api.js` to the backend's route names.
3. Normalize MySQL rows into the documented frontend JSON fields.
4. Set and test CORS, authorization, and database constraints on the backend.
5. Set `VITE_ENABLE_SEED_DATA=false` and `VITE_API_BASE_URL` in Vercel.
6. Deploy to Preview and verify list, create, update, delete, and error flows before promoting to Production.

Never put MySQL connection information in this frontend or in a `VITE_*` variable.

## 24. Roll back a deployment

In Vercel, open **Project → Deployments**, select the last known good deployment, and choose **Promote to Production** or **Rollback** if available for the project. If the issue came from source changes, revert the Git commit and push the revert; Vercel will build a new deployment.

## 25. Production maintenance checklist

- Keep Node and dependencies on supported releases; review and commit lockfile updates.
- Run `npm audit` and `npm run build` before production changes.
- Keep frontend variables public-only and secrets in the backend's secret store.
- Monitor Vercel build/deployment logs and backend availability.
- Test Preview deployments and API error handling before promotion.
- Back up and secure the MySQL database through the backend/hosting provider.
- Review API authorization, data retention, and privacy obligations for health data.
- Recheck the custom domain, TLS, and backend CORS after domain changes.
