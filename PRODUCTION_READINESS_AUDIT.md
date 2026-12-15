# Production Readiness Audit

**Audit date:** 2026-12-14 (UTC)

**Target:** `main` as synchronized to `8d653dd` before this audit patch; remediation is on the active Arena branch.

**Production decision: NOT READY FOR PRODUCTION**

This is a repository and isolated-build audit, not a production certification. No production secrets were read, displayed, or changed. No production database, Cloudflare account, DNS, Google OAuth client, SMTP provider, or live deployment was accessed. No migration or email was run against a live service.

## Executive summary

The repository has a clear web/API/database boundary, a Cloudflare Worker build, a Go/Chi API, PostgreSQL migrations, server-side editorial sessions, and distinct community identities. Public content reads are built around published-workflow, verified-text, and approved-rights joins. The community UI and API keep a contribution separate from canonical content; moderation acceptance is explicitly not publication.

Three repository-level gaps were remediated in this branch:

1. Migration `008_community_privilege_hardening.up.sql` revokes direct runtime inserts into append-only community history and the notification outbox. The community audit trigger runs as `SECURITY DEFINER` owned by a dedicated `NOLOGIN` role with only `INSERT` on those two tables; it uses a catalog-only search path and schema-qualified table names. Legacy scripture/editorial definer functions use a separate `gita_editorial_audit` role with bounded read, revision/audit insert, sequence, and row-locking privileges. `gita_app` receives only the community write columns used by the API/notification worker and no direct function execution on trigger helpers.
2. Several pre-existing `SECURITY DEFINER` functions and the community suggestion validator did not list `pg_temp` explicitly, so a session temporary object could shadow a public relation. Migration 008 puts `pg_temp` last in their search paths, revokes trigger-only helper execution from `PUBLIC` and the runtime role (blocking caller-created temp triggers), revokes `CREATE` on `public`, and rejects unsafe schema ownership, role attributes, and memberships.
3. The manual Sanskrit-corpus workflow now uses Go `1.26.12`, matching `backend/go.mod` and the main CI workflow; its previous `1.23` setting was below the module's `go 1.26.0` requirement.

The backend CI job now provisions an ephemeral PostgreSQL 17 service and sets `TEST_DATABASE_URL`, so the migration, function-path, privilege, and public-read integration assertions will run in CI. A new handler test asserts accepted community suggestions return `published: false`. These workflow changes have **not** yet been observed in a hosted GitHub Actions run.

The most important blockers are still external or environment-limited: actual PostgreSQL integration was not run locally, Playwright could not launch because Chromium is absent, real OAuth and SMTP integrations were not exercised, and production Cloudflare/API/database/security/backup/monitoring settings are unknown. Migration 008 has not been applied to any production database. Expired authentication/rate-limit rows have no automated retention purge in this revision; establish and test a retention job before sustained community traffic.

## Audit status table

Status values in this table are limited to `PASS`, `FAIL`, `BLOCKED`, `NOT VERIFIED`, and `NOT APPLICABLE`.

