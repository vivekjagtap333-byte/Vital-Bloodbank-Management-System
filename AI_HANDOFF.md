# VitalFlow project handoff

Use this file as the starting point when handing the existing VitalFlow website to another AI coding agent. Open the project folder `bloodbank` in the editor so the agent can inspect and edit the same files.

## Start the website

Requirements: Node.js 20.19+ or 22.12+ and npm.

```powershell
npm install
npm run dev
```

Open the local URL Vite prints (usually `http://localhost:5173`). For a production build, run `npm run build`; to serve that build locally, run `npm run preview`.

## What this project is

- VitalFlow is a React 18 + Vite blood bank management frontend, written in JavaScript and custom CSS.
- The default page is the VitalFlow public landing page. The site also has login and sign-up screens and an operations workspace.
- Navigation uses URL hash routes (for example `#landing`, `#login`, `#signup`, and workspace pages). There is no router package.
- React mounts the page content from `app.js`. Existing screen templates are rendered as a single React view, with delegated DOM event handling; keep this rendering approach in mind when editing UI.
- The landing page uses external Pexels image URLs and Google Fonts, so those visuals need internet access in the browser.

## Main files

| File | Purpose |
| --- | --- |
| `index.html` | Vite HTML entry and workspace shell/navigation |
| `app.js` | React mount, landing/login/signup, workspace screens and interactions |
| `styles.css` | Main app and workspace styles |
| `public-pages.css` | Landing page and account screen styles; hero slogan positioning is here |
| `seed.js` | Demo records for blood bank operations |
| `src/services/api.js` | API base URL, endpoint mapping, HTTP requests |
| `src/services/dataSource.js` | Seed record loading/saving in browser local storage |
| `.env.example` | Environment variable template |
| `deployment.md` | API expectations and deployment notes |
| `project-audit.md` | Existing project audit and limitations |

## Data and account behavior

- The default `.env.example` sets `VITE_ENABLE_SEED_DATA=true`. In this mode the dashboard loads sample data and saves demo edits in the current browser's local storage.
- To connect real database data, provide a separate HTTP backend, set `VITE_ENABLE_SEED_DATA=false`, and set `VITE_API_BASE_URL` to the backend API URL. See `deployment.md` for expected endpoints. The browser frontend must not connect directly to MySQL.
- Login and sign-up connect to the API only when `VITE_ENABLE_SEED_DATA=false` and the API is configured. Demo mode does not create or authenticate real accounts.
- The workspace currently covers overview, donors, recipients, inventory, requests, donations, and appointments. The SQL schema's doctors, staff, blood tests, and transactions do not yet have frontend screens.
- The user's SQL attachment defines `Blood_Bank_Management_System` with singular tables (`donor`, `hospital`, `recipient`, `blood_bank`, `blood_stock`, `blood_donation`, `blood_request`, `blood_transaction`, `doctor`, `staff`, `blood_test`, `appointment`). Backend migrations map the current frontend's tables and add workspace/account columns; they do not expose the other four tables yet.

The `server/` folder now contains a Node API, MySQL migrations based on the supplied SQL schema, organization-scoped data routes, bcrypt password hashing, and HttpOnly server sessions. Read `server/README.md` before running or deploying it. Back up the database before applying migrations; the user's original SQL script begins with `DROP DATABASE` and would erase an existing database if run again.

## Working guidance for the next agent

1. Inspect `README.md`, `project-audit.md`, and `deployment.md` before changing data or deployment behavior.
2. Preserve existing screens and seed data unless the user asks to replace them.
3. Keep changes within this project folder. Avoid putting credentials or database secrets in Vite `VITE_*` variables.
4. Run `npm run build` when the user asks for verification or after a substantial UI/code change.
5. Ask the user for the desired change if their request is ambiguous; otherwise implement the requested change directly.

## Commands

```powershell
npm run dev       # Start local development server
npm run build     # Build static site into dist/
npm run preview   # Preview the production build
```
