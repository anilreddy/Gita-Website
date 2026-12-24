# AWS Amplify Gen 3 deployment

The production frontend target is AWS Amplify Gen 3. The SvelteKit adapter is selected with `DEPLOY_TARGET=amplify-gen3` and emits the deployment bundle under `.amplify/`.

## Build

```bash
npm ci
npm run build:amplify-gen3
test -s .amplify/deployment-manifest.json
test -s .amplify/compute/default/index.js
test -d .amplify/static
```

Use Node.js 22 or later for the current repository toolchain. Amplify's SvelteKit adapter and backend client require a supported Node.js runtime; check the current Amplify CLI compatibility before deploying.

## Amplify-managed Community authentication

The root `amplify.jsonc` declares the Amplify Gen 3 authentication configuration:

- Email/password sign-up with verified email and a 12-character minimum password.
- Email magic-link sign-in with a 15-minute token lifetime.
- Google social sign-in.
- Account linking for verified Google and email/password identities.
- Seven-day sessions, a one-day refresh interval, a one-hour freshness window, and managed rate limiting.

Set `GOOGLE_CLIENT_SECRET` as a **backend secret** for each Amplify environment. Never place it in `PUBLIC_*` variables, source control, or browser code. The configured Google client ID is public provider metadata; confirm that the matching OAuth client and redirect settings are configured in the Amplify environment before enabling Google sign-in for production.

Amplify Gen 3 now provisions a managed PostgreSQL 17 database, managed authentication, and a PostgREST-compatible Data API for each backend branch. Its Data API enforces PostgreSQL grants and row-level security. Backend URL and publishable key are public; access control must therefore be enforced by database grants and RLS, not by hiding those values. Each branch has isolated data and users; deployments do not copy production users or rows into preview branches.

## Important migration boundary

This repository's existing Community page and `/api/v1/community/*` handlers still use the Go API and its PostgreSQL schema. The Amplify auth configuration above enables the provider capabilities in the Amplify backend; **it does not by itself switch the Community page to Amplify sessions or move Community records**.

Do not remove the existing Go API proxy, its authorization checks, editorial moderation guards, or its database until all of the following are implemented and verified:

1. Server/browser sign-in is wired to the Amplify Gen 3 client SDK.
2. Existing Community profile, suggestion, withdrawal, and moderation workflows are ported to the Amplify-managed PostgreSQL database and Data API.
3. Database grants and RLS enforce contributor ownership and moderator-only decisions. Browser-supplied identity, email, or moderator flags must never be trusted.
4. Existing Community users and records have a reviewed, repeatable migration plan, with a tested backup and reconciliation process.
5. The localized Community page, Google sign-in, email magic link, session refresh/logout, and abuse controls pass end-to-end tests.

The current Go API also serves non-Community content routes. Removing its deployment configuration before those consumers are migrated would break the website. The Fly.io deployment file and API proxy are therefore intentionally retained in this foundation change; they must be removed only in the final cutover PR after the remaining API consumers have moved.

## Local development and deployment

Use the Amplify Gen 3 CLI's local backend workflow to validate auth configuration and run the managed PostgreSQL/Data API locally before deploying. Store local provider secrets in the CLI's ignored secrets file and deployed secrets as Amplify backend secrets. Do not deploy this change to production until the Community data migration and end-to-end cutover gates above are complete.
