# Environment Variables

This document reflects the current repository configuration. It does not contain production values and does not imply that any production variable exists. Keep real credentials in the target platform's secret manager; never put them in `PUBLIC_*`, source control, build logs, or browser-visible configuration.

## Runtime groups

| Variable | Where it belongs | Required/used for | Sensitivity and notes |
|---|---|---|---|
| `PUBLIC_SITE_URL` | Frontend build; Go API runtime | Canonical HTTPS site origin. The web build compiles it into canonical URLs; the API uses it for origin checks, OAuth callback construction, and email links. Use scheme and host only. | Public value, but must match the deployed site exactly. The local Compose default may use HTTP; production must use HTTPS. |
| `PUBLIC_API_BASE_URL` | Legacy/example configuration | Present in `.env.example`, but no active source reference was found in this audit. Current server-side routing uses `API_INTERNAL_URL`. | Not a secret. Do not rely on it to configure the server proxy. |
| `API_INTERNAL_URL` | SvelteKit server/Cloudflare Worker runtime binding | Internal HTTPS origin of the Go API. Used only by server-side loaders/proxy/editorial requests. | Internal endpoint, not a secret by itself. Must not be compiled into browser code. Production should use HTTPS and a network path restricted to the Worker/API gateway. |
| `EDITORIAL_SESSION_SECRET` | SvelteKit server/Worker secret | Enables encrypted editorial-session cookies. Minimum 32 characters. | Secret. Keep only in Worker/Node server secret storage. Rotating it invalidates existing editorial cookies. |
| `COMMUNITY_AUTH_SECRET` | Go API secret | Enables community auth; minimum 32 characters. Used to encrypt OAuth PKCE verifiers and HMAC pseudonymous rate-limit identifiers. | Secret. Keep only on the Go API. Rotation invalidates in-flight OAuth verifier ciphertext and changes rate-limit fingerprints; database-backed active sessions are not invalidated solely by rotation. |
| `COMMUNITY_IDENTITY_BRIDGE_SECRET` | SvelteKit server/Worker secret and Go API secret | Signs the short-lived HS256 assertion issued only after a server-side Amplify `getUser()` check; the Go API verifies it. Minimum 32 bytes and exactly the same value in both runtimes. | Shared high-entropy secret. Never expose as `PUBLIC_*`, in a browser bundle, or in logs. Rotate the web and API values together; rotation invalidates assertions in flight. It is distinct from `COMMUNITY_AUTH_SECRET`. |
| `COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER` | Go API runtime | Exact normalized Amplify backend origin pinned by Go when verifying the signed identity assertion. HTTPS is required except for HTTP loopback development origins. | Origin metadata, not a secret. Must exactly match the server-side `AMPLIFY_BACKEND_URL` used by SvelteKit. |
| `COMMUNITY_COOKIE_SECURE` | Go API runtime | Controls the `Secure` flag on community cookies. Default is `true`. | Set `true` for every HTTPS deployment. Set `false` only for local plain-HTTP development. Invalid values currently fall back to the secure default. |
| `GOOGLE_CLIENT_ID` | Go API runtime | Enables Google sign-in when all other auth requirements are ready. | Identifier, not a password, but server-side configuration only. |
| `GOOGLE_CLIENT_SECRET` | Go API secret | Google authorization-code exchange. | Secret. Never put in a Worker client bundle, `PUBLIC_*`, or browser code. |
| `GOOGLE_REDIRECT_URL` | Go API runtime | Optional explicit OAuth redirect URI. If supplied, it must exactly match `PUBLIC_SITE_URL + /api/v1/community/auth/google/callback`. | Public URL, not a secret. Keep Google Console and application values byte-for-byte aligned. |
| `SMTP_HOST` | Go API runtime | SMTP server hostname. | Endpoint metadata. Use a provider that supports TLS. |
| `SMTP_PORT` | Go API runtime | SMTP port; defaults to `587`. | `587` requires STARTTLS; `465` uses implicit TLS. Other ports are accepted only when STARTTLS is offered. |
| `SMTP_USERNAME` | Go API runtime | Optional SMTP auth username. | Credential. Configure together with `SMTP_PASSWORD` or leave both empty. |
| `SMTP_PASSWORD` | Go API secret | Optional SMTP auth password. | Secret. Never log it or put it in frontend configuration. |
| `SMTP_FROM` | Go API runtime | Sender address required to construct the mailer. | Public sender metadata; must be a valid mailbox. |
| `DATABASE_URL` | Go API and one-shot migration process | PostgreSQL connection string. Use a least-privileged runtime role for the API and a separate migrator role for migrations. | Contains credentials; secret. Require provider-verified TLS in production (for example, `sslmode=verify-full` and provider CA configuration). Do not reuse the migrator URL for the API. |
| `ALLOWED_ORIGINS` | Go API runtime | Comma-separated exact browser origins for CORS and community origin checks. | Not a secret. Use only canonical HTTPS origins; never use `*` for production. CORS is not authentication. |
| `HTTP_ADDR` | Go API runtime | API listen address. Defaults to `:8080`. | Not a secret. Bind on the container/network interface needed by the ingress. |
| `ADMIN_API_TOKEN` | Go API secret | Optional bearer token for protected scripture validation/import/integrity endpoints. If empty, those admin endpoints are disabled. | High-entropy secret. Never expose to the browser or Worker public variables. `X-Admin-Actor` is only an audit label, not an authenticated identity. |
| `POSTGRES_PASSWORD` | Local Compose database initializer | Password for the Compose `gita_migrator` database administrator used by the local database and migration job. Required by the local `db` service. | Secret. The Compose bootstrap account is privileged for local initialization/migrations; do not copy that privilege model to production. |
| `GITA_APP_PASSWORD` | Local Compose database initializer | Password for the Compose `gita_app` runtime role. Required by the local `db` service. | Secret. Must be distinct from `POSTGRES_PASSWORD`. Production app credentials are configured separately. |
| `HEALTHCHECK_URL` | API container healthcheck | Optional override for the readiness URL. Defaults to `http://127.0.0.1:8080/api/v1/ready` inside the container. | Not a secret. Use only for container-local health checks. |
| `TEST_DATABASE_URL` | Local/CI tests only | Enables the opt-in PostgreSQL integration test in `backend/internal/store/postgres_integration_test.go`. | Test credential. Point only at a fresh, disposable database; the test applies migrations and may create the test-only `gita_app` role when permitted, and migration 008 creates/configures the no-login `gita_community_audit` and `gita_editorial_audit` roles. Never point it at production. |

