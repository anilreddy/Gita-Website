# Production Smoke Tests

## Safety rules

Run the complete list in staging first. Production checks below are read-only unless explicitly called out. Use dedicated test accounts and a sink mailbox; do not send emails to real users. Never create or publish real scripture content during a smoke test. Record request IDs and outcomes, not tokens, cookies, personal data, or secret values.

**Phase 7.4/7.5 execution status:** no staging or production smoke test, provider callback, migration, or production deployment was run. The provisional-correction workflow passed hosted CI after merge; this is not evidence of a live account/database deployment. The green CI run linked from the deployment guide is not a live smoke test. Use this document as a controlled procedure, not as evidence that the target environment passed.

## Pre-deployment checks

- Confirm the release SHA, hosted CI status, and an executed PostgreSQL integration test.
- Confirm migration state and grants against the approved migration plan; do not print the database URL.
- Confirm site and API HTTPS certificates, canonical host, API health/readiness, and trusted gateway headers.
- Confirm alerting, WAF/rate limits, backups/PITR, rollback owner, and on-call coverage.

## Public anonymous read checks

For each supported locale (`en`, `te`, `hi`, `kn`, `ta`, `ml`):

1. Load the locale home and a published scripture chapter/verse where available.
2. Check translations, provenance/licensing labels, navigation, and fallback behavior.
3. Run public search for a known published term and an unpublished fixture marker.
4. Check wisdom list, category, topic/detail, daily/random, sitemap, and API discovery endpoints.
5. Verify anonymous published-content APIs, public comparison, and search contain no draft, unverified, rights-unapproved, private suggestion, editorial note, email, auth/session token, or unpublished fixture. Separately verify that the reader's approved provisional-bundle path shows only the intended English/Hindi/Telugu drafts with clear AI-assisted, unverified, and source-rights-pending notices; do not describe these as official publications.
6. Verify `404`/empty behavior does not reveal whether a private record exists.

The current seed/data may have no published verse; an operator must use an approved public record and an isolated unpublished fixture rather than interpreting an empty result as a healthy publication path.

## Community and editorial checks (staging only)

1. Sign in with a dedicated test community account by the configured auth path; verify secure session handling and logout.
2. Create one clearly marked staging suggestion against a public translation and one correction against a provisional `en`, `hi`, or `te` verse reference; verify both are visible to the owner and authorized editorial queue only, and neither appears in public comparison/search.
3. Attempt cross-account access, anonymous access, missing CSRF, wrong origin, stale session, and over-limit requests; confirm denial.
4. Accept each suggestion as an authorized reviewer. Confirm API response is `published: false`, canonical text is unchanged, and public detail/search still show the previously published state. Provisional draft display must remain explicitly provisional.
5. As a non-publisher, attempt publication and confirm denial.
6. Prepare and rights-review a separate staging canonical revision, then publish with a designated publisher account.
7. Confirm it appears publicly only after the explicit publication action; confirm audit entries identify the editorial action without leaking credentials.
8. Delete/withdraw only staging fixtures through the supported policy; do not truncate production audit data.

## OAuth and email checks (staging only)

- Follow the positive and negative flow in `GOOGLE_OAUTH_SETUP.md` with a dedicated staging account: PKCE S256, state-cookie match, callback, verified email, session issuance, replay rejection, account linking, logout, and no editorial privilege inheritance.
- Follow `SMTP_CONFIGURATION.md` using a sink inbox. Verify TLS/authentication and delivery failures. Magic-link mail is synchronous and is not automatically retried; test the neutral failure response and fresh-link recovery. Suggestion-status notifications use the separate outbox retry path; test its attempts/backoff, 10-attempt stop, and alert ownership.
- Do not test with real user addresses or log links/tokens.

## Operational read checks

- Request liveness `/api/v1/health` and readiness `/api/v1/ready` through the approved path. Confirm readiness fails when the database is unavailable in staging.
- Check Cloudflare Worker static assets, server-side API proxy, canonical URL metadata, and absence of private bindings in browser assets.
- Inspect dashboards for API 5xx/latency, DB connections/locks, rate-limit rejections, OAuth/magic-link failures, and SMTP outbox age/retries.
- Confirm no secrets, authorization headers, cookies, magic links, OAuth parameters, or raw private suggestion bodies appear in logs.
- Verify one restore point exists and the last restore drill is within policy; do not initiate a production restore as a smoke test.

## Rollout monitoring

Observe error rate, p95 latency, Worker exceptions, API readiness, PostgreSQL connections/locks, auth failures, and outbox backlog for the agreed observation window. Stop rollout and use the incident/rollback plan if privacy leakage, unexpected publication, authentication bypass, migration errors, or sustained service degradation occurs.
