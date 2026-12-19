# Implementation plan

## Phase 1 — Product foundation

- [x] Audit the clean repository and document the baseline.
- [x] Establish SvelteKit / TypeScript / Tailwind, design tokens, typography, and original Krishna–Arjuna hero artwork.
- [x] Build the responsive shared shell and accessible, reusable components.
- [x] Implement home, chapter explorer, chapter, verse, topic, daily-wisdom, learning, search, bookmarks, about, and settings routes.
- [x] Add six-locale routing, interface dictionaries, native-script font support, and missing-content states.
- [x] Add local bookmarks, reading progress, preferences, manifest, offline shell, and SEO foundations.
- [x] Implement the Go / Chi / pgx API foundation, schema migrations, OpenAPI, and Docker Compose scaffolding.
- [x] Add frontend unit tests, Playwright E2E and accessibility coverage, and Go tests.
- [x] Run available checks, inspect responsive/accessibility behavior, and record results and remaining work.

## Phase 2 — Scripture engine

- [x] Research candidate corpora and record source/edition/license gate outcomes.
- [x] Add a strict 700-reference bundle schema and validator.
- [x] Add provenance, immutable revisions, verification audits, and unpublished-by-default import/publication gates.
- [x] Add local import/report CLI and protected API validation/staging/integrity routes.
- [x] Route public scripture reads through approved publication records only.
- [ ] Supply an edition-specific, licensed corpus and complete independent verification. **Blocked:** no corpus is currently safe to publish.
- [ ] Complete database-backed integration tests and post-approval reader/offline/performance validation.

## Phase 5 — Daily wisdom and personal learning journey

- [x] Add daily wisdom archive and fixed Asia/Kolkata date resolution.
- [x] Add IndexedDB bookmarks, collections, labels, and private reflections.
- [x] Add local reading progress, recent references, and My GITA dashboard.
- [x] Add curated chapter-reference learning paths.
- [x] Add validated local backup, restore, and delete flows without mandatory accounts or public sync.

## Phase 6 — Multilingual scripture corpus

- [x] Define the six-language content scope and review workflow.
- [x] Pin the Sanskrit Wikisource source revisions and verify page/revision integrity.
- [x] Build the 700-reference extraction and validation pipeline.
- [x] Add Sanskrit editorial audit, independent-witness comparison tooling, and verse-boundary cleanup.
- [ ] Complete independent Sanskrit and IAST review for all 700 records.
- [ ] Resolve Chapter 13 concordance and approve page-level source rights.
- [ ] Create and review original translations and explanations in all six languages.
- [ ] Publish only after all rights and editorial approval gates pass.

## Phase 7 — Production hardening and launch readiness

- [x] Add CI for Svelte checks, unit tests, production build, Playwright E2E, Go race tests, vet/build, dependency scanning, and container build smoke tests.
- [x] Configure weekly Dependabot updates for npm, Go modules, and GitHub Actions.
- [x] Add browser and API security response-header hardening.
- [x] Add a scratch-compatible API readiness probe and Compose health checks.
- [x] Document production configuration, deployment boundaries, operations, recovery, and release acceptance.
- [ ] Run CI successfully on the final Phase 7 pull request and resolve any failures.
- [ ] Configure Cloudflare production account, DNS, TLS, API hosting, database, secrets, WAF/rate limits, monitoring, and alert routing.
- [ ] Perform a production backup/restore drill, load/performance test, and independent security review.
- [ ] Complete legal/privacy review and production accessibility/performance measurement.

## Phase 8 — Scripture source governance and editorial operations

- [x] Audit existing provenance tables, editorial roles, audit records, API and editorial UI.
- [x] Define source/edition registration and separately audited rights/verification decisions.
- [x] Define canonical concordance and per-verse verification workflow, including Chapter 13.
- [x] Define editorial dashboard, reporting, authorization, and publication-safety acceptance criteria.
- [x] Implement authenticated source and edition registry endpoints and transactional role enforcement.
- [x] Add a deterministic, read-only Phase 8 draft/content audit report with explicit pending human-review and missing-source gates.
- [ ] Implement canonical concordance and per-verse review APIs with immutable audit records.
- [ ] Build the localized scripture editorial workspace and progress reporting.
- [ ] Add authorization, audit immutability, API, integration, and accessibility tests.
- [ ] Verify public reader/search/offline endpoints remain closed to unapproved content.

Phase 7 operations and release gates: [phase-7-production-hardening.md](./phase-7-production-hardening.md).
Phase 8 implementation specification: [phase-8-scripture-governance.md](./phase-8-scripture-governance.md).
