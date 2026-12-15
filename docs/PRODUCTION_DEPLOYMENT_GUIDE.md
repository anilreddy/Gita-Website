# Production Deployment Guide

## Scope and decision

This guide targets the repository's Cloudflare Worker frontend, Go API service, and managed PostgreSQL database. It is a runbook for a controlled release, not evidence that a production environment is configured. Do not deploy until the release gate in [`PRODUCTION_READINESS_AUDIT.md`](../PRODUCTION_READINESS_AUDIT.md) is satisfied and an authorized operator approves the release.

**Current audit decision: NOT READY FOR PRODUCTION.** The Phase 7.3 base at `6756a753039b9f298f26072952e012b1d821a146` passed hosted CI ([49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283)). Phase 7.4 PR #46 test/documentation commit `d9820aecfbd26357679ee6b6033742e0506a3618` passed all six checks ([49531053657](https://github.com/anilreddy/Gita-Website/actions/runs/49531053657)). Provisional reader/community-correction work was merged in PR #48 at `04c824b57b92c655308b612e6bcc565070497b74`; post-merge CI run [49548372860](https://github.com/anilreddy/Gita-Website/actions/runs/49548372860) passed all five jobs, including PostgreSQL 17 integration tests and browser E2E. These are repository/CI results, not proof of a production deployment. The Cloudflare result on PR #48 was a preview deployment. No Cloudflare account configuration, DNS, OAuth, database, SMTP, or live production settings were inspected or changed.

## Architecture

```text
Browser --HTTPS--> Cloudflare Worker (SvelteKit + static assets)
                         | relative server-side API requests
                         v
                  HTTPS API ingress / gateway
                         |
                         v
                  Go API replicas --TLS--> PostgreSQL
                         |
                         +---- SMTP provider (outbox worker)
```

The Worker hosts the public multilingual reading UI and forwards server-side API requests using `API_INTERNAL_URL`. It does not run the Go API or PostgreSQL. Keep the API origin private where possible. The browser must not connect to `localhost`, expose database details, or call an untrusted internal endpoint.

## Prerequisites and release gate

Before the first live release, record named operators for application, database, security, and rollback; an approved maintenance/communications window; and a release SHA. Require:

- Green hosted CI on the exact release commit, including the PostgreSQL 17 integration test.
- Chromium-enabled E2E checks and a staging smoke test.
- Successful PostgreSQL backup/PITR configuration and a timed restore drill.
- Successful migration rehearsal on a copy of the current production database.
- Approved privacy, rights, retention, accessibility, and threat reviews.
- Staging OAuth and email checks using test accounts and a sink mailbox.
- Verified API ingress, forwarding headers, CORS, TLS, secret scopes, alerts, rate limits, and rollback access.

Do not proceed on a skipped integration test, red check, unreviewed schema change, or unowned blocker.

## Platform configuration

### Cloudflare Worker

1. Build from the reviewed release commit using the repository's Cloudflare adapter configuration (`wrangler.jsonc`); CI build output is not the same as a deployment.
2. Configure the canonical site custom domain and HTTPS in the Cloudflare account. Keep DNS and zone settings unchanged until the account owner approves the cutover.
3. Set the build-time `PUBLIC_SITE_URL` to the exact canonical origin.
4. Bind `API_INTERNAL_URL` as a server-only Worker variable to the HTTPS API ingress. Confirm the value is absent from client assets.
5. Store `EDITORIAL_SESSION_SECRET` in Worker secret storage only if editorial desk sessions are enabled. Do not bind database/API provider credentials to the Worker.
6. Set security headers, cache rules, WAF/rate controls, and observability according to the reviewed platform policy. Do not cache authenticated or private API responses.
7. Run `npx wrangler deploy --dry-run` and review bundle/asset output before an explicitly approved deployment. The dry run does not validate account bindings or a live API.

The checked-in `wrangler.jsonc` currently declares the Worker name, compatibility settings, observability, and static `ASSETS` binding. It does not declare production routes/custom domains, environments, `API_INTERNAL_URL`, or cache rules. `API_INTERNAL_URL` is read from the Worker runtime binding and must be provisioned and verified in the target account. `observability.enabled` does not by itself prove that alert policies, dashboards, log retention, or incident routing exist. The repository's Workers Builds CI check is a preview build; no deployment automation or production deployment evidence is present here.

### Go API service

