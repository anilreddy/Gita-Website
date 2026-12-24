# Phase 7.2 — Community sign-in and translation suggestions

This workflow is separate from editorial accounts. Community users can compare public translations, submit proposals against a currently published translation, and submit corrections against a separately labelled provisional English, Hindi, or Telugu reader draft. They can track or withdraw their own pending proposals. Existing editorial reviewers can moderate proposals through the private editorial desk.

**A proposal is never a publication.** Submissions and moderation decisions do not change canonical text, rights records, the public translation record, or the publication workflow. “Accepted” means accepted for editorial follow-up only. Public comparison and suggestion targets still require the existing verified, published, rights-cleared content gates.

## Local setup

1. Copy `.env.example` to `.env` and set distinct database passwords, plus a random `COMMUNITY_AUTH_SECRET` of at least 32 characters. For example, generate a value with `openssl rand -base64 48`. Keep secrets out of Git.
2. Local HTTP uses `COMMUNITY_COOKIE_SECURE=false`; set it to `true` for every HTTPS deployment. The default in the Go service is secure cookies.
3. Configure at least one sign-in provider:
   - **Email:** set `SMTP_HOST`, `SMTP_PORT` (587 for STARTTLS or 465 for implicit TLS), `SMTP_FROM`, and optionally both `SMTP_USERNAME` and `SMTP_PASSWORD`.
   - **Google:** create a Google OAuth web client with the callback URI `PUBLIC_SITE_URL/api/v1/community/auth/google/callback`; set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. `GOOGLE_REDIRECT_URL` is optional, but if supplied it must exactly equal that callback URI. The application requests `openid email profile`, uses PKCE (S256), and only accepts a verified Google email.
4. Keep `PUBLIC_SITE_URL` set to the public website origin (scheme and host only). `ALLOWED_ORIGINS` must include that exact origin. The frontend API proxy forwards only the community cookies and allowlisted routes to `API_INTERNAL_URL`; moderation endpoints are intentionally not exposed through that proxy. Keep the Go API on a private network (the Compose API service has no published port). If production traffic reaches it through a gateway, the gateway must strip and replace client-supplied forwarding headers; the same-origin proxy sets `X-Forwarded-For` from the framework's trusted client address for database rate limits.
5. Run `docker compose up --build`. The migration service applies migrations `007_community_translations.up.sql`, `008_community_privilege_hardening.up.sql`, and `009_provisional_community_suggestions.up.sql` before the API starts. They create the community tables, enforce least-privilege runtime grants, and keep suggestion audit/outbox writes behind a database trigger; migration 008 also transfers existing scripture/editorial `SECURITY DEFINER` functions to the restricted `gita_editorial_audit` role. Migration 009 permits provisional chapter/verse/language targets while preserving the published-target rights check and audited moderation transitions. They do not create community users, approve rights, or publish content.

With Docker Compose, SMTP, Google, and community authentication secrets are passed only to the API service. For a non-Compose deployment, provide the equivalent environment variables directly to the backend runtime. Use the deployment's secret manager for `COMMUNITY_AUTH_SECRET`, Google client secret, and SMTP credentials. Set `API_INTERNAL_URL` as a server-side runtime binding in the web service.

## Editorial review

The private moderation queue is `/{locale}/editorial/community-suggestions`. Sign in with a provisioned **editorial** API key; authorized language or scriptural reviewer roles can move pending suggestions into review, accept them for follow-up, or decline them. Community accounts do not receive editorial identities, roles, or API keys. The queue uses the existing editorial session secret and server-side API client.

An accepted suggestion remains a separate record. A later canonical edit, rights decision, review, and publication must use the existing editorial workflow and its independently authorized controls. Nothing in the community moderation route copies proposal text into canonical content.

## Operational and privacy notes

