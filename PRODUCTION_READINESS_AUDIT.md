# Production Readiness Audit

**Phase 7.4 assessment baseline:** `6756a753039b9f298f26072952e012b1d821a146` (historical baseline, including merged PR #45). Phase 7.5 evidence for merged PR #48 and the later `main` documentation commits is recorded below.

**Production decision: NOT READY FOR PRODUCTION**

This is a repository, isolated-test, and hosted-CI assessment—not a production certification. No production secrets were read, displayed, or changed. No production or staging database, Cloudflare account, DNS, Google OAuth client, SMTP provider, or live deployment was accessed. No migration, email, or deployment was run against a live service.

## Phase 7.5 evidence update

- PR #48, “Enable community corrections for provisional Gita verses,” merged into `main` at merge commit `04c824b57b92c655308b612e6bcc565070497b74`. Its post-merge hosted CI run [49548372860](https://github.com/anilreddy/Gita-Website/actions/runs/49548372860) passed all five jobs: Frontend checks, Go checks (including the PostgreSQL 17 migration/integration suite), dependency security checks, Browser E2E, and container build smoke test.
- Migration `009_provisional_community_suggestions.up.sql` adds the provisional verse target path. Provisional reader drafts remain clearly labelled AI-assisted/unverified and are not published through the verified published-content API. Community suggestions remain proposals; reviewer acceptance is not publication.
- Documentation was updated after merge to describe the reader, contribution, migration, and smoke-test behavior. Those documentation commits are on `main` after the PR merge.
- The Cloudflare bot reported a PR preview deployment, not a production deployment. The repository CI workflow runs `wrangler deploy --dry-run`; it does not itself deploy the production Worker. No Cloudflare account, custom domain, production Worker deployment, production API, database, OAuth, or SMTP settings were inspected. No production migration or real-user workflow was executed.
- Production readiness therefore remains **NOT READY FOR PRODUCTION** until an authorized operator completes the staging rehearsal, migration 009 upgrade and privilege checks, end-to-end staging contribution/moderation checks, provider verification, backup/restore and rollback checks, and explicitly approved production release.

## Phase 7.4 evidence update

- The hosted CI run for PR #45 passed all six checks—Frontend, Go, dependency security, Browser E2E, container build smoke test, and Cloudflare Workers Builds: [run 49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283). Its backend workflow provisions PostgreSQL 17 and sets `TEST_DATABASE_URL`; this is hosted CI evidence, not staging or production evidence. The Workers Builds check was a preview build, not a production deployment.
- Phase 7.4 PR #46's test/documentation commit `d9820aecfbd26357679ee6b6033742e0506a3618` passed all six checks in [run 49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657), including the PostgreSQL 17 Go job and new DB-gated auth-link/session integration test. The Workers Builds result was a PR preview build. This remains CI evidence only; check the PR for the status of any later head.
- The local browser run previously could not launch because Chromium was absent; the hosted Browser E2E check passed. The existing browser suite covers public/community discovery, not an authenticated provider-to-moderation-to-publication journey.
- Migration 007/008 and the Community/OAuth/SMTP/Worker paths have received source review. Existing local PGlite probes are supplemental only; they are not PostgreSQL evidence. No target database schema, data, roles, backup, or migration state was inspected.
- OAuth and SMTP provider behavior, production Cloudflare routing/bindings/cache/headers, real-user privacy boundaries, backup/restore, alert routing, and rollback remain unverified. The source has no automated retention purge for expired auth/rate-limit artifacts or delivered outbox rows.

The detailed findings below include the original Phase 7.3 audit evidence and are superseded where they conflict with this Phase 7.4 update or the linked hosted run. The per-area status table and operator checklist are in [`docs/phase-7-4-production-deployment-validation.md`](docs/phase-7-4-production-deployment-validation.md).

## Executive summary

The repository has a clear web/API/database boundary, a Cloudflare Worker build, a Go/Chi API, PostgreSQL migrations, server-side editorial sessions, and distinct community identities. Public content reads are built around published-workflow, verified-text, and approved-rights joins. The community UI and API keep a contribution separate from canonical content; moderation acceptance is explicitly not publication.

Three repository-level gaps were remediated in this branch:

1. Migration `008_community_privilege_hardening.up.sql` revokes direct runtime inserts into append-only community history and the notification outbox. The community audit trigger runs as `SECURITY DEFINER` owned by a dedicated `NOLOGIN` role with only `INSERT` on those two tables; it uses a catalog-only search path and schema-qualified table names. Legacy scripture/editorial definer functions use a separate `gita_editorial_audit` role with bounded read, revision/audit insert, sequence, and row-locking privileges. `gita_app` receives only the community write columns used by the API/notification worker and no direct function execution on trigger helpers.
2. Several pre-existing `SECURITY DEFINER` functions and the community suggestion validator did not list `pg_temp` explicitly, so a session temporary object could shadow a public relation. Migration 008 puts `pg_temp` last in their search paths, revokes trigger-only helper execution from `PUBLIC` and the runtime role (blocking caller-created temp triggers), revokes `CREATE` on `public`, and rejects unsafe schema ownership, role attributes, and memberships.
3. The manual Sanskrit-corpus workflow now uses Go `1.26.12`, matching `backend/go.mod` and the main CI workflow; its previous `1.23` setting was below the module's `go 1.26.0` requirement.

The backend CI job provisions an ephemeral PostgreSQL 17 service and sets `TEST_DATABASE_URL`. Those migration, function-path, privilege, and public-read integration assertions passed in base run 49524463283. Phase 7.4 adds provider/session/outbox tests; they passed in PR #46 run 49531053657, including the PostgreSQL-gated linking/session test. The PR page is authoritative for any later head changes. The prior `published: false` handler test remains in the green base run.

The most important blockers are external or environment-limited: no staging or production database, OAuth project, SMTP sink/provider, Cloudflare account, backup/restore system, or monitoring configuration was accessed. Local Playwright could not launch because Chromium is absent, although the hosted Browser E2E check passed. The authenticated contributor-to-editorial browser journey has not been exercised. Migration 008 has not been applied to a target database. Expired authentication/rate-limit rows and delivered outbox records have no automated retention purge in this revision; define and test a policy before sustained community traffic.

## Audit status table

Status values in this table are limited to `PASS`, `FAIL`, `BLOCKED`, `NOT VERIFIED`, and `NOT APPLICABLE`.

| Area | Status | Evidence and limit |
|---|---|---|
| Frontend type/Svelte diagnostics | PASS | `npm run check` completed with 0 errors and 0 warnings. |
| Frontend unit and script tests | PASS | `npm test`: 15 Vitest files / 56 tests passed, then 12 Node tests passed. |
| Production frontend build | PASS | `npm run build` succeeded with the Cloudflare adapter. |
| Cloudflare Worker bundle validation | PASS | `npx wrangler deploy --dry-run` succeeded; it did not deploy. Upload bundle was approximately 949 KiB before gzip. |
| npm dependency audit | PASS | `npm audit --audit-level=high` reported 0 vulnerabilities at high or critical severity. |
| Go race/unit suite | PASS (unit/mock); PostgreSQL tests SKIPPED locally | `go test -race ./...` passed with Go 1.26.6, including Phase 7.4 OAuth, magic-link, SMTP fail-closed, and notification retry unit tests. Both PostgreSQL integration tests explicitly skipped because `TEST_DATABASE_URL` was unset; this is not local database evidence. |
| Go vet and command builds | PASS | `go vet ./...` and `go build ./cmd/api ./cmd/migrate ./cmd/scripture-import ./cmd/healthcheck` passed with Go 1.26.6. |
| Go module tidy check | PASS | `go mod tidy -diff` completed with Go 1.26.6; `backend/go.mod` and `backend/go.sum` were unchanged. |
| Go dependency vulnerability scan | PASS (hosted CI) | The Dependency security check passed in run 49524463283, including the workflow's `govulncheck ./...`; this is a time-bounded code/dependency scan, not a security certification. |
| Migration SQL chain 001–008 | PASS (isolated/CI) | All `*.up.sql` files were executed in isolated PGlite, and the 007 teardown script also passed. The hosted Go job then ran with an ephemeral PostgreSQL 17 service and `TEST_DATABASE_URL` and passed in run 49524463283. PGlite probes remain supplemental; neither result is a staging/production upgrade rehearsal. |
| Migration 008 runtime grants | PASS (hosted PostgreSQL 17 CI + PGlite) | The hosted PostgreSQL integration test asserts the restricted `gita_app` cannot insert event/outbox rows, update protected account/outbox identity columns, execute trigger-only helpers, own/create in `public`, or hold role memberships; it can update required notification claim/profile fields and execute the revision helper. Isolated PGlite probes further inspect community/editorial audit-role grants. No target database roles were inspected. |
| Community audit trigger behavior | PASS (hosted PostgreSQL 17 CI + PGlite) | The PostgreSQL integration test exercises the audit trigger and role assertions in the ephemeral CI database; PGlite probes additionally showed event/outbox writes through the insert-only definer role without `SELECT` grants. Staging/production trigger behavior remains unverified. |
| Editorial/source audit trigger behavior | PASS (hosted PostgreSQL 17 CI + PGlite) | The hosted integration test checks the editorial definer ownership/grants and exercises the legacy trigger/revision paths; supplemental PGlite probes confirmed expected audit writes and unpublished-target rejection. No target database was accessed. |
| SECURITY DEFINER temporary-object isolation | PASS (hosted PostgreSQL 17 CI + PGlite) | Migration 008 sets `pg_temp` last for ten pre-existing definer functions and the community validator, revokes PUBLIC/app execution on trigger-only helpers, and keeps the new community audit function on a catalog-only path with schema-qualified writes. The hosted integration test checks function paths and grants; isolated PGlite probes are supplemental. No target database was accessed. |
| PostgreSQL 17 migration/read-path and auth-link integration | PASS (hosted CI) | Base run [49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283) and Phase 7.4 run [49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657) passed the Go checks with ephemeral PostgreSQL 17 and `TEST_DATABASE_URL`, including the new magic-link/Google identity linking/session test. Local PostgreSQL integration tests skipped; no staging or production database was accessed. |
| Public SQL publication and rights gates | PASS | Reviewed public verse, translation, wisdom, search, manifest, and daily-wisdom queries. They require published workflow/status and verified/approved provenance where applicable. Wisdom discovery search checks `ContentPublished`; taxonomy placeholders have no draft body/source and are excluded from search. Current repository seeds do not publish verse text. |
| Public-content privacy against the hosted disposable CI database | PASS; target data NOT VERIFIED | The PostgreSQL 17 CI integration checks public reads, unpublished fixtures, and search privacy on an ephemeral database. No staging or production data was inspected; real-target privacy remains unverified. |
| Backend community/editorial RBAC | PASS | Static review confirms hashed editorial-key lookup, active-user/current-role checks, owner-scoped community suggestion reads, reviewer-gated moderation, transaction-time role rechecks for mutations, and separate publisher gates. Complete negative route coverage is still outstanding. |
| Community-to-editorial API publication boundary | PASS (handler test); full journey NOT VERIFIED | The handler unit test confirms acceptance returns `published: false` and states that canonical content remains unchanged. The hosted PostgreSQL job exercises migrations/privileges/audit triggers, but it does not submit a complete authenticated contribution and then perform a separate publisher action. |
| Full authenticated contributor-to-editorial journey in a browser | NOT VERIFIED | No end-to-end test currently exercises real Google/email sign-in, database persistence, moderation, and a separate publisher action. The current browser suite covers public/community discovery, not a live authenticated workflow. |
| Browser E2E suite | PASS (hosted CI); local run BLOCKED | Hosted Browser E2E passed in base run 49524463283 and Phase 7.4 run 49531053657. The local `npm run test:e2e` run could not launch because the configured Playwright Chromium executable was absent, so no local browser assertions ran. Current coverage does not include a real authenticated provider-to-publication journey. |
| Google OAuth configuration and live callback | PARTIAL (mock + PostgreSQL CI tests); live provider BLOCKED | New handler tests cover state digest/cookie, PKCE S256, callback/verifier use, verified-email rejection, session-cookie properties, and replay. The PostgreSQL account-linking/session test passed in PR #46 CI and was skipped locally without `TEST_DATABASE_URL`. No Google project/client configuration or real provider callback was inspected or exercised. |
| SMTP TLS, authentication, and deliverability | PARTIAL (local fail-closed test); provider BLOCKED | Source review covers TLS 1.2/STARTTLS and implicit TLS; the local SMTP stub test verifies the client refuses plaintext and sends no AUTH/message before STARTTLS. No successful TLS provider session, staging sink, email delivery, bounce, or persistent outbox retry was exercised. Magic-link sends are synchronous and have no retry; only status notifications use the outbox. |
| Notification retry path | PARTIAL (worker mock); persistent outbox/provider BLOCKED | The new worker unit test confirms a transient mailer failure schedules a retry without logging recipient/message details. PostgreSQL backoff/attempt behavior and actual SMTP delivery were not exercised in local staging; no outbox dashboards/alerts were inspected. |
| Cloudflare production Worker/domain/secrets | BLOCKED | Worker bundle dry-run passed. Cloudflare account, custom domain, DNS, secrets, variables, routes, and API reachability were not inspected or changed. |
| API ingress, CORS, trusted forwarding, and PostgreSQL TLS/networking | BLOCKED | Required controls are documented, but the actual ingress, proxy trust boundary, managed database, and TLS settings are outside this checkout. |
| Production migration 008 applied | BLOCKED | No production or staging database was accessed. An administrator must back up, review, and apply it as a one-shot migration. |
| Container image build smoke test | PASS (hosted CI); Compose runtime NOT VERIFIED | The hosted CI container-build job passed for web and API images in runs 49524463283 and 49531053657. Docker/Podman were unavailable locally and Compose startup was not tested. The root web Dockerfile remains a local development image, not a production Worker image. |
| GitHub Actions hosted run for the Phase 7.3 base | PASS | [Run 49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283) passed all six required checks on PR #45, whose changes were merged into `main` as `6756a753039b9f298f26072952e012b1d821a146`. The Workers Builds check was a preview build, not a live deployment. Require a fresh green run for the exact Phase 7.4 PR head. |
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

Migration 007 originally granted the runtime role direct `INSERT` into `community_translation_suggestion_events` and `INSERT`/`UPDATE` on `community_notification_outbox`. That meant an application DB credential could forge append-only history or enqueue arbitrary notifications, even though the API handlers did not expose those writes. Migration 008 moves event/outbox creation behind the audited trigger and narrows the API's write columns. The community trigger is now owned by a dedicated no-login role with only `INSERT` on those tables; the function uses schema-qualified writes and a catalog-only search path. It generates event UUIDs before insertion so the definer needs no `SELECT` privilege for `RETURNING`. A second no-login role now owns legacy scripture/editorial definer functions, with only the bounded reads, revision/audit writes, sequence use and content-ID row-lock privilege those functions require. The review also found that pre-existing `SECURITY DEFINER` functions omitted `pg_temp` from their configured paths, allowing a temp relation to be found before `public`; migration 008 puts it last and removes `PUBLIC`/app schema-creation rights. Isolated PGlite probes checked grants, function configuration, and community/editorial trigger writes. The PostgreSQL 17 integration suite subsequently passed in hosted CI on the Phase 7.3 base; a staging upgrade rehearsal and production rollout remain pending.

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
- `go test -race ./...`, `go vet ./...`, command builds and `go mod tidy -diff` (Go 1.26.6; the local integration test skipped because `TEST_DATABASE_URL` was unset)
- PGlite isolated migrations 001–008, community and editorial/source audit trigger probes, unpublished-target rejection, privilege/search-path assertions, and the 007 teardown script (supplemental, not PostgreSQL evidence)
- Hosted PR #45 CI run 49524463283: Frontend, Go with PostgreSQL 17, dependency security, Browser E2E, container build smoke test, and Cloudflare Workers Builds all passed; Workers was a preview build
- Static source review of public SQL gates, OAuth/SMTP code paths, RBAC checks, CI and deployment configuration

### Not executed or blocked

- Staging/production PostgreSQL upgrade rehearsal, data compatibility review, verified backup, and restore drill
- Local Playwright E2E: Chromium binary absent; the hosted Browser E2E suite passed but covers public/community discovery only
- Google OAuth with a real staging client/account; SMTP delivery to a provider sandbox/sink; authenticated browser-to-moderation-to-publication workflow
- Production CORS/proxy behavior, live Worker/API connectivity, Cloudflare routes/bindings/cache rules, alert routing, or rollback rehearsal
- Production migration, backup/restore, failover, load, penetration, accessibility, or performance testing

## Required external actions before reconsidering production

1. Require a green hosted GitHub Actions run on the exact Phase 7.4 PR head. The Phase 7.3 base run is green and uses an ephemeral PostgreSQL 17 service with `TEST_DATABASE_URL`; do not treat it as target-environment validation.
2. In a disposable PostgreSQL 17 database, rehearse migrations 001–008 from a fresh database and from a copy of the current production schema. Confirm the migration principal can alter existing trigger functions, revoke schema `CREATE` from `PUBLIC`, provision/configure `gita_community_audit` and `gita_editorial_audit`, and transfer function ownership (including authorized membership if required); review row counts, locks, migration duration, search paths, and both runtime/definer grants before applying.
3. Configure the Cloudflare Worker domain, build-time canonical `PUBLIC_SITE_URL`, server-side `API_INTERNAL_URL`, and `EDITORIAL_SESSION_SECRET` only if the desk is enabled. Keep API credentials and community secrets out of Worker client-visible bindings.
4. Configure an HTTPS-only API ingress, private TLS PostgreSQL, least-privileged app role, exact `ALLOWED_ORIGINS`, `COMMUNITY_COOKIE_SECURE=true`, WAF/rate controls, and a gateway that overwrites forwarding headers.
5. Create the Google OAuth web client with the exact callback `https://<canonical-site>/api/v1/community/auth/google/callback`; configure client ID/secret only on the Go API and verify the callback using a staging account.
6. Configure SMTP host/port/from and optional paired credentials on the Go API. Test only with a staging sink or designated test mailbox; never send audit mail to real users.
7. Provision separate editorial users/roles/API keys out of band. Verify reviewer/publisher separation with non-production test accounts and keep the credentials in a secret manager.
8. Establish database backup/PITR and complete a restore drill before schema rollout. Define privacy retention for community tokens, sessions, rate buckets, notification records, and audit events.
9. Require the pinned Chromium browser job to pass on the exact Phase 7.4 PR head, then run a separate staging smoke test for each locale, public read, sign-in, contribution, moderation, and separate publication path. The existing hosted browser job does not cover the authenticated provider-to-publication journey.
10. Set performance/availability budgets, load test a representative database, review query plans and connection saturation, and configure monitored alerts/rollback ownership.
11. Complete legal/privacy/accessibility review and external security review appropriate to the data and editorial exposure.

The production decision remains **NOT READY FOR PRODUCTION** until the blocked/not-verified controls above have evidence from the target environment and the branch has a green hosted CI run.
