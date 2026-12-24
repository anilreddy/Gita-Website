# Amplify PostgreSQL and authentication migration plan

## Decision

The Gita Website will use AWS Amplify as its only production hosting and backend platform.

- **Database:** Amplify-managed PostgreSQL 17, using repository-owned SQL migrations.
- **Authentication:** Amplify managed auth with Google social sign-in and email passwordless magic links. Keep the current email-link user experience unless product requirements explicitly change.
- **Authorization:** PostgreSQL grants and row-level security (RLS), with privileged server operations using scoped AWS IAM credentials. Never trust user IDs, email addresses, or role flags supplied by the browser.
- **Hosting/runtime:** AWS Amplify. Fly.io is not a target runtime.
- **Frontend:** Keep the existing SvelteKit application and its localized routes.

AWS Amplify's current backend provides a PostgreSQL database, managed authentication, a generated PostgREST-compatible Data API, and isolated backend branches for environments. Auth is managed Better Auth; it is not accurate to describe this new backend as a newly provisioned Cognito user pool. See the official AWS docs linked below.

## Scope and migration principles

1. Preserve all currently working public website and Community capabilities.
2. There are no existing Community user accounts to migrate. New accounts will be created by Amplify Auth.
3. Do not assume there is no Community content to migrate: inventory and preserve existing suggestions, moderation decisions, audit records, and other non-user rows before any cutover.
4. Preserve scripture, translation, word-meaning, explanation, wisdom, search, and editorial workflows currently served by the Go API.
5. Keep the existing Go API and SvelteKit proxy available during the migration. Remove them only after route parity, authorization, tests, and deployment verification pass.
6. Do not provision or modify production AWS resources from a code change. Use Amplify preview/local backend environments first; production deployment requires an explicit operator action.
7. Never commit provider secrets, database connection strings, signing keys, or IAM credentials.

## Existing API surface to replace

The current SvelteKit proxy allowlists these route families. The migration must account for every route before removing the proxy:

### Public and content
- `health`, `ready`
- `languages` and language completeness
- `chapters`, chapter verses, translations, word meanings and explanations
- `verses/:chapter/:verse`
- `wisdom/topics`, `wisdom/categories`
- `daily-wisdom`
- `search`
- `content/manifest`
- `assistant/status`, `assistant/suggestions`, `assistant/chat`

### Community
- `community/auth/config`
- `community/auth/email` and `community/auth/email/verify`
- `community/auth/google/start` and `community/auth/google/callback`
- `community/me`
- `community/auth/logout`
- `community/profile`
- `community/translations/compare/:chapter/:verse`
- `community/suggestions`
- `community/suggestions/:id/withdraw`
- Editorial moderation queue and moderation actions (currently served by the Go API, even though not in the public proxy allowlist).

## Target data model

The first schema design must be reconciled against the actual Go migrations and repository interfaces before writing production SQL. Expected logical domains:

- **Identity/profile:** Amplify Auth owns identities. A profile table stores only application-specific fields and references the authenticated user ID.
- **Community suggestions:** suggestion content, verse reference, locale, contributor owner, lifecycle/status, timestamps and moderation metadata.
- **Moderation:** moderator role/permissions, decisions, reasons, publication state and immutable audit history.
- **Rate limits / abuse controls:** server-enforced request throttling and abuse evidence with retention limits; do not rely on client-only checks.
- **Content:** chapters, verses, translations, word meanings, explanations, topics, daily wisdom and search indexes. Determine whether each dataset should remain a versioned static asset or move into PostgreSQL; preserve current publication and content-quality workflows.
- **Assistant:** preserve current status, suggestion and chat behavior, with provider credentials server-side and explicit quotas/timeouts.

No moderator role may be self-assigned. Role changes must be restricted to a trusted administrative path and audited.

## Phased delivery

