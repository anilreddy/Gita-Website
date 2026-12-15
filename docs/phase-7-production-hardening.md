# Phase 7 — Production Hardening & Launch Readiness

## Objective

Prepare the existing SvelteKit / Cloudflare frontend and Go / PostgreSQL content API for a controlled production launch. This phase improves repeatable validation, security defaults, container health reporting, operational procedures, and release governance. It does not publish unreviewed scripture or silently change the content approval model.

## Architecture and deployment boundary

- **Web:** SvelteKit with the Cloudflare adapter. Deploy as a Cloudflare Worker with static assets using the repository's `wrangler.jsonc`. The root Dockerfile is for the local Compose development server only; it is not a production Node server image.
- **API:** Go HTTP service, deployed separately as a container behind an HTTPS ingress or API gateway.
- **Database:** PostgreSQL, private to the API network. Do not expose the database port publicly.
- **Migrations:** run as a one-shot release job using the dedicated migrator database role; do not run migrations automatically from every API replica.
- **Secrets:** keep API credentials, database passwords, admin tokens, and editorial session secrets in the hosting platform's secret manager. Never commit production values or put server secrets in `PUBLIC_*` variables.
- **Content:** only the API's existing approved-publication queries may serve scripture. The 700-record Sanskrit extraction artifact remains unpublished and is not a release input.

The Cloudflare frontend requires a reachable HTTPS API origin. Configure `API_INTERNAL_URL` as a Worker variable where the runtime supports that binding, and use an authenticated/private network path where available. If the API is public, protect it with TLS, gateway/WAF controls, origin restrictions, and rate limits. CORS is not an authentication mechanism.

## Implemented in this phase

- GitHub Actions CI on pull requests and pushes to `main`: Svelte/TypeScript checks, frontend unit tests, production build, Playwright Chromium E2E, Go race tests, Go vet/build, dependency vulnerability checks, and container build smoke tests. The backend job provisions an ephemeral PostgreSQL 17 service for the opt-in migration/read-path integration test.
- Least-privilege workflow token permissions and concurrency cancellation.
- Weekly Dependabot updates for npm, Go modules, and GitHub Actions.
- Browser security response headers in SvelteKit, with HSTS emitted only for HTTPS requests. SvelteKit's configured CSP remains the source of script/style policy.
- API security headers extended with cross-origin isolation hints and no-referrer downgrade protection.
- A scratch-compatible API readiness probe binary and Docker Compose health checks for API and web.
- Patched Go dependency versions for Chi, pgx, and x/text, plus the Go 1.26 toolchain required for the security fixes surfaced by govulncheck.
- This release and operations runbook.

## Required production configuration

### Web Worker

Set:
- `API_INTERNAL_URL`: HTTPS API origin.
- `EDITORIAL_SESSION_SECRET`: random secret with at least 32 characters, only if the editorial desk is enabled.
- `PUBLIC_SITE_URL`: canonical HTTPS site origin at build time.

Do not set `ADMIN_API_TOKEN` in the browser or a `PUBLIC_*` variable. The Go API's admin token belongs only in the API secret store.

### Go API

Set:
- `HTTP_ADDR=:8080`
- `DATABASE_URL`: TLS-enabled PostgreSQL connection string using the least-privileged application role.
- `ALLOWED_ORIGINS`: exact canonical web origin(s), comma-separated; never use `*` for production.
- `ADMIN_API_TOKEN`: optional strong secret only when protected scripture administration endpoints are intentionally enabled.

