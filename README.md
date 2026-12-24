# Gita — The Wisdom of Krishna

A responsive, multilingual Bhagavad Gita reading and learning experience built with SvelteKit and a Go/PostgreSQL content API.

## Content and publication status

The app provides chapter metadata and 700 verse-reference slots for navigation. These are not a verified edition or a verified verse concordance; Chapter 13 numbering remains an open editorial decision.

The repository contains `data/translations/drafts.bundle.json` with 2,100 original AI-assisted draft records in English, Hindi, and Telugu (700 per language). Every record is marked `draft` and `pending`, and source-rights review is pending. English, Hindi, and Telugu drafts are shown in the reader as clearly labelled provisional, AI-assisted material; they are not verified scripture, official editions, or published content. They are not exposed through the published-content API. No verse among the 700 references is currently verified or officially published.

The Krishna's wisdom section also includes 24 original, AI-assisted English practical-reflection drafts across the existing eight themes. Each is labelled provisional, carries an editorial/review disclaimer, and has no asserted verse mapping. Hindi and Telugu wisdom drafts are not yet available; the site does not silently substitute English for those locales. These reflections are not scripture quotations, verified translations, or authoritative traditional commentary, and remain outside the published-content API.

Publication remains blocked until the exact source and edition, applicable rights and attribution, explicit verse mappings, and independent verse-level review are recorded and approved. See [the source review](docs/scripture-source-review.md), [the translation draft guide](docs/translation-draft-generation.md), and the [multilingual content-quality verification guide](docs/content-quality-verification.md). The read-only verification CLI reports deterministic structure/source evidence and optional independent AI findings; it never approves or publishes content. Do not treat historical taxonomies, chapter summaries, or numbering maps as verified scripture.

## Features

- Localized routes and interface copy for English, Telugu, Hindi, Kannada, Tamil, and Malayalam.
- Chapter exploration, verse references, topic pages, learning resources, search, and daily-wisdom views.
- Local bookmarks, reading progress, preferences, collections, and private reflections.
- Responsive layouts, accessible navigation, reduced-motion support, an offline application shell, and installable PWA assets.
- Go HTTP API, PostgreSQL migrations, OpenAPI specification, and Docker Compose scaffolding.

## Frontend development

Requires Node.js `>=22.23.0` and npm.

```sh
npm ci
npm run dev
```

The Vite server runs at `http://localhost:5173`. The frontend can run without the Go API; configure server-only `API_INTERNAL_URL` to use API-backed content. `PUBLIC_SITE_URL` sets the canonical site origin, and `PUBLIC_API_BASE_URL` is optional.

The protected editorial desk is available at `/{locale}/editorial/wisdom` (for example, `/en/editorial/wisdom`). It requires `API_INTERNAL_URL` and a random `EDITORIAL_SESSION_SECRET` of at least 32 characters. Editors sign in with provisioned editorial API keys; the Go API enforces roles and publication checks. On Cloudflare Workers, configure `API_INTERNAL_URL` as a Worker variable and `EDITORIAL_SESSION_SECRET` as a Worker secret. See `backend/openapi/openapi.yaml` for the API contract.

The community contribution workflow is available at `/{locale}/community`. It compares only published, rights-cleared translations and also accepts corrections to the separately labelled provisional English, Hindi, and Telugu reader drafts. Verified readers can submit proposals for editorial review; proposals never modify canonical text or publish content. Reviewer acceptance is editorial follow-up only, not publication. Go continues to own Community sessions, suggestions, history, withdrawals, and moderation; a verified Amplify identity can establish a compatible Community session through the bridge when configured. Community and editorial identities remain separate. See [the Phase 7.2 operations guide](docs/phase-7-community-auth.md) before enabling sign-in or deploying the migration.

A separate Amplify Gen 3 GITA profile card uses only sign-in methods reported by the auth backend. Although `amplify.jsonc` declares Google, verified email/password sign-in (new sign-up is disabled), and a 15-minute magic-link provider, the backend configuration and live callback behavior have not been verified; the UI offers magic links only when `getMethods()` reports the capability. The profile Data API stores display name and preferred language with the user's JWT and owner-scoped RLS. A server-side SvelteKit-to-Go bridge now checks the Amplify server user and verified email, signs a short-lived audience-bound assertion, and establishes a compatible Go Community session. Configure the same `COMMUNITY_IDENTITY_BRIDGE_SECRET` on the SvelteKit runtime and Go API, pin `COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER` on Go, and set server-only `API_INTERNAL_URL`. The bridge code and automated tests do not certify live Amplify callbacks, preview RLS/grants, deployed configuration, or end-to-end workflow parity. Keep the Go Community and separate editorial workflows enabled until those checks pass. See [the bridge security/rollout guide](docs/AMPLIFY_COMMUNITY_IDENTITY_BRIDGE.md) and [the Amplify migration plan](docs/AMPLIFY_POSTGRES_AUTH_MIGRATION.md).

## Backend and local stack

The API requires Go 1.26+. Docker Compose runs the local PostgreSQL, migration, API, and web services.

```sh
cp .env.example .env
# Set distinct, strong POSTGRES_PASSWORD and GITA_APP_PASSWORD values in .env.
docker compose up --build
```

The web application is available at `http://localhost:3000`. The web container is for local development. `npm run build` currently selects the Cloudflare Workers adapter; `npm run build:amplify-gen3` builds the Amplify Gen 3 adapter bundle. The Amplify deployment/auth migration is not yet a production cutover, and remaining content routes still depend on the Go API. See [the Amplify deployment notes](docs/AWS_AMPLIFY_DEPLOYMENT.md) before deploying. Keep production secrets out of source control.

Go unit tests do not require a database:

```sh
cd backend
go test ./...
go vet ./...
```

The PostgreSQL integration test is opt-in locally; point `TEST_DATABASE_URL` at a fresh disposable PostgreSQL database before running it. CI starts an ephemeral PostgreSQL 17 service and runs this test with the complete migration chain.

## Checks

```sh
npm run check
npm test
npm run build
npm audit
```

Install Chromium before running the browser suite:

```sh
npx playwright install chromium
npm run test:e2e
```

## Production and operations documentation

The production deployment guide is in [`docs/PRODUCTION_DEPLOYMENT_GUIDE.md`](docs/PRODUCTION_DEPLOYMENT_GUIDE.md), and the audit and operations references are [`PRODUCTION_READINESS_AUDIT.md`](PRODUCTION_READINESS_AUDIT.md), [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md), [`GOOGLE_OAUTH_SETUP.md`](GOOGLE_OAUTH_SETUP.md), [`SMTP_CONFIGURATION.md`](SMTP_CONFIGURATION.md), [`DATABASE_MIGRATION_GUIDE.md`](DATABASE_MIGRATION_GUIDE.md), [`CONTRIBUTION_WORKFLOW.md`](CONTRIBUTION_WORKFLOW.md), [`SECURITY_AND_RBAC.md`](SECURITY_AND_RBAC.md), [`PRODUCTION_SMOKE_TESTS.md`](PRODUCTION_SMOKE_TESTS.md), and [`ROLLBACK_AND_RECOVERY.md`](ROLLBACK_AND_RECOVERY.md).
