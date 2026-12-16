# VitalFlow Blood Bank Frontend

**Live Demo:** [Vital Bloodbank Management System](https://vivekjagtap333-byte.github.io/Vital-Bloodbank-Management-System/)

A responsive React and Vite frontend for the supplied blood bank database schema. It now opens on a public landing page with login and sign-up screens, while preserving the existing dashboard workflows and one-click demo access.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to create the Vercel-ready static output in `dist/` and `npm run preview` to inspect that build locally.

## Data modes

`VITE_ENABLE_SEED_DATA=true` (the default) loads the sample rows from `seed.js` and stores demo changes in this browser's local storage. Set it to `false` and set `VITE_API_BASE_URL` to use a backend. Backend mode never displays sample records. It expects the endpoints documented in [deployment.md](deployment.md).

Vite embeds `VITE_*` settings in the public frontend. Do not place passwords, database credentials, private tokens, or other secrets in these variables.

## Landing and account screens

The landing page is the default route. Use **Log in** or **Create account** to open the account screens, or choose **Explore the live demo** to open the workspace. Authentication works when backend mode is enabled and the API service is configured; seed/demo mode does not create real accounts.

## Scope

The frontend covers the overview, donors, recipients, inventory, requests, donations, and appointments. It uses blood banks and hospitals as lookup data. The supplied SQL also defines doctors, staff, blood tests, and blood transactions; those tables do not yet have screens in this frontend. The browser must communicate with a backend API, never directly with MySQL.

See [project-audit.md](project-audit.md) for audit findings and [deployment.md](deployment.md) for API setup and the GitHub-to-Vercel workflow.

The backend API is Node.js/Express with MySQL; it is not a Django project. Google Identity Services setup and credential instructions are in [AUTH.md](AUTH.md), API routes in [API_DOCUMENTATION.md](API_DOCUMENTATION.md), schema setup in [DATABASE_SETUP.md](DATABASE_SETUP.md), and deployment in [HOSTING_SETUP.md](HOSTING_SETUP.md), [DEPLOYMENT.md](DEPLOYMENT.md), and [server/README.md](server/README.md). Backend mode requires a hosted MySQL database, a deployed API, and a Google Web Client ID before Google sign-in can work on the public site.
