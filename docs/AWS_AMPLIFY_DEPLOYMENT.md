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
- Google social sign-in.
- Account linking for verified Google and email/password identities.
- Seven-day sessions, a one-day refresh interval, a one-hour freshness window, and managed rate limiting.

Set `GOOGLE_CLIENT_SECRET` as a **backend secret** for each Amplify environment. Never place it in `PUBLIC_*` variables, source control, or browser code. The configured Google client ID is public provider metadata; confirm that the matching OAuth client and redirect settings are configured in the Amplify environment before enabling Google sign-in for production.

Important: this repository does not yet define or provision an Amplify-managed Community database or a complete Amplify Data API. The authentication configuration alone does not create PostgreSQL tables, APIs, or row-level security. Those backend resources and their authorization policies must be implemented and validated before the application can use them.

## Important migration boundary

This repository's existing Community page and `/api/v1/community/*` handlers still use the Go API and its PostgreSQL schema. The Amplify auth configuration above enables the provider capabilities in the Amplify backend; **it does not by itself switch the Community page to Amplify sessions or move Community records**.

Do not remove the existing Go API proxy, its authorization checks, editorial moderation guards, or its database until all of the following are implemented and verified:

1. Server/browser sign-in is wired to the Amplify Gen 3 client SDK.
2. Existing Community profile, suggestion, withdrawal, and moderation workflows are ported to the Amplify-managed PostgreSQL database and Data API.
3. Database grants and RLS enforce contributor ownership and moderator-only decisions. Browser-supplied identity, email, or moderator flags must never be trusted.
4. There are currently no existing Community users to migrate. Create the new Community schema from scratch and verify that no production Community records exist before cutover.
5. The localized Community page, Google sign-in, email magic link, session refresh/logout, and abuse controls pass end-to-end tests.

The Fly.io deployment configuration (`fly.toml`) and its dedicated API container build (`Dockerfile.api`) are removed in this branch as requested. The Go API source and SvelteKit API proxy are retained temporarily because existing non-Community content routes still call them. Removing the Fly deployment files does not migrate those routes to Amplify or provide them with a working API host. Complete the content API migration to Amplify-managed resources before deploying this branch as an Amplify-only production site.

## Local development and deployment

Use the Amplify Gen 3 CLI's local backend workflow to validate auth configuration and run the managed PostgreSQL/Data API locally before deploying. Store local provider secrets in the CLI's ignored secrets file and deployed secrets as Amplify backend secrets. Do not deploy this change to production until the Community data migration and end-to-end cutover gates above are complete.
