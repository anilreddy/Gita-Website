# Gita — The Wisdom of Krishna

A responsive, multilingual Bhagavad Gita reading and learning experience, with a SvelteKit frontend and a Go/PostgreSQL content API foundation.

## Current content status

The catalog includes metadata for all 18 chapters and 700 verse references. No verse text, translations, commentary, or daily-wisdom selections have been seeded: scripture-facing views intentionally show a pending-content state until material is reviewed and approved for publication. The frontend can use published API content when configured and retains safe local fallbacks when it is unavailable.

Phase 2 adds a strict bundle validator, unpublished provenance-aware staging importer, rights/editorial publication gates, protected administration endpoints, and integrity reporting. Bundle validation checks structure; it does not prove license rights or textual correctness. The source/edition review and blocked publication decision are recorded in [`docs/scripture-source-review.md`](docs/scripture-source-review.md). The `scripture-import` CLI validates without a database; its `stage` and `report` commands require `DATABASE_URL`. Protected API imports require a server-side `ADMIN_API_TOKEN`. Only stage a bundle after its exact source and edition are identified and their evidence has been reviewed; staging still records rights approval and verse verification as pending until separate audited decisions, and never publishes. **No corpus is currently approved, so do not stage Gita text yet.**

## Phase 6 — Complete multilingual scripture corpus

The approved product scope is documented in [`docs/phase-6-multilingual-scripture-content.md`](docs/phase-6-multilingual-scripture-content.md). The canonical structure remains 18 chapters and 700 verses, with Sanskrit, IAST transliteration, and original reviewed meanings in English, Telugu, Hindi, Kannada, Tamil, and Malayalam. The plan includes the Chapter 13 numbering concordance, source/rights approval, verse-level verification, independent native-language review, word glosses, contextual explanations, completeness reporting, and rights-cleared offline packs.

