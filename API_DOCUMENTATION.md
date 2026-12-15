# VitalFlow API

Base URL for local development: `http://localhost:8000/api`. All mutation requests must be JSON and must come from an origin listed in `FRONTEND_ORIGINS`. The browser sends credentials for the HttpOnly refresh cookie and the `Authorization` header for access-protected requests.

## Authentication

| Method and path | Auth required | Behavior |
| --- | --- | --- |
| `POST /auth/google` | No | Verifies a Google Identity Services credential, logs in an existing Google account or creates a new account/workspace, sets the refresh cookie, and returns an access JWT. |
| `POST /auth/signup` | No | Creates a password account/workspace and returns an access JWT plus refresh cookie. |
| `POST /auth/login` | No | Verifies email/password, then returns an access JWT plus refresh cookie. |
| `POST /auth/token/refresh` | Refresh cookie | Rotates the refresh token and returns a fresh access JWT. Previous refresh tokens cannot be reused. |
| `POST /auth/token/verify` | Bearer access JWT | Returns `{ "valid": true, "user": { "id": "…", "email": "…" } }`. |
| `GET /auth/me` | Bearer access JWT | Returns the current account and its organization. |
| `POST /auth/logout` | Refresh cookie | Revokes the server-side session, clears cookies, returns `204`. A valid access token is not required to revoke the cookie session. |

Google request:

```json
{"credential":"<Google Identity Services ID token>"}
```

Optional first-time Google workspace name:

```json
{"credential":"<Google ID token>","organizationName":"Example Blood Bank"}
```

Google profile fields are read only from the verified token. Google `sub` is the external identifier. Unverified email, invalid audience, expired token, invalid signature, or wrong issuer is rejected. If the verified email matches an existing password account that has no Google identity linked, the API links the verified Google identity to that account and preserves its existing workspace and password. An email already linked to a different Google identity returns `409`.

Password signup request:

```json
{"name":"Example User","email":"user@example.org","password":"at-least-12-characters","organizationName":"Example Blood Bank"}
```

Successful login/signup/Google response (`201` for password signup; `200` for login and Google):

```json
{"user":{"id":"<uuid>","organizationId":"<uuid>","name":"Example User","email":"user@example.org","organizationName":"Example Blood Bank","pictureUrl":null},"accessToken":"<VitalFlow access JWT>"}
```

The refresh JWT is delivered only in the `vitalflow_refresh` HttpOnly cookie. Do not copy it into browser storage or JavaScript. Send the returned access token as:

```http
Authorization: Bearer <accessToken>
```

Access JWT defaults to 15 minutes. Refresh JWT defaults to 7 days, rotates on every refresh, and is stored hashed in MySQL. Logout marks its session revoked; every protected request checks that session remains active. Both values are configured with `JWT_ACCESS_TOKEN_LIFETIME_MINUTES`, `JWT_REFRESH_TOKEN_LIFETIME_DAYS`, and `JWT_SECRET`.

## Health

| Method and path | Auth required | Response |
| --- | --- | --- |
| `GET /health` | No | `{"status":"ok"}` application liveness. |
| `GET /api/health` | No | `{"status":"ok"}` application liveness. |
| `GET /api/health/database` | No | `{"status":"ok","database":"available"}` or a generic `503` unavailable response. |

## Blood-bank resources

These collections require a valid `Authorization: Bearer ...` access JWT. Records are filtered by the authenticated account's `organizationId`; numeric IDs are not sufficient to access another organization's records.

| Collection path | Methods |
| --- | --- |
| `/donors` | `GET`, `POST`; `/donors/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/blood-banks` | `GET`, `POST`; `/blood-banks/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/hospitals` | `GET`, `POST`; `/hospitals/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/recipients` | `GET`, `POST`; `/recipients/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/blood-stock` | `GET`, `POST`; `/blood-stock/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/blood-requests` | `GET`, `POST`; `/blood-requests/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/blood-donations` | `GET`, `POST`; `/blood-donations/:id` supports `PUT`, `PATCH`, `DELETE`. |
| `/appointments` | `GET`, `POST`; `/appointments/:id` supports `PUT`, `PATCH`, `DELETE`. |

Use the response from `GET` as the model for collection-specific field names. Successful updates return the saved record; successful deletes return `204`. Common errors are `400` invalid input, `401` missing/expired access token, `403` disallowed request origin, `404` record outside the current organization or not found, and `409` duplicate or foreign-key conflict. Error bodies use `{ "message": "..." }` and do not expose SQL or credentials.