| Area | Status | Evidence and limit |
|---|---|---|
| Frontend type/Svelte diagnostics | PASS | `npm run check` completed with 0 errors and 0 warnings. |
| Frontend unit and script tests | PASS | `npm test`: 15 Vitest files / 56 tests passed, then 12 Node tests passed. |
| Production frontend build | PASS | `npm run build` succeeded with the Cloudflare adapter. |
| Cloudflare Worker bundle validation | PASS | `npx wrangler deploy --dry-run` succeeded; it did not deploy. Upload bundle was approximately 949 KiB before gzip. |
| npm dependency audit | PASS | `npm audit --audit-level=high` reported 0 vulnerabilities at high or critical severity. |
| Go race/unit suite | PASS | `go test -race ./...` passed with a temporary Go 1.26.6 toolchain. The PostgreSQL integration test skipped because `TEST_DATABASE_URL` was unset. |
| Go vet and command builds | PASS | `go vet ./...` and `go build ./cmd/api ./cmd/migrate ./cmd/scripture-import ./cmd/healthcheck` passed with Go 1.26.6. |
| Go module tidy check | PASS | `go mod tidy -diff` completed with Go 1.26.6; `backend/go.mod` and `backend/go.sum` were unchanged. |
| Go dependency vulnerability scan | NOT VERIFIED | The hosted `govulncheck` workflow was not run in this workspace. |
| Migration SQL chain 001–008 | PASS | All `*.up.sql` files executed in isolated PGlite; the 007 teardown script also passed. PGlite verified migration 008's restricted roles, function owners/search paths, bounded grants, public-schema ACL changes, and app-role denials. This is not a substitute for PostgreSQL 17. |
| Migration 008 runtime grants | PASS | PGlite confirmed restricted `gita_app` cannot insert event/outbox rows, update protected account/outbox identity columns, execute trigger-only helpers, own/create in `public`, or hold role memberships; it can update the required notification claim/profile fields and execute the revision helper. The community audit role has only the two required target-table `INSERT` grants; the editorial audit role has bounded content reads, revision/audit inserts, required sequence use and row-locking privilege, with no inherited memberships. |
| Community audit trigger behavior | PASS | PGlite transaction probe fired the `SECURITY DEFINER` trigger for a suggestion insert and status change; it wrote two append-only events and one notification outbox row using the insert-only community audit role, without `SELECT` grants. PostgreSQL 17 execution remains pending. |
| Editorial/source audit trigger behavior | PASS | PGlite transaction probe called the revision helper and fired legacy editorial/source/edition/import audit triggers; it wrote two revisions and one audit row in each expected audit table. A separate savepoint probe confirmed unpublished suggestion targets are rejected with the expected validator-trigger message. PostgreSQL 17 execution remains pending. |
| SECURITY DEFINER temporary-object isolation | PASS | Reviewed PostgreSQL's implicit `pg_temp` lookup behavior and verified via isolated SQL that temp schemas precede unlisted schemas. Migration 008 sets `pg_temp` last for ten pre-existing definer functions and the community validator, revokes PUBLIC/app execution on trigger-only helpers, and keeps the new community audit function on a catalog-only path with schema-qualified writes. Config/ACLs and probe behavior were checked in PGlite; PostgreSQL 17 execution remains pending. |
| Real PostgreSQL migration/read-path integration | BLOCKED | No local PostgreSQL server/client or container runtime is installed. The CI service was added but its hosted run is pending. |
| Public SQL publication and rights gates | PASS | Reviewed public verse, translation, wisdom, search, manifest, and daily-wisdom queries. They require published workflow/status and verified/approved provenance where applicable. Wisdom discovery search checks `ContentPublished`; taxonomy placeholders have no draft body/source and are excluded from search. Current repository seeds do not publish verse text. |
| Public-content privacy against a live/real database | NOT VERIFIED | The code gates and new unpublished-wisdom search assertions were reviewed, and the integration test is wired into CI, but it was not run against PostgreSQL in this workspace. |
| Backend community/editorial RBAC | PASS | Static review confirms hashed editorial-key lookup, active-user/current-role checks, owner-scoped community suggestion reads, reviewer-gated moderation, transaction-time role rechecks for mutations, and separate publisher gates. Complete negative route coverage is still outstanding. |
| Community-to-editorial API publication boundary | PASS | A new handler test confirms acceptance returns `published: false` and the explicit follow-up message. Database trigger behavior was schema-executed in PGlite, not PostgreSQL. |
| Full authenticated contributor-to-editorial journey in a browser | NOT VERIFIED | No end-to-end test currently exercises real Google/email sign-in, database persistence, moderation, and a separate publisher action. The current browser suite covers public/community discovery, not a live authenticated workflow. |
| Browser E2E suite | BLOCKED | `npm run test:e2e` was invoked, but all 13 browser cases could not launch: the configured Playwright Chromium headless executable is not installed. No browser assertion ran. |
| Google OAuth configuration and live callback | BLOCKED | Code uses state, a scoped HttpOnly cookie, PKCE S256, code exchange, and verified Google userinfo. No Google project/client/secret was inspected or exercised. |
| SMTP TLS, authentication, and deliverability | BLOCKED | Unit tests and code inspection cover TLS modes and validation. No SMTP provider or staging sink was configured or contacted. No email was sent. |
| Cloudflare production Worker/domain/secrets | BLOCKED | Worker bundle dry-run passed. Cloudflare account, custom domain, DNS, secrets, variables, routes, and API reachability were not inspected or changed. |
| API ingress, CORS, trusted forwarding, and PostgreSQL TLS/networking | BLOCKED | Required controls are documented, but the actual ingress, proxy trust boundary, managed database, and TLS settings are outside this checkout. |
| Production migration 008 applied | BLOCKED | No production or staging database was accessed. An administrator must back up, review, and apply it as a one-shot migration. |
| Docker/Compose image validation | BLOCKED | Docker and Podman are unavailable locally. The root web Dockerfile is documented as a local development image, not a production image. |
| GitHub Actions hosted run after CI changes | NOT VERIFIED | The workflow now includes a PostgreSQL 17 service and corrected Go toolchain, but no GitHub Actions run was triggered or observed during this audit. |
| Load, latency, backup/restore, failover, and disaster recovery | NOT VERIFIED | No production-like environment, dataset, agreed SLO, backup, restore drill, or load test was available. |
| Production secret handling in this audit | PASS | No production secret values were retrieved or emitted. Production-secret presence cannot be inferred from this repository. |
| Production/operations documentation | PASS | All requested audit, deployment, environment, OAuth, SMTP, migration, contribution, RBAC, smoke-test, and rollback guides are present; local Markdown links were checked. |
| Live deployment or production data changes | NOT APPLICABLE | No production deployment, migration, email, DNS, OAuth change, or environment change was attempted, per instruction. |