**Phase 6 progress:** the pinned Sanskrit Wikisource extraction has produced a structurally validated, unpublished 700-reference artifact. Workflow run [#15](https://github.com/anilreddy/Gita-Website/actions/runs/49265176716) passed the source-integrity, verse-cleanup, extraction, bundle-validation, audit, and witness-comparator checks. The corpus remains unpublished and unapproved: all 700 Sanskrit readings and IAST transliterations await human review, Chapter 13 concordance remains pending, page-level rights remain unapproved, and no translations have been imported. See [Sanskrit ingestion](docs/phase-6-sanskrit-ingestion.md), [Sanskrit editorial review](docs/phase-6-sanskrit-editorial-review.md), and [independent witness comparison](docs/phase-6-independent-witness-comparison.md).

**Translation pipeline progress:** a six-language draft-bundle validator and native-review register generator are available in [the translation draft pipeline guide](docs/phase-6-translation-draft-pipeline.md). The validator enforces 700 canonical references per locale (4,200 records total), provenance disclosure, and draft/pending status. The [original translation generator](docs/translation-draft-generation.md) initially targets English, Telugu, and Hindi (700 references each); Kannada, Tamil, and Malayalam are marked Coming soon. It creates resumable AI-assisted drafts from the pinned Sanskrit source and opens a draft review PR; it requires a Gemini API key stored as the protected `GEMINI_API_KEY` secret (or the legacy `OPENAI_API_KEY` secret) and the `GITA_TRANSLATION_MODEL` repository variable. The workflow uses Google's OpenAI-compatible Gemini endpoint. It does not approve, stage, or publish content.

## Phase 7 — Production hardening & launch readiness

Phase 7 adds a pull-request CI pipeline for frontend checks, browser E2E, Go race tests/build/vet, dependency vulnerability scanning, and container build smoke tests. It configures weekly Dependabot updates, strengthens browser/API security headers, adds a scratch-compatible API readiness probe, and makes the Docker Compose web service wait for API readiness.

The operational architecture and release procedure are documented in [`docs/phase-7-production-hardening.md`](docs/phase-7-production-hardening.md). The code changes do not deploy to a live Cloudflare account or provision DNS, API hosting, PostgreSQL, secrets, backups, WAF, monitoring, or external security testing. Those remain explicit operator-owned launch gates. Phase 7 does not open any scripture publication gate.

## Features

- Localized routes and interface copy for English, Telugu, Hindi, Kannada, Tamil, and Malayalam.
- Chapter exploration, verse references, topic pages, learning resources, search, and daily-wisdom views.
- Local bookmarks, reading progress, preferences, accessible navigation, and adjustable reading text.
- Responsive layouts, reduced-motion support, offline application shell, metadata, sitemap, and installable PWA assets.
- Go HTTP API, PostgreSQL migrations, OpenAPI specification, and Docker Compose scaffolding for content publishing.

## Phase 5 — Daily wisdom and personal learning journey

Phase 5 extends the existing reading experience without introducing mandatory accounts or sending private reading activity to the public API.

- Daily wisdom continues to use the editorially published date selection. The daily page includes date-based archive browsing, and the API resolves dates in a fixed **Asia/Kolkata (UTC+05:30)** timezone, including explicit `YYYY-MM-DD` requests; it never substitutes random or unreviewed scripture.
- Saved verse references, user-created collections, labels, and private verse reflections are stored locally in IndexedDB. The `gita-local` database is upgraded from version 1 to version 2 without discarding existing bookmarks.
- Chapter completion and the most recently opened chapter/verse references are stored locally in browser storage. The My GITA dashboard brings progress, recent activity, saved references, collections, and reflections together.
- Five curated chapter-reference learning paths are available in the learning centre. These paths link to chapter metadata and do not invent or display unpublished verse text.
- My GITA supports a versioned JSON backup and restore flow for bookmarks, collections, notes, chapter progress, and recent references. Users can also delete local personal data from that dashboard. Imported data is schema-checked and constrained to valid Gita chapter/verse references.
- Personal reading data is not exposed through public API endpoints. No cross-device sync or account requirement is introduced. Local data remains on the current browser unless the user explicitly exports a backup.
- The existing service worker and offline application shell remain in place; IndexedDB and local browser storage continue to work without a network connection after the app has loaded.

The new client-side tests cover backup payload validation and reading-progress import/validation. Backend tests cover the India-local calendar boundary for daily wisdom.

## Frontend development

Requires Node.js 20.19+ and npm.

```sh
npm ci
npm run dev
```

The dev server is available at `http://localhost:5173`. The site works without a backend; published content is fetched when `API_INTERNAL_URL` is configured for the server.

The protected wisdom editorial desk is available at `/{locale}/editorial/wisdom` (for example, `/en/editorial/wisdom`). Point server-only `API_INTERNAL_URL` at the Go API and configure a random `EDITORIAL_SESSION_SECRET` of at least 32 characters. Editors sign in with individually provisioned editorial API keys; the SvelteKit server encrypts the short-lived session in an HttpOnly cookie and never renders the bearer key to the browser. The Go API remains the authority for writer, reviewer, publisher, source-rights, and publication checks. For Cloudflare Workers, configure `API_INTERNAL_URL` as a Worker variable and `EDITORIAL_SESSION_SECRET` as a Worker secret; server routes read `platform.env` at request time rather than relying on build-time `process.env`. In local development, the server can read `.env` values; the API proxy may use `http://127.0.0.1:8080` if `API_INTERNAL_URL` is blank, but the editorial desk requires an explicit API origin. See `backend/openapi/openapi.yaml` for the editorial endpoints.

## Backend and local stack

Requires Go 1.26+ for the API and Docker Compose for the full PostgreSQL stack.

```sh
cp .env.example .env
# Set distinct, non-empty POSTGRES_PASSWORD and GITA_APP_PASSWORD values in .env.
docker compose up --build
```

The web application is served on port 3000. The Compose stack starts PostgreSQL, applies migrations, then starts the API and a local Vite development server. This web container is for local development only; production frontend deployments use the Cloudflare Worker adapter and Wrangler. Use strong secrets outside local development. For a frontend-only setup, `PUBLIC_SITE_URL` and `PUBLIC_API_BASE_URL` can be configured in the environment; `PUBLIC_API_BASE_URL` is optional and defaults to the same-origin API route.

Go unit tests do not require a database:

```sh
cd backend
go test ./...
go vet ./...
```

The PostgreSQL integration test is opt-in and applies migrations to the configured database. Use a disposable test database:

```sh
TEST_DATABASE_URL='postgres://user:password@localhost:5432/gita_test?sslmode=disable' \
  go test ./internal/store -run TestPostgresMigrationsExposeMetadataButNoUnapprovedVerses -count=1
```

## Checks

```sh
npm run check
npm test
npm run build
npm audit
```

The Playwright suite builds and starts the production server automatically. Install a Chromium browser for Playwright before running it:

```sh
npx playwright install chromium
npm run test:e2e
```


## Phase 8 — Scripture source governance & editorial operations

Phase 8 turns the existing provenance and multilingual editorial data model into an operable, auditable workflow for authorized editors. It covers source and edition registration, separately reviewed rights and edition decisions, the 700-reference concordance (including the Chapter 13 numbering decision), verse-level Sanskrit/IAST verification, editorial progress reporting, and a localized scripture editorial workspace. The implementation specification and acceptance criteria are in [docs/phase-8-scripture-governance.md](docs/phase-8-scripture-governance.md).

**Phase 8 status:** governance scope and implementation backlog are documented. Source/edition review endpoints, concordance and verse-review operations, and the scripture editorial dashboard are not yet implemented. No source rights, verse verification, translation review, or publication decision is implied by this phase plan. The public scripture and offline publication gates remain closed until independently reviewed evidence is recorded.
