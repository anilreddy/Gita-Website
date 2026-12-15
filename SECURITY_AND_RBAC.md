# Security and Role-Based Access Control

## Trust boundaries

- The browser is an untrusted client. It uses the SvelteKit same-origin proxy; internal API/database addresses and credentials stay server-side.
- The Cloudflare Worker handles the web experience and server-side proxy, not database queries. Keep API secrets on the Go service.
- The Go API validates request shape, session/CSRF/origin, role, and domain state; PostgreSQL enforces foreign keys, uniqueness, status history, and runtime table privileges.
- The migration role owns schema changes. The API's `gita_app` role is a non-owner runtime identity.
- Google, SMTP, Cloudflare, and PostgreSQL are external trust boundaries and must be tested in staging.

## Authentication

### Community

Community sign-in supports email magic links and optionally Google OAuth. Magic-link and OAuth tokens are short-lived/single-use. Magic-link SMTP delivery is synchronous and failure is neutral but not automatically retried; suggestion-status notifications use the separate outbox worker. Google flow uses state, an HttpOnly cookie, PKCE S256, server-side token exchange, and verified-email checks. Community cookies are HttpOnly, SameSite, and `Secure` in production. Session-changing requests use origin validation and CSRF protections. Community users do not become editorial users.

### Editorial

Editorial API keys are stored hashed. Authentication checks key hash, expiry/revocation, active user state, and current assigned roles. The editorial web desk uses an encrypted, HttpOnly session cookie protected by a separate `EDITORIAL_SESSION_SECRET`; its API calls are server-side. A supplied actor header is an audit label, not an authentication factor.

## Stored roles and authorization matrix

The current stored role values are `writer`, `language_reviewer`, `scriptural_reviewer`, `publisher`, and `administrator`. There is no separate `copy_editor` or `source_rights_reviewer` role. Writing/copy-editing work uses the writer workflow; source and edition rights/verification actions use scriptural-reviewer authorization.

| Capability | Anonymous | Community user | Writer | Language reviewer | Scriptural reviewer | Publisher | Administrator |
|---|---|---|---|---|---|---|---|
| Read published, verified, rights-approved scripture/translation/wisdom | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Read own community suggestions | No | Own items only | Only with a separate community session | Only with a separate community session | Only with a separate community session | Only with a separate community session | Only with a separate community session |
| Read community moderation queue | No | No | No | Yes | Yes | No, unless separately assigned reviewer/admin | Yes |
| Create/withdraw a community suggestion | No | Yes, session/CSRF/origin/limits | Only with a separate community session | Only with a separate community session | Only with a separate community session | Only with a separate community session | Only with a separate community session |
| Create/update canonical draft | No | No | Yes, subject to ownership/workflow checks | No, unless also a writer | No, unless also a writer | No, unless also a writer | Allowed by writer-role checks; ownership rules still apply |
| Review canonical draft | No | No | No | Language review only; cannot review own content | Scriptural review only; cannot review own content | No, unless also assigned reviewer | Administrator alone is not enough; required reviewer role must also be assigned |
| Review source/edition rights or verification | No | No | No | No | Yes; registrant cannot review own record | No | Yes through scriptural-reviewer authorization; registrant cannot review own record |
| Explicitly publish canonical content | No | No | No | No | No | Yes, after workflow/rights/separation gates | Administrator satisfies publisher authorization, with the same separation gates |
| Assign roles or create API keys | No | No | No | No | No | No | Out-of-band administrative procedure only |

`EditorialIdentity.HasRole` treats administrator as satisfying many role checks, but content review requires the specific assigned language/scriptural reviewer role. Routes and repository methods also apply content ownership, active-user, workflow, and separation-of-duties checks. The matrix is a summary, not a substitute for route-level tests.

Current reviewer roles are global, not locale-scoped. If policy requires reviewers to be restricted to particular languages, treat that as a release blocker and add locale-scoped authorization before granting editorial access.

## Database least privilege