- Magic-link tokens expire after 15 minutes, are single-use, and are stored only as SHA-256 digests. The link token is placed in the URL fragment, then posted to the same-origin verification endpoint.
- Google OAuth state expires after 10 minutes and is single-use. The PKCE verifier is encrypted at rest with a key derived from `COMMUNITY_AUTH_SECRET`.
- Community sessions last 30 days. Session and CSRF secrets are stored as digests; mutating requests require same-origin checks and a double-submit CSRF token.
- Sign-in and submission actions have database-backed rate limits. Magic-link SMTP delivery is synchronous: a failure keeps the response neutral and is logged without the address, link, token, or SMTP response, but it is not retried automatically; the user must request a fresh link. A new request retires prior unconsumed links for that address. Suggestion-status notifications are separate: the database outbox worker retries them with backoff (up to 10 claims) and delivery is at-least-once.
- Community API responses are `no-store`. Do not log sign-in links, tokens, SMTP message content, OAuth codes, or credentials. Keep database backups and log retention under the deployment's privacy policy.
- When changing or rotating `COMMUNITY_AUTH_SECRET`, existing OAuth PKCE verifier records and HMAC rate-limit fingerprints will no longer be usable. Wait for in-flight OAuth attempts to expire; active sessions are database-backed and are not invalidated solely by this secret rotation.
- Migration `007` grants the initial community table access to the standard `gita_app` role; migration `008` revokes broad table-wide writes, grants only the profile/state columns used by the API, and assigns the audited trigger function to a dedicated no-login `gita_community_audit` role with only event/outbox `INSERT`. A separate no-login `gita_editorial_audit` role owns the legacy scripture/editorial definer functions and revision helper, with bounded source/content reads, revision/audit inserts, required sequence use, and `UPDATE(content_id)` for its row-locking query. The community audit function uses a catalog-only search path and schema-qualified writes; `EXECUTE` is revoked from `PUBLIC` and `gita_app`. Migration `008` also revokes `EXECUTE` on trigger-only helpers from `PUBLIC` and the runtime role, revokes `CREATE` on `public` from `PUBLIC` and the runtime role, then configures existing `SECURITY DEFINER` triggers and the community validator with `pg_temp` last to prevent temporary-table shadowing. If using another runtime role, reproduce the same narrow SELECT/INSERT/column-UPDATE privileges and notification-worker state columns; do not grant direct event/outbox INSERT, direct function execution, or community-user/editorial-role mutation rights. The runtime role must not own the schema or inherit `CREATE` on `public`. The migration principal must be able to alter the existing trigger functions, provision/configure the no-login audit role, and transfer function ownership; arrange that with the DBA if the managed database limits those privileges.

## API surface

Suggestion creation accepts either a currently public, rights-cleared translation UUID or a provisional chapter/verse reference with language `en`, `hi`, or `te`. The provisional bundle is rendered through the clearly labelled reader path and is not exposed as published API content or in public translation comparison. The existing published-target rights validator remains in force; provisional submissions use a separate canonical-reference and verified-account validator. Both paths retain the same reviewer permissions, immutable target/content rules, audit history, and non-publication semantics.

Public/community routes are under `/api/v1/community`: auth configuration, email-link request/verification, Google start/callback, current profile, profile update, logout, published verse comparison, suggestion create/list, and owner-only pending withdrawal. Editorial moderation is under `/api/v1/editorial/community-suggestions` and requires the existing editorial authentication middleware and reviewer role checks.

Migration `007_community_translations.down.sql` drops all community identity, session, proposal, audit, and notification tables and is destructive. Migration `008_community_privilege_hardening.up.sql` is forward-only; do not roll back schema by running `007` down while `008` is active. Prefer rolling back application images while keeping the expanded schema. Any destructive schema rollback requires a verified backup, an approved maintenance window, and a database administrator.


## AWS Amplify Gen 3 authentication foundation

The Amplify Gen 3 backend configuration now declares the community sign-in methods:
- Email and password with verified-email requirement and a 12-character minimum password.
- Google social sign-in.
- Explicit account linking between Google and email/password identities.
- Seven-day sessions, a one-hour freshness window, and Amplify's managed rate limiting.

Configure `GOOGLE_CLIENT_ID` as a backend environment variable and `GOOGLE_CLIENT_SECRET` as a backend **secret** for each Amplify environment. Do not put either value in browser-visible `PUBLIC_*` variables or commit values to this repository. The Google OAuth consent configuration and redirect URI must be completed in the Amplify environment before provider sign-in can be exercised.

**Important integration boundary:** the existing community API is still the authority for community profiles, PostgreSQL suggestions, CSRF-protected community sessions, and editorial moderation. Amplify authentication configuration alone does not authenticate requests to the Go API. Do not remove or bypass the existing Go community authentication handlers until the server-side Amplify session validation and a signed, replay-resistant identity bridge have been implemented and tested end-to-end. In particular, do not trust browser-supplied identity headers or email addresses. This PR intentionally does not migrate community users, change PostgreSQL ownership, or grant editorial roles to Amplify users.

The next integration stage must validate Amplify sessions on the SvelteKit server using the Amplify Gen 3 server auth API, then exchange the verified identity with the Go API over a narrowly scoped server-to-server contract. Account linking must be based only on verified provider identities and preserve the existing separation between community and editorial accounts.