Use a managed PostgreSQL service with private networking, automated backups, encryption at rest, and point-in-time recovery. Require TLS for database connections in production (for example, `sslmode=verify-full` with the provider's CA configuration).

### PostgreSQL and migration role

- The API runtime must use the restricted application role, not the migrator or owner role.
- Run migrations as a separate release step and retain migration logs.
- Back up before schema-changing releases.
- Test restore procedures against an isolated database before launch and periodically thereafter.

## Security controls and operational requirements

| Area | Required control |
|---|---|
| Transport | HTTPS only at the edge and API ingress; redirect HTTP to HTTPS |
| Browser | CSP, HSTS on HTTPS, nosniff, frame denial, restrictive Permissions-Policy |
| API | exact CORS allowlist, bounded request size/time, security headers, structured request logs |
| Authentication | protect editorial/admin routes with server-side credentials; never rely on CORS |
| Secrets | platform secret manager, rotation procedure, no secrets in logs or client bundles |
| Database | private networking, least privilege, TLS, backups, point-in-time recovery |
| Abuse | configure gateway/WAF rate limits for public reads and stricter limits for admin routes |
| Supply chain | CI dependency scans, Dependabot, reviewed lockfile changes |
| Recovery | documented restore drill, rollback plan, migration compatibility review |
| Privacy | collect only necessary operational telemetry; do not send private bookmarks/notes to the API |

The application does not claim a formal penetration test, independent security certification, or regulatory compliance. Arrange an external security review before handling sensitive user data or opening privileged editorial access broadly.

## CI and local verification

Run before requesting review:

```sh
npm ci
npm run check
npm test
npm run build
npm run test:e2e

cd backend
go test -race ./...
go vet ./...
go build ./cmd/api ./cmd/migrate ./cmd/scripture-import ./cmd/healthcheck
```

CI additionally runs `npm audit --audit-level=high`, `govulncheck ./...`, and Docker image build smoke tests. The backend toolchain is Go 1.26.12; the CI job runs `go mod tidy` before testing and publishes the resulting module manifest as a short-lived artifact for lockfile review. A scanner result is a signal for triage, not proof that an application is secure. Do not suppress a finding without recording its impact, owner, and remediation/exception date.

## Release procedure

1. Merge only after all CI jobs pass and the PR has been reviewed.
2. Confirm the production secrets and exact allowed origins are configured in the target environments.
3. Verify database backup freshness and complete a restore drill for the target release window.
4. Apply backward-compatible migrations once using the migrator role.
5. Deploy the API; wait for `GET /api/v1/ready` to return HTTP 200.
6. Deploy the Cloudflare Worker and verify the canonical HTTPS origin.
7. Smoke-test localized home, chapter catalog, search, daily wisdom, offline shell, and the protected editorial sign-in flow where enabled.
8. Verify that unpublished scripture remains unavailable and that no legacy/unverified content fallback is exposed.
9. Check logs, error rates, latency, availability, and database connection saturation during the rollout.
10. Keep the previous frontend deployment available for rollback. For API rollback, use backward-compatible schema changes and a documented migration recovery plan.

## Launch acceptance checklist

- [ ] CI is green on the exact release commit.
- [ ] Production domain, DNS, TLS, and HTTPS redirect are verified.
- [ ] Cloudflare Worker variables and secrets are configured; no secret is exposed in client output.
- [ ] API ingress is HTTPS-only and database is not publicly reachable.
- [ ] Production CORS allowlist contains only required origins.
- [ ] API readiness and web health checks are healthy.
- [ ] Database backup and restore have been tested.
- [ ] Rate limiting/WAF policies are enabled at the edge.
- [ ] Monitoring and alert routing are configured by the operator.
- [ ] Rollback owner and release window are documented.
- [ ] Privacy notice and applicable legal review are complete.
- [ ] Accessibility and performance have been measured on the deployed site with agreed budgets.
- [ ] Scripture publication gates remain closed until rights, edition, Sanskrit, IAST, concordance, and translation reviews are formally approved.

## Explicitly not claimed complete

This repository change cannot configure the user's Cloudflare account, DNS, production API host, managed database, secrets, WAF, monitoring vendor, backup policy, or external security review. No production deployment, load test, penetration test, restore drill, or real-user performance measurement is claimed by a passing CI build. These require target infrastructure and authorized operators.
