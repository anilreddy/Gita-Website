# Phase 7.4 — Production Deployment, Live Integration & End-to-End Validation

## Decision

**Production readiness is NOT ESTABLISHED. Do not deploy or run a production migration on the evidence in this report.** This assessment performed repository review and isolated/local validation only. No production or staging service, database, backup, account, secret, personal authentication data, or deployment configuration was accessed or changed. No real email, OAuth callback, production migration, or deployment was performed.

The validation baseline is latest `main`, `6756a753039b9f298f26072952e012b1d821a146` (merged PR #45). PR #45's hosted CI run [49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283) passed Frontend, Go, dependency security, Browser E2E, container build smoke test, and Cloudflare Workers Builds. The Go workflow provisions an ephemeral PostgreSQL 17 service and sets `TEST_DATABASE_URL`; the Workers Builds result is a preview build, not a production deployment. The Phase 7.4 test/documentation commit `d9820aecfbd26357679ee6b6033742e0506a3618` is PR #46; hosted CI run [49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657) passed all six checks, including the new PostgreSQL-gated auth-link/session test. It is CI evidence only. PR #46's checks page is the authoritative status for later head changes.

## Status summary

| Area | Status | What is verified | What remains unverified / required |
|---|---|---|---|
| Migration 007 and tracking | **PARTIAL** | Source review confirms the 007 community schema, constraints, audit/outbox triggers, conditional `gita_app` grants, destructive down migration, and filename-based ledger. Migrations 001–008 passed the hosted PostgreSQL 17 base integration job; isolated PGlite probes are supplemental. | No target-schema/data review, staging upgrade rehearsal, verified backup, restore drill, runtime-role validation against a target, or production authorization. The runner stores filenames without checksums/drift detection. The 007 SQL itself is not rerunnable; 008 is forward-only and 007 down is destructive/incompatible with 008. |
| Google OAuth | **PARTIAL** | Source review plus local fake-provider tests exercise state cookie/digest, PKCE S256, callback/verifier use, verified-email rejection, session cookie properties, and replay rejection. | No Google project/client, consent configuration, real callback, or staging-account test. PostgreSQL account-linking/session test is opt-in and was skipped locally because `TEST_DATABASE_URL` was unset; require the Phase 7.4 hosted CI result and a real staging flow. |
| SMTP | **PARTIAL** | Source review covers TLS 1.2, implicit TLS on 465, STARTTLS on other ports, and authentication only after TLS. A local SMTP stub test confirms the client refuses plaintext when STARTTLS is absent and sends no authentication/message first. Magic-link handler test confirms neutral failure behavior and redacted logs. | No successful TLS handshake with a provider, staging sink delivery, bad-credential/provider-timeout test, bounce/complaint test, or real mail was exercised. Magic-link mail is synchronous and has **no automatic retry**. |
| Cloudflare Worker | **PARTIAL** | SvelteKit Cloudflare build and `wrangler deploy --dry-run` pass. The dry-run bundle is 949.02 KiB (206.39 KiB gzip); it lists only the `ASSETS` binding. Worker preview CI passed on the base. | `wrangler.jsonc` does not define production routes/custom domains, environments, `API_INTERNAL_URL`, or cache rules. No production account, origin routing, Worker variable, API reachability, cache behavior, health endpoint, alert, or rollback was inspected. A preview/dry-run is not deployment evidence. |
| Community sign-in | **PARTIAL** | Source and local mock tests cover email token hashing/expiry, neutral response, OAuth state/PKCE, secure session/CSRF cookie attributes, and replay handling. | No real staging Google or SMTP sign-in. The PostgreSQL test for magic-link single use, Google-to-verified-email linking, and session revocation was skipped locally and awaits hosted PR CI. |
| Suggestion submission | **PARTIAL** | Source review confirms same-origin/session/CSRF/rate-limit checks, owner-scoped reads/withdrawal, and DB validation requiring a currently published, verified, rights-cleared translation. | No staging account/database journey from sign-in through a persisted suggestion, cross-account denial, and owner withdrawal. No production fixture or rights-approved content was checked. |
| Moderation | **PARTIAL** | Source review confirms reviewer-role gates and transaction-time identity recheck. Existing handler test verifies acceptance returns `published: false` and does not publish canonical content. The same-origin proxy does not expose moderation routes. | No staging reviewer/publisher account flow, negative route test matrix, separate canonical editorial revision, or explicit publisher action was run end to end. |
| Notifications | **PARTIAL** | Source review confirms status notifications use a DB outbox, claim leasing, exponential backoff, and a 10-attempt stop. Local worker test confirms transient failure schedules retry without logging recipient/message details. | No PostgreSQL-backed outbox retry or provider delivery/receipt test, alert routing, or queue dashboard was exercised. Delivery is at-least-once. Magic-link messages are not in this outbox. |
| Security and privacy | **PARTIAL** | Source review and the base PostgreSQL CI test cover migration 008 role grants/search paths, public-read gates, request boundaries, and the acceptance/publication boundary. No production secrets or PII were accessed. | Actual ingress/forwarded-header trust, Worker/API settings, DB TLS/networking, privacy notice, retention policy, and production data isolation are unknown. Expired auth/rate-limit records and completed outbox rows have no automated purge in this revision. |
| Testing | **PARTIAL** | Local frontend checks/tests/build/audit/Worker dry-run and backend race tests/vet/build/tidy passed. Phase 7.4 PR #46 run [49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657) passed all six jobs on the code/documentation head, including PostgreSQL 17 integration and Browser E2E. | Local PostgreSQL integration tests explicitly skipped (`TEST_DATABASE_URL` unset); local Playwright could not launch because Chromium is absent. No authenticated browser journey or staging/live integrations. The PR checks page is authoritative for any later head changes. Repository-wide `gofmt -l` flags 10 pre-existing files; all Go files changed for this phase are formatted. |
| Observability | **PENDING** | `wrangler.jsonc` enables Worker observability; API uses structured request logging and request IDs. | No target dashboards, alert thresholds/owners, provider event alerts, log retention/redaction review, outbox backlog monitoring, or incident routing was inspected. |
| Documentation | **COMPLETE** | Deployment, migration, provider, recovery, smoke-test, and Phase 7.4 verification guidance was updated with the evidence boundary, known behavior, and operator steps. | Operators must attach target-specific evidence after authorized staging checks; repository documentation alone does not certify a release. |

## Validation record

### Local checks on the Phase 7.4 working tree

- `npm run check` — passed; Svelte diagnostics reported 0 errors and 0 warnings.
- `npm test` — passed; 15 Vitest files / 56 tests and 12 Node tests passed.
- `npm run build` — passed using the Cloudflare adapter.
- `npm audit --audit-level=high` — passed.
- `npx wrangler deploy --dry-run` — passed; reported only `ASSETS`, and did not deploy.
- `go test -race ./...` — passed with Go 1.26.6. The two PostgreSQL integration tests were skipped because `TEST_DATABASE_URL` was not set; they are not counted as local database passes.
- `go vet ./...`, production command builds, and `go mod tidy -diff` — passed; module files remained unchanged.
- `gofmt` on the four Go test files changed for Phase 7.4 — clean. A repository-wide `gofmt -l` reports these pre-existing files on the base tree: `backend/cmd/translation-draft-import/main.go`, `backend/internal/httpapi/security_headers_test.go`, `backend/internal/httpapi/scripture_governance.go`, `backend/internal/content/scripture_governance.go`, `backend/internal/content/translation_intake.go`, `backend/internal/store/scripture.go`, `backend/internal/store/scripture_governance.go`, `backend/internal/store/scripture_governance_test.go`, `backend/internal/draftintake/import.go`, and `backend/internal/draftintake/import_test.go`. They were not reformatted as unrelated changes.
- `git diff --check` — passed.

### Hosted CI baseline

PR #45's latest-main run [49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283) passed the six CI jobs. Phase 7.4 PR #46 run [49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657) passed Frontend, Go (with ephemeral PostgreSQL 17), dependency security, Browser E2E, container build smoke test, and Cloudflare Workers Builds on head `d9820aecfbd26357679ee6b6033742e0506a3618`. The Go test step passed with the PostgreSQL service configured, so the new DB-gated account-link/session integration test ran in CI. Workers Builds is a preview, not a production deployment. The browser suite still does not cover real providers or the authenticated editorial publication journey. These CI results do not cover real provider configuration, a target database, production deployment settings, or backup/restore.

### Not executed

- Any production or staging migration, data change, backup/restore, deployment, secret/settings change, or real email.
- Google Console configuration, real OAuth callback, provider account linking, or production/staging session test.
- Successful SMTP TLS/provider delivery, bounce/complaint handling, or persistent notification outbox retry/alerting.
- Cloudflare production hostname/routes/bindings/cache rules/API connectivity, health/readiness, rollback, or monitoring.
- Authenticated real-user browser workflow from sign-in through submission, moderation, and a separate publication action.
- Local PostgreSQL 17 integration (skipped), local Playwright browser assertions (Chromium unavailable), Compose startup, load/performance/failover, or restore drill.

## Required operator actions before any production decision

1. **Database owner:** rehearse 001–008 on a fresh disposable PostgreSQL 17 database and a sanitized recent target copy. Inspect row counts, locks, duration, schema state, role attributes/grants, triggers, and `schema_migrations`. The ledger has no checksums; compare actual schema and release files. Verify a backup/PITR point and a successful isolated restore drill before considering any production migration. Production migration remains prohibited without explicit authorization **and** a verified backup.
2. **Google OAuth owner:** create an isolated staging OAuth web client and test account. Confirm exact callback, consent, state cookie, PKCE S256, verified email, one-time callback/replay rejection, account linking, session/logout, and absence of editorial roles. Do not share client secrets or tokens.
3. **Mail owner:** use a staging sender and sink. Test STARTTLS/implicit TLS, authentication, successful delivery, provider timeouts/4xx, bounce handling, and status-notification outbox backoff/10-attempt alerts. Confirm magic-link delivery failure is neutral and currently does not retry. Decide whether this behavior is acceptable or whether a separate privacy-safe magic-link outbox is required before enabling email sign-in.
4. **Cloudflare/API owner:** validate staging host, custom domain/route, HTTPS, server-only `API_INTERNAL_URL`, canonical `PUBLIC_SITE_URL`, API reachability, cookies, redirects, security headers, cache exclusions, health/readiness, WAF/rate limits, trusted forwarded headers, observability, and a compatible rollback. Never put API/database/provider credentials in client-visible Worker bindings.
5. **Community/editorial owner:** use separate dedicated community, reviewer, and publisher test accounts. Test owner-only access, cross-account/anonymous/missing-CSRF/wrong-origin/stale-session denial, rate limits, withdrawal, reviewer actions, and notifications. Acceptance must remain `published: false`; prove the canonical translation stays unchanged until an independently authorized publisher uses the separate editorial workflow.
6. **Privacy/operations owner:** define retention and deletion policy for magic tokens, OAuth state, sessions, rate-limit buckets, notification rows, and append-only audit history. Configure backlog/failure alerts, log redaction, on-call ownership, incident response, and a rollback observation window.
7. Require fresh CI on the exact Phase 7.4 PR head, then collect staging evidence. Keep merge and deploy as separate, explicitly authorized actions; this assessment does not authorize either.

## Related runbooks

- [`PRODUCTION_DEPLOYMENT_GUIDE.md`](../docs/PRODUCTION_DEPLOYMENT_GUIDE.md)
- [`DATABASE_MIGRATION_GUIDE.md`](../DATABASE_MIGRATION_GUIDE.md)
- [`GOOGLE_OAUTH_SETUP.md`](../GOOGLE_OAUTH_SETUP.md)
- [`SMTP_CONFIGURATION.md`](../SMTP_CONFIGURATION.md)
- [`PRODUCTION_SMOKE_TESTS.md`](../PRODUCTION_SMOKE_TESTS.md)
- [`ROLLBACK_AND_RECOVERY.md`](../ROLLBACK_AND_RECOVERY.md)
- [`SECURITY_AND_RBAC.md`](../SECURITY_AND_RBAC.md)