## Architecture and deployment findings

- **Web:** SvelteKit/Svelte, Cloudflare adapter, static assets, six locales (`en`, `te`, `hi`, `kn`, `ta`, `ml`). The web server proxy uses relative browser URLs and a server-only `API_INTERNAL_URL` binding. Editorial requests are made from the server, not the browser.
- **API:** Go 1.26 module, Chi router, pgx pool, bounded request sizes/timeouts, JSON request logging, API security headers, readiness and liveness endpoints.
- **Database:** PostgreSQL migrations are embedded and applied in filename order. Each migration is run in a transaction under advisory lock `728140621`; `schema_migrations` stores filenames, not checksums. Migration 002 changes older published-adjacent rows back to review; 003/005 reshape editorial content and reset unreviewed discovery copy. These changes require a backup and a staging upgrade rehearsal. Migration 008 is forward-only; it narrows community runtime writes, revokes `public` schema creation from `PUBLIC`/`gita_app`, and fixes temporary-object lookup ordering for definer/validation functions.
- **Deployment split:** `wrangler.jsonc` configures the Worker and its static asset binding, not the Go API or PostgreSQL. `docker-compose.yml` is the local stack. The root `Dockerfile` starts `npm run dev` with `NODE_ENV=development`, as the README states; it must not be treated as a production web image.
- **Database roles:** Compose uses a migrator, `gita_app` runtime role, and separate no-login `gita_community_audit` and `gita_editorial_audit` definer roles. The community role receives only event/outbox `INSERT`; the editorial role has bounded read/revision/audit/sequence/row-lock privileges for legacy definer functions. Neither audit role may inherit other roles or be granted to the app; `gita_app` must not own/create in `public`. Non-Compose deployments must reproduce these boundaries and must not run the API as a schema owner.

## Security and workflow observations

### Public reading and content privacy

Public verse reads require a published scripture publication, a validated import run, a verified revision and edition, and approved source rights. Translation reads also require the editorial item and translation to be published/reviewed/verified, with license/source checks. Wisdom content/detail/search adds its own published editorial item, review, rights, and canonical-reference checks. The public wisdom API may return taxonomy placeholders, but it does not attach unpublished editorial body/source data; `searchWisdomDiscovery` emits a result only when `ContentPublished` is true. The integration test now checks draft fields are absent and the placeholder title is excluded from discovery search. The community comparison endpoint first requires a public canonical verse and then queries public translations. Current project documentation and migration tests state that no verse among the 700 references is verified/published in the seeded application.

This supports the intended privacy boundary at source level; it does not prove the external production database contains only expected rows. The backend PostgreSQL integration test should be required on the exact release commit.

### Contribution and editorial review

Community identities are stored separately from editorial users, roles, and API keys. Mutations require an origin check, session, CSRF token, and database-backed rate limit. Suggestions are tied to a currently public translation, have owner-scoped retrieval/withdrawal, a unique open-suggestion constraint, and a trigger-validated status history. Editorial queue/moderation requires an active editorial key and reviewer role, with a transaction-level identity recheck. `accepted` means editorial follow-up only; it does not copy text into canonical content or publish it.

Language-review roles are global role assignments in the current schema, not language-scoped entitlements. If reviewers must be restricted to particular locales, extend and test that policy before broader editorial access.

### Migration 007 privilege finding

Migration 007 originally granted the runtime role direct `INSERT` into `community_translation_suggestion_events` and `INSERT`/`UPDATE` on `community_notification_outbox`. That meant an application DB credential could forge append-only history or enqueue arbitrary notifications, even though the API handlers did not expose those writes. Migration 008 moves event/outbox creation behind the audited trigger and narrows the API's write columns. The community trigger is now owned by a dedicated no-login role with only `INSERT` on those tables; the function uses schema-qualified writes and a catalog-only search path. It generates event UUIDs before insertion so the definer needs no `SELECT` privilege for `RETURNING`. A second no-login role now owns legacy scripture/editorial definer functions, with only the bounded reads, revision/audit writes, sequence use and content-ID row-lock privilege those functions require. The review also found that pre-existing `SECURITY DEFINER` functions omitted `pg_temp` from their configured paths, allowing a temp relation to be found before `public`; migration 008 puts it last and removes `PUBLIC`/app schema-creation rights. PGlite confirms the grants, function configuration, and community/editorial trigger writes; PostgreSQL 17 execution and production rollout remain pending.