## Local Compose variables

`docker-compose.yml` supplies `POSTGRES_DB=gita`, `POSTGRES_USER=gita_migrator`, and the API/migrator connection URLs. The bootstrap script also creates the no-login `gita_community_audit` and `gita_editorial_audit` roles; neither has a password or an application-facing connection string. Copy `.env.example` to `.env` for local use and configure distinct database passwords. The Compose API service receives SMTP/Google/community/admin variables; the web service receives `API_INTERNAL_URL` and, only when enabling the Amplify bridge, the shared bridge signing secret. Configure the matching Amplify issuer only on the Go API.

The root web Dockerfile runs the Vite development server and is for local Compose only. Production frontend deployment is the Cloudflare Worker build. Do not use Compose passwords or local HTTP cookie settings in production.

## Cloudflare Worker variables/secrets

- **Variable:** `API_INTERNAL_URL` (API HTTPS origin).
- **Secret:** `EDITORIAL_SESSION_SECRET` (only if editorial sessions are enabled).
- **Secret:** `COMMUNITY_IDENTITY_BRIDGE_SECRET` (only if the Amplify-to-Go bridge is enabled; configure the exact same value on the Go API).
- **Build-time public value:** `PUBLIC_SITE_URL` (canonical site origin).
- **Go API variable:** `COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER` (exact Amplify backend origin pinned by the Go verifier).

The Worker does not need `COMMUNITY_AUTH_SECRET`, Google client secret, SMTP credentials, `ADMIN_API_TOKEN`, or PostgreSQL credentials. Those belong to the Go API/database environment. Configure secrets as runtime secrets, not public Worker variables.

## Validation rules

- The API advertises email magic-link sign-in only when the database, `PUBLIC_SITE_URL`, `COMMUNITY_AUTH_SECRET`, and a valid SMTP mailer are configured.
- Google sign-in additionally requires both Google credentials and an exact redirect URI.
- SMTP username and password must be set as a pair. Port 465 uses implicit TLS; other configured ports require STARTTLS. Magic-link delivery is synchronous and is not automatically retried; suggestion-status notifications use the database outbox worker.
- Community and editorial auth secrets must each contain at least 32 characters. The bridge signing secret must be at least 32 bytes and match between SvelteKit and Go; it is separate from both auth secrets.
- Production secrets were not inspected during this audit. Confirm presence and scope in the platform UI without printing their values into logs or chat.
