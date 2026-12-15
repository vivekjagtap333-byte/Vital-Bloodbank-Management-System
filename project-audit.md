# Project audit

## Detected project

- **Application:** VitalFlow blood bank management frontend, based on the supplied MySQL script.
- **Frontend:** React 18.3.1 with Vite 8.4.0. The screen markup and event handlers are still largely maintained in the existing `app.js`; React renders that page content. This is a gradual React migration, not a component-by-component rewrite.
- **Languages:** JavaScript ES modules, HTML, CSS, and MySQL SQL in the supplied attachment. The SQL file is not in the repository.
- **Package manager:** npm is configured in `package.json`; an npm v3 lockfile is present.
- **Node requirement:** Node.js 20.19+ or 22.12+. Vite 8 requires a supported Node release.
- **UI/CSS:** Existing custom CSS, Google Fonts loaded from Google Fonts, no component or CSS framework.
- **Routing:** Hash-based page navigation (`#overview`, `#stock`, `#requests`, etc.) with history support; Vercel's static 404 page handles unknown paths.
- **API:** `server/` contains a Node.js/Express API, MySQL migrations, organization-scoped CRUD, rate-limited auth, and HTTP-only server-side sessions. The frontend API client centralizes the base URL, timeout, JSON handling, and common network/auth errors.
- **Persistence:** Seed mode persists browser changes in `localStorage`. Backend mode reads and mutates through the configured HTTP API and does not fall back to sample records.
- **Authentication:** Login and sign-up call the API in backend mode. Passwords are bcrypt-hashed, sessions are random opaque values stored hashed in MySQL and sent in HttpOnly cookies, and data routes require a session and scope records to the user's organization.
- **Database:** The pasted SQL defines MySQL tables and sample rows. A browser frontend cannot safely connect directly to MySQL; it needs a backend API. The SQL includes donors, recipients, hospitals, blood banks, stock, donations, requests, transactions, doctors, staff, blood tests, and appointments. Current screens cover donors, recipients, stock, requests, donations, and appointments; banks and hospitals are lookup data. Doctors, staff, transactions, and blood tests do not have screens yet.
- **Third-party services:** Google Fonts and the Vercel hosting target. No analytics or payment integrations found.
- **Deployment:** Vite production output is `dist/`. Vercel's native Vite detection is sufficient; no custom rewrite or `vercel.json` is needed for this hash-routed static application.

## Findings and changes

- The original app had no package manifest, build command, environment configuration, or deployment documentation. Added a Vite/React package setup and deployment guide.
- The React UMD scripts depended on a third-party CDN at runtime. Replaced them with npm React dependencies bundled by Vite.
- The inventory menu used `inventory`, while its configuration and records use `stock`, which could break navigation. The menu now points to `stock`.
- Browser history and direct hash navigation were not synchronized. Hash routes now support refresh, back, and forward navigation. Unknown hash routes show an in-app 404, and unknown file paths receive `public/404.html` on Vercel.
- Demo data and API handling were mixed into the app. Seed records are now in `seed.js`; local mock storage and API calls are separate services.
- Backend mode can be selected with `VITE_ENABLE_SEED_DATA=false`. It starts empty, loads configured endpoints, shows loading and failure feedback, and does not silently use sample records.
- Dynamic values inserted into the existing HTML templates are escaped in the table and dashboard paths reviewed. A React error boundary provides a visible fallback for page rendering errors.
- Added `.env.example` and `.gitignore` rules for local environment files, dependency installs, and build output.

## Known limitations

- **Browser interaction and responsive tests remain unverified:** there is no browser automation package or browser executable in this environment. The Vite production build and local HTTP serving were verified.
- `npm audit` reported zero known vulnerabilities in the current dependency tree. Re-run it on dependency updates.
- The backend migrations now extend the supplied schema. The migration must be applied only after that SQL has created its tables; it assigns existing operational rows to an imported workspace, and the first signup claims it. Create the intended initial owner before opening public access.
- Email verification, password recovery, team invitations/roles, and audit logs are not implemented. Complete those before using the service for sensitive production workflows.
- The app remains a frontend prototype. Browser local storage is device-local and not suitable as a shared production database.
- The SQL sample contains data-quality inconsistencies (for example varying phone lengths and mixed naming/status conventions). Validate and normalize the seed/database data in the backend.
- Automated browser interaction tests are not present; run the manual checks in `deployment.md` before production use.

## Readiness assessment

**READY WITH MINOR WARNINGS** for a seed-data demo deployment. A backend implementation is included, but it still needs a provisioned MySQL host, its migration applied, exact frontend CORS configuration, and deployment environment values before real accounts can use it. Review the schema against the original SQL and complete security/privacy controls before storing real donor or patient information. Several SQL tables do not yet have screens.