### Phase 0 — inventory and migration design
- Record the current Go route inventory, repository interfaces, SQL migrations, indexes, constraints, triggers, roles and RLS policies.
- Map each route to its data dependencies and current authorization behavior.
- Identify which content is already stored as repository JSON/static assets versus PostgreSQL.
- Establish an export, backup, reconciliation and rollback procedure for all existing rows.
- Decide which routes can be served directly by the Amplify Data API and which require server-side application logic.

**Exit gate:** a reviewed route-to-schema map and a complete data inventory. No production changes.

### Phase 1 — Amplify backend foundation
- [x] Declare Google social sign-in, verified email/password sign-in (new sign-up disabled), and a 15-minute `plugins.magicLink` provider in the root auth configuration.
- [ ] Apply that auth configuration to a local/preview backend and verify schema acceptance, `getMethods()` capability discovery, email delivery, link callback, expiry, and single-use behavior. Preserving the current email-link experience remains the migration target; configuration in `amplify.jsonc` alone does not satisfy the end-to-end gate. The UI only offers magic links when `getMethods()` reports the capability.
- [x] Add the first Amplify PostgreSQL migration for user-owned Community profiles, referencing Amplify's managed auth user and enforcing owner-only SELECT/INSERT/UPDATE with RLS.
- [ ] Validate the repository's Amplify Gen 3 CLI and local backend workflow against the current AWS-supported toolchain. `npm run build:amplify-gen3` now compiles with the checked-in SvelteKit adapter, but that does not validate CLI deployment or an actual backend.
- [ ] Configure exact trusted origins and per-environment provider secrets after the preview backend URL is known.
- [ ] Add local/preview verification and tests for auth flows, trusted origins and backend connectivity.

**Current status:** the frontend has an Amplify browser client, a server-side user/session reader, and an owner-scoped profile view/API. An HS256 server-to-server bridge now verifies the authoritative Amplify user and verified email before Go resolves the existing Community UUID and issues its own session. The Go contributor routes and editorial separation remain in place. No production cutover has occurred; live Amplify callback behavior, preview migration/RLS/grants, deployed bridge configuration, and end-to-end workflow parity have not been verified.

**Exit gate:** local and preview backend deploy successfully; Google and the selected supported email sign-in flow complete end-to-end; RLS and callback origins are verified; no production cutover.

### Phase 2 — Community schema and APIs
- Keep the existing Go Community endpoints authoritative for suggestions, history, withdrawal, comparison and moderation while the signed bridge is being verified.
- If a later Amplify-only migration is approved, port each workflow only with explicit owner-scoped RLS, least-privilege contributor/moderator grants, and old-versus-new parity tests.
- Keep moderation and privileged operations server-side; Community identities must not receive editorial roles.
- Preserve neutral email responses, abuse controls, CSRF/origin protections where applicable, and audit records.
- Test cross-user isolation, account-link conflicts and attempts to self-escalate privileges in preview before any cutover.

**Exit gate:** Community end-to-end tests pass against an isolated preview database.

### Phase 3 — content and assistant APIs
- Port the remaining public content and search routes, or prove that the equivalent versioned static assets can safely replace their API dependencies.
- Preserve multilingual behavior and content-quality gates.
- Port assistant endpoints without exposing provider keys and with bounded requests.
- Add parity tests comparing old and new route results for representative records.

**Exit gate:** every production frontend API consumer has a tested Amplify-backed replacement.

### Phase 4 — frontend cutover
- Replace the Go proxy calls with Amplify-backed server/client modules.
- Implement SSR session handling and localized Community sign-in states.
- Verify cache headers, cookies/session behavior, CSRF/origin protections, redirects and error states.
- Run browser tests for all supported locales and user roles.

**Exit gate:** no production route depends on the Go API; all critical journeys pass.

