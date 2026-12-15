# MySQL Setup and Schema Mapping

The existing API uses Node.js, Express, and `mysql2` to connect to MySQL. It uses the supplied `Blood_Bank_Management_System` schema for operational data and adds small VitalFlow-owned tables for accounts and authentication.

## 1. Start or select MySQL

Install MySQL 8.x locally or create a managed MySQL database. For a disposable local database, `server/compose.yaml` can start a MySQL container. Never run the supplied SQL on a database containing records you need: the script begins with `DROP DATABASE IF EXISTS Blood_Bank_Management_System`.

Import the supplied schema once into a new/empty database using MySQL Workbench or the MySQL CLI. For an existing database, do not re-import it. Do not put real donor/recipient data in a public development environment.

## 2. Configure the API connection

Copy `server/.env.example` to `server/.env`. Set a MySQL URL and TLS setting:

```dotenv
DATABASE_URL=mysql://USER:PASSWORD@127.0.0.1:3306/Blood_Bank_Management_System
DB_SSL=false
DB_SERVER_PUBLIC_KEY=C:/path/to/mysql/data/public_key.pem
```

For a remote provider, use its hostname, username, password, and database name. URL-encode reserved characters in username/password. Set `DB_SSL=true` if the provider requires TLS; certificate validation remains enabled. Keep credentials out of Git and frontend variables.

`DB_SERVER_PUBLIC_KEY` is optional and generally only needed for a local MySQL server that uses `caching_sha2_password` with TLS disabled. Use the trusted public key file from that local MySQL data directory. For hosted databases, prefer the provider's TLS configuration and leave this value empty.

## 3. Apply API migrations

From `server/`, install dependencies and run:

```powershell
npm ci
npm run migrate
```

The migration runner records successful steps in `schema_migrations` and is safe to rerun. Back up production before applying schema changes; run one migration process at a time.

| Migration | Change |
| --- | --- |
| `001_auth.sql` | Creates VitalFlow `organizations`, `users`, `sessions`, and record-ID sequence tables. |
| `002_workspace.js` | Adds organization scoping and workspace-safe keys/relationships to the supplied operational tables. Existing records go into the imported workspace. |
| `003_google_jwt.js` | Adds Google identity/profile fields to the VitalFlow-owned `users` table, allows Google-only users to have a null password hash, and creates hashed refresh sessions. |

The supplied operational tables stay in place. API resource mapping uses these existing tables/columns:

| API collection | Existing MySQL table | Primary key / important mapping |
| --- | --- | --- |
| `/api/donors` | `donor` | `donor_id` becomes API `id`; `blood_group` becomes `bloodGroup`. |
| `/api/blood-banks` | `blood_bank` | `bank_id` becomes API `id`; `bank_name` becomes `name`. |
| `/api/hospitals` | `hospital` | `hospital_id` becomes API `id`; `Address` is exposed as `name`. |
| `/api/recipients` | `recipient` | `recipient_id` becomes API `id`; `hospital_id` remains the hospital relation. |
| `/api/blood-stock` | `blood_stock` | `stock_id` becomes API `id`; blood group, component, bank, units, collection and expiry fields are mapped. |
| `/api/blood-requests` | `blood_request` | `request_id` becomes API `id`; recipient, hospital, priority, status and dates are mapped. |
| `/api/blood-donations` | `blood_donation` | `donation_id` becomes API `id`; donor, bank, date, units and status are mapped. |
| `/api/appointments` | `appointment` | `appointment_id` becomes API `id`; donor, bank, appointment date/time, purpose and status are mapped. |

The current frontend has no screens for `doctor`, `staff`, `blood_test`, or `blood_transaction`, so the API does not expose those tables. Account and auth tables are application-owned and are not duplicate supplied operational tables.

## 4. Check availability

Run the API and visit:

- `GET http://localhost:8000/api/health` — application process status.
- `GET http://localhost:8000/api/health/database` — database connectivity status only; it does not return credentials, host, or SQL errors.

The API itself returns a generic database-unavailable response and logs only server-side error messages. See [AUTH.md](AUTH.md) for local startup and [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for endpoint behavior.
