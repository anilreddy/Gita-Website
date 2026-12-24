# AWS Amplify Gen 3 deployment

The planned production frontend target is AWS Amplify Gen 3. The SvelteKit adapter is selected with `DEPLOY_TARGET=amplify-gen3` and emits the deployment bundle under `.amplify/`.

## Build

```bash
npm ci
npm run build:amplify-gen3
test -s .amplify/deployment-manifest.json
test -s .amplify/compute/default/index.js
test -d .amplify/static
```

The repository currently requires Node.js `>=22.23.0`. The local Amplify adapter build verifies that SvelteKit can be bundled for this adapter; it does not deploy the backend, apply SQL migrations, or verify a live auth provider or Data API.

## Amplify-managed Community authentication

The root `amplify.jsonc` currently declares:

- Email/password sign-in with verified email, a 12-character minimum password, and new sign-up disabled.
- Google social sign-in.
- A declared `plugins.magicLink` provider with a 15-minute expiry.
- Account linking for Google and email/password identities.
- Seven-day sessions, a one-day refresh interval, a one-hour freshness window, and managed rate limiting.

The migration plan targets Google plus the existing email-link experience. The magic-link provider is declared in `amplify.jsonc`, but the configuration and end-to-end flow have not been validated against an Amplify backend. The profile UI discovers methods with the SDK and only offers magic links if the deployed backend reports that method. Do not treat the provider as operational until schema acceptance, email delivery, callback, expiry, and single-use behavior pass in a preview backend.

Set `GOOGLE_CLIENT_SECRET` as a **backend secret** for each Amplify environment. Never place it in `PUBLIC_*` variables, source control, or browser code. The configured Google client ID is public provider metadata; confirm that the matching OAuth client, callback URL, and trusted application origins are configured before enabling Google sign-in for production.

Set `PUBLIC_AMPLIFY_BACKEND_URL` and `PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY` at build time, or provide Amplify's standard `AMPLIFY_BACKEND_*` names. These are public configuration values, not credentials. Never substitute a secret or service-role key.

The repository contains owner-scoped SQL migrations and a separate GITA profile UI/API for display name and preferred language. The schema, auth callback, profile persistence, and RLS have **not** been verified against a deployed Amplify PostgreSQL/Data API. A successful SvelteKit build is not that verification.

## Important migration boundary

The localized Community page includes a separate Amplify GITA profile card and a server-side bridge that can establish a compatible Go Community session from a verified Amplify identity. Go still owns suggestion history and writes, withdrawal, comparison, moderation, and editorial authorization; no contributor accounts or suggestion records have been migrated. Live Amplify callback behavior, preview migration/RLS, deployed bridge configuration, and end-to-end parity are not certified by the code or local tests. Keep the Go workflow active until the rollout checks in `AMPLIFY_COMMUNITY_IDENTITY_BRIDGE.md` pass.

Do not remove the Go API proxy, its authorization checks, editorial moderation guards, or its database until all of the following are implemented and verified:

1. Google and the selected email sign-in flow complete in the deployed Amplify environment, including callback/origin handling, session refresh, and logout.
2. The profile migrations, Data API reads/writes, owner grants, and PostgreSQL RLS are exercised against a non-production backend.
3. Existing Community profile, suggestion, withdrawal, comparison, and moderation workflows are ported or securely bridged to the verified Amplify identity.
4. Database grants and RLS enforce contributor ownership and moderator-only decisions. Browser-supplied identity, email, or moderator flags must never be trusted.
5. No production Community data is migrated or removed until its inventory and rollback plan are reviewed.

The Go API source and SvelteKit API proxy remain in the repository. Removing hosting configuration does not migrate remaining content API routes or provide them with a working API host. Complete and verify those route migrations before deploying this branch as an Amplify-only production site.

## Local development and deployment

Use an Amplify Gen 3 local backend workflow to validate the auth configuration, SQL migrations, and Data API when the CLI/toolchain is available. Keep local provider secrets in the CLI's ignored secrets file and deployed secrets as Amplify backend secrets. Until that validation and the cutover gates above are complete, do not deploy this change to production.