### Proxy/rate-limit trust

The API's `middleware.RealIP` and community IP rate limits consume forwarding information. The ingress must strip client-supplied `X-Forwarded-For`/`X-Real-IP` and set a trusted value. The same-origin SvelteKit proxy overwrites `X-Forwarded-For` with its runtime client address; a directly reachable API or a misconfigured gateway could allow spoofed IPs and rate-limit evasion. CORS is not authentication.

### Retention, performance, and reliability

- Expired magic-link tokens, OAuth states, revoked/expired sessions, rate-limit buckets, sent notification outbox rows, and append-only suggestion events need an explicit retention policy. This revision has no automated purge worker. Do not delete suggestion events or user submissions without a documented retention/appeal policy; design and test cleanup for only expired authentication/rate-limit artifacts.
- The API pool is capped at 12 connections per replica. Size the database against replica count and reserve capacity for migrations/operations.
- Search uses bounded result counts but includes substring `ILIKE` queries. Current corpus size is small; query plans and latency under a representative dataset are not measured.
- Readiness checks database connectivity, not migration-version completeness. Release automation must apply migrations successfully before API rollout.
- Notification delivery is outbox-based with retries, but SMTP is at-least-once: a mail accepted by the provider followed by a failed receipt update may be sent again. Monitor retries and dead-letter/attempt counts.

## Executed versus unexecuted validation

### Executed

- `npm run check`
- `npm test`
- `npm run build`
- `npm audit --audit-level=high`
- `npx wrangler deploy --dry-run`
- `go test -race ./...`, `go vet ./...`, and Go command builds (Go 1.26.6; `TEST_DATABASE_URL` absent, so PostgreSQL integration skipped)
- `go mod tidy -diff` (Go 1.26.6; passed with no `go.mod`/`go.sum` changes)
- PGlite isolated migrations 001–008, community and editorial/source audit trigger probes, unpublished-target rejection, privilege/search-path assertions, and the 007 teardown script
- Static source review of public SQL gates, OAuth/SMTP code paths, RBAC checks, CI and deployment configuration

### Not executed or blocked

- Real PostgreSQL 17 integration and role execution
- Playwright E2E: Chromium binary absent; no browser assertions ran
- GitHub Actions hosted CI after its workflow changes
- Docker image build/Compose startup
- Google OAuth callback, SMTP delivery, production CORS/proxy behavior, live Worker/API connectivity
- Production migration, backup/restore, failover, load, penetration, accessibility, or performance testing

## Required external actions before reconsidering production

1. Run the updated GitHub Actions workflow on this exact branch/release candidate; confirm the PostgreSQL integration test actually executes rather than skips.
2. In a disposable PostgreSQL 17 database, rehearse migrations 001–008 from a fresh database and from a copy of the current production schema. Confirm the migration principal can alter existing trigger functions, revoke schema `CREATE` from `PUBLIC`, provision/configure `gita_community_audit` and `gita_editorial_audit`, and transfer function ownership (including authorized membership if required); review row counts, locks, migration duration, search paths, and both runtime/definer grants before applying.
3. Configure the Cloudflare Worker domain, build-time canonical `PUBLIC_SITE_URL`, server-side `API_INTERNAL_URL`, and `EDITORIAL_SESSION_SECRET` only if the desk is enabled. Keep API credentials and community secrets out of Worker client-visible bindings.
4. Configure an HTTPS-only API ingress, private TLS PostgreSQL, least-privileged app role, exact `ALLOWED_ORIGINS`, `COMMUNITY_COOKIE_SECURE=true`, WAF/rate controls, and a gateway that overwrites forwarding headers.
5. Create the Google OAuth web client with the exact callback `https://<canonical-site>/api/v1/community/auth/google/callback`; configure client ID/secret only on the Go API and verify the callback using a staging account.
6. Configure SMTP host/port/from and optional paired credentials on the Go API. Test only with a staging sink or designated test mailbox; never send audit mail to real users.
7. Provision separate editorial users/roles/API keys out of band. Verify reviewer/publisher separation with non-production test accounts and keep the credentials in a secret manager.
8. Establish database backup/PITR and complete a restore drill before schema rollout. Define privacy retention for community tokens, sessions, rate buckets, notification records, and audit events.
9. Run browser E2E with the pinned Playwright Chromium in CI and run a staging smoke test for each locale, public read, sign-in, contribution, moderation, and separate publication path.
10. Set performance/availability budgets, load test a representative database, review query plans and connection saturation, and configure monitored alerts/rollback ownership.
11. Complete legal/privacy/accessibility review and external security review appropriate to the data and editorial exposure.

The production decision remains **NOT READY FOR PRODUCTION** until the blocked/not-verified controls above have evidence from the target environment and the branch has a green hosted CI run.