- Compose separates `gita_migrator` from `gita_app`. `gita_app` must be non-superuser, no database/role creation, no replication, no RLS bypass, `NOINHERIT`, and a member of no other roles. It must not own the schema or have `CREATE` on `public`.
- Migration 007 originally granted the runtime role direct event/outbox writes. Migration 008 revokes those direct writes and grants only the profile/state columns used by the API and notification worker.
- The community audit trigger is owned by a dedicated `gita_community_audit` role with `NOLOGIN`, `NOINHERIT`, no superuser/database/role-creation/replication/RLS-bypass attributes, and no inherited memberships. Its only table grants are `INSERT` on suggestion events and notification outbox. It must not be granted to `gita_app`; a trusted migration principal may hold membership only when needed for ownership transfer.
- Legacy scripture/editorial definer triggers and the revision helper are owned by the separate `gita_editorial_audit` role, with the same restricted role attributes and no inherited memberships. Its bounded grants are read access to the editorial/source rows needed by those functions, `UPDATE(content_id)` on editorial items for the revision helper's `SELECT ... FOR UPDATE`, `INSERT` on revision/audit tables, and `USAGE` on the four serial audit sequences. It cannot read audit logs or write community event/outbox rows, and it must not be granted to `gita_app`.
- The community audit function runs as `SECURITY DEFINER`, uses `search_path = pg_catalog, pg_temp`, schema-qualifies its `public` table writes, and pre-generates event UUIDs instead of using `INSERT ... RETURNING`, preserving insert-only access. `EXECUTE` is revoked from `PUBLIC` and `gita_app`; the app does not need direct function execution to fire the installed trigger. The app does have the narrowly granted `EXECUTE` needed for `append_editorial_content_revision`; that function runs with the editorial audit role's bounded permissions.
- Other legacy `SECURITY DEFINER` triggers and the community suggestion validator use the explicit order `pg_catalog, public, pg_temp`, so a session temporary table cannot shadow public data. Migration 008 revokes `EXECUTE` on trigger-only helpers from `PUBLIC` and `gita_app`, preventing the application from attaching a privileged helper to a caller-owned temp table. It also revokes schema `CREATE` from `PUBLIC` and `gita_app`; the application role must not own `public` or inherit `CREATE` through another role.
- Migration 008 transfers community trigger ownership to `gita_community_audit`, transfers legacy scripture/editorial definer ownership to `gita_editorial_audit`, and updates all protected function configurations. A PostgreSQL 17 migration principal must own/alter the existing trigger functions and be able to provision/configure both no-login roles and transfer function ownership; if role membership or schema ownership prevents that, a DBA must perform or authorize the migration. The migration role, not the API runtime, installs triggers.
- Verify exact grants and function ownership in PostgreSQL. PGlite migration checks are useful for syntax/ACL prototyping but do not replace PostgreSQL 17 integration. The Phase 7.3 base integration job passed on an ephemeral PostgreSQL 17 service in hosted CI; this is not evidence for a staging/production role configuration.

## Public vs unpublished content

Public scripture and translation endpoints join workflow state, verification/import provenance, rights approval, and publication records. Wisdom discovery/search also requires reviewed, rights-cleared, published editorial content. Wisdom taxonomy names may exist as public discovery placeholders, but unpublished editorial bodies, provenance, and review material must not be returned; the wisdom search path filters placeholders using the `ContentPublished` flag. Community comparisons start from public canonical content. Private suggestions and editorial drafts must never enter those public tables before explicit publication.

The PostgreSQL integration test checks the seeded public-read state and asserts wisdom taxonomy placeholders do not reveal draft fields or appear in discovery search. The hosted base CI run executed this integration suite against ephemeral PostgreSQL 17; no target database was checked. Release testing should seed at least one published and one unpublished/draft record for each public content family, then assert list, detail, search, category, daily/random, sitemap, and API endpoints return only eligible records. Run these tests against PostgreSQL and with anonymous access. Current code review found the publication gates, but complete database-backed route coverage remains required.

## Operational security controls

- Keep `PUBLIC_*` values non-sensitive; store credentials only in server-side secret management.
- Use HTTPS, TLS-verified private database connectivity, exact CORS origins, secure cookies, and trusted forwarding-header normalization.
- Ensure gateway-provided client IP data cannot be spoofed; API rate limits use client IP information.
- Bound request size/timeouts, API rate limiting, and database pool use; configure WAF, DDoS controls, and alerts at the edge.
- Redact credentials, cookies, magic links, authorization headers, OAuth codes, and personal data from logs/traces.
- Define retention and deletion for OAuth states, magic-link tokens, sessions, rate-limit buckets, outbox rows, and community audit content. No automated purge job was found in this revision.
- Keep backup/PITR access separate from application credentials; test restore and incident communications.

## Security release checks

1. Run Go tests/race/vet and PostgreSQL integration with no skipped DB test.
2. Run negative authorization tests for every editorial/community route and verify anonymous private-data isolation.
3. Verify PostgreSQL 17 grants, both `gita_community_audit`/`gita_editorial_audit` role attributes and function ownership, protected search paths, and runtime function execution boundaries.
4. Run secret scanning and dependency checks; do not print secret values during diagnostic checks.
5. Check built Worker assets for private API/secret strings and ensure API requests use relative URLs/server bindings.
6. Test rate limits behind the actual trusted gateway; verify spoofed forwarding headers cannot bypass them.
7. Complete staging OAuth/SMTP, backup/restore, and incident response drills before launch.