### Phase 5 — cutover and cleanup
- Take and verify final backups/exports of any remaining data.
- Deploy the Amplify production backend and frontend with a documented rollback point.
- Observe logs, error rates, auth completion and API parity after cutover.
- Remove the Go API proxy, Fly deployment files, Go runtime deployment assets and obsolete environment variables only after proving there are no remaining consumers.
- Retain local Go tests or migration utilities only if they remain useful and clearly documented.

**Exit gate:** production runs on Amplify only and repository scans show no stale Fly runtime references or Go API runtime dependency.

## Implemented foundation (PR branch)

The profile migrations create `public.community_profiles`, reference Amplify's managed `auth."user"(id)`, derive `user_id` from `auth.uid()`, enable RLS, and grant only owner-scoped profile reads/inserts/updates. They deliberately do not grant anonymous access or moderator privileges. The localized Community page now has a separate Amplify account card and profile editor. Its browser auth methods are discovered from the backend; the server validates sessions through the SDK's read-only `/server` helper, and the Data API receives the verified user's JWT plus the publishable key, never service-role credentials. Profile writes require same-origin JSON requests and are further restricted by the database's RLS and column grants.

The current `amplify.jsonc` declares verified email/password sign-in (with sign-up disabled), Google OAuth, and a 15-minute `plugins.magicLink` provider, plus account linking and session settings. The auth config and provider flow have not been validated against a local or deployed Amplify backend. The UI renders magic-link sign-in only if the backend's `getMethods()` response reports it. A signed bridge implementation now issues a Go Community session only after the SvelteKit server verifies the Amplify user and email; the existing Go contributor routes remain active for suggestion submission, history, withdrawal, comparison, and moderation. Do not remove them until preview/live bridge configuration and those workflows are verified end-to-end. No accounts or suggestion records were migrated.

### Migration checksum incident (preview)

The preview deployment reported that migration `20261224000100_create_community_profiles` had already been applied with a different checksum. The cause was a later edit to that historical migration: the applied version declared `user_id` without a default and granted INSERT on `user_id`, while the edited version added `DEFAULT auth.uid()` and removed the caller-supplied `user_id` grant. Applied migrations are immutable. The fix restores the original SQL exactly and moves those two changes into `20261224000200_set_community_profile_owner_default.sql` (set the auth-derived default and revoke INSERT on `user_id`). This preserves the recorded checksum and applies the intended hardening as a forward-only migration.

## Required verification

- `npm ci`, `npm run check`, `npm test`, `npm run build:amplify-gen3`
- Amplify local backend startup and schema migration checks
- Preview deployment and SSR smoke tests
- Google sign-in, email magic-link request/consume, logout and expired/used-link behavior
- RLS tests: anonymous, contributor A, contributor B, moderator and privileged server identity
- Community create/list/withdraw/moderate lifecycle tests
- Content route parity tests across locales and representative chapters/verses
- Accessibility and browser E2E tests for Community and public reading journeys
- Secret scan and dependency/security checks
- Explicit proof that the deployed site no longer calls the Go API before deleting it

## Operator prerequisites

The repository work can prepare configuration and code, but an authorized AWS operator must:

1. Confirm the Amplify app is configured for the current repository and the intended production branch.
2. Set the Google OAuth client secret as a backend-scoped Amplify secret for each environment. Never commit or paste it into chat.
3. Register each Amplify backend's exact Google callback URL (`<backend URL>/auth/callback/google`) and configure trusted application origins.
4. Review the AWS account, region, service availability, quotas and expected pricing for the managed PostgreSQL backend.
5. Approve preview deployment first, then separately approve production deployment and final cutover.

## Official AWS references

- [Amplify backend overview](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html)
- [How the Amplify backend works](https://docs.aws.amazon.com/amplify/latest/userguide/backend-how-it-works.html)
- [Amplify database](https://docs.aws.amazon.com/amplify/latest/userguide/backend-database.html)
- [Amplify auth](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth.html)
- [Google social sign-in](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-social.html)
- [Passwordless email sign-in](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-passwordless.html)