1. Build the API image from `backend/Dockerfile`; do not deploy the repository-root `Dockerfile`, which runs a development server.
2. Put the API behind HTTPS ingress, set `HTTP_ADDR` for the service network, and expose only the intended API routes and health endpoints.
3. Configure the variables/secrets in [`ENVIRONMENT_VARIABLES.md`](../ENVIRONMENT_VARIABLES.md). Keep `GOOGLE_CLIENT_SECRET`, `COMMUNITY_AUTH_SECRET`, `SMTP_PASSWORD`, `ADMIN_API_TOKEN`, and database credentials in server-side secret storage.
4. Set `ALLOWED_ORIGINS` to the exact public site origin(s); production should have no wildcard origin. Set `COMMUNITY_COOKIE_SECURE=true`.
5. Strip incoming forwarding headers at the trusted edge; have the gateway set trusted client information. Do not trust arbitrary internet-supplied `X-Forwarded-For` or `X-Real-IP`.
6. Keep replicas and pgx pool sizes within the managed database's connection budget. The API default pool maximum is 12 per process; account for every replica and other clients.
7. Configure liveness and readiness probes against `/api/v1/health` and `/api/v1/ready`. The readiness endpoint requires database connectivity but is not a complete schema-version check.
8. Configure structured logs, request IDs, error monitoring, alerting, and redaction for credentials, cookies, magic links, OAuth codes, authorization headers, and personal data.

### PostgreSQL

1. Provision supported managed PostgreSQL with private networking, TLS, backups/PITR, monitoring, and a documented restore procedure.
2. Use a schema/migration owner (`gita_migrator`) for one-shot migration jobs. Use a separate non-owner runtime role (`gita_app`) for API replicas, the no-login `gita_community_audit` role for suggestion event/outbox writes, and the no-login `gita_editorial_audit` role for legacy scripture/editorial definer functions. The community role receives only event/outbox `INSERT`; the editorial role receives bounded source/content reads, revision/audit inserts, one column-level update needed for row locking, and sequence use. Never run the API as database owner/superuser or grant either audit role to `gita_app`. Migration 008 also revokes `CREATE` on `public` from `PUBLIC` and updates pre-existing trigger-function search paths. The migration operator must be able to alter those functions, change schema ACLs, provision/configure both audit roles, and transfer function ownership. If the managed DB restricts any of those actions, have the DBA perform or authorize the required steps, including temporary migration-role memberships in the appropriate audit role if needed.
3. Restrict network reachability to the API, migrator, and approved operations clients. Use TLS verification and rotate credentials through the managed secret store under approved change control.
4. Take and verify a pre-migration backup. Rehearse all pending migrations against a recent sanitized copy, including lock/duration and grant checks.

## Migration procedure

See [`DATABASE_MIGRATION_GUIDE.md`](../DATABASE_MIGRATION_GUIDE.md). In summary:

1. Pause the release if an existing migration is unreviewed, if a backup restore has not been tested, or if the integration test skips.
2. Run the one-shot migration command/job with the migrator connection. Do not let every API replica race to migrate.
3. Confirm the migration exit status and applied migration records; verify runtime role grants with a read-only privilege inspection.
4. Deploy the API version compatible with the expanded schema; monitor readiness, errors, latency, pool usage, and outbox retries.
5. Roll back the API image, not the schema, unless the database owner has separately approved a destructive schema rollback and verified recovery plan.

Migration 008 is forward-only. Migration 009 extends the community suggestion table for provisional verse targets and must be included in the PostgreSQL 17 staging rehearsal; verify the published-target trigger, provisional-target trigger, insert/update moderation transitions, audit event writes, and `gita_app` read access to canonical verse references. Do not run migration 007's down script with migration 008 or 009 installed.

## Google OAuth and SMTP

Follow [`GOOGLE_OAUTH_SETUP.md`](../GOOGLE_OAUTH_SETUP.md) and [`SMTP_CONFIGURATION.md`](../SMTP_CONFIGURATION.md). Use staging credentials, a test account, and a mailbox sink. Verify the exact callback URL, state/PKCE protections, verified-email checks, TLS, retries, and delivery monitoring. Do not send a test to real users.

## Editorial bootstrap and content publication

Create editorial identities, roles, and hashed API keys through the reviewed administrative procedure; never make community accounts editorial automatically. Test writer, language-reviewer, scriptural-reviewer, and publisher permissions with non-production users; source-rights review uses the scriptural-reviewer role in this version. Acceptance of a community suggestion does not publish canonical content. A separate authorized editorial review and explicit publication step are required. Follow [`CONTRIBUTION_WORKFLOW.md`](../CONTRIBUTION_WORKFLOW.md) and [`SECURITY_AND_RBAC.md`](../SECURITY_AND_RBAC.md).

## Smoke test and observation window

Use [`PRODUCTION_SMOKE_TESTS.md`](../PRODUCTION_SMOKE_TESTS.md) after a staged/approved release. Verify public multilingual reading/search; verify an unpublished fixture is absent from anonymous routes and search; exercise community contribution with a test account; confirm reviewer acceptance is not publication; and verify that only the authorized publisher can publish. Monitor at least one full business cycle for availability, latency, auth failures, database pool saturation, migration errors, and outbox delivery before declaring the release complete.

## Rollback

Use [`ROLLBACK_AND_RECOVERY.md`](../ROLLBACK_AND_RECOVERY.md). Prefer application rollback with the new schema retained. Restore the database only under an incident lead's direction after assessing data loss, backup age, and community submissions since the restore point. Do not delete or overwrite data during a routine app rollback.
