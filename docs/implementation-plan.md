# Phase 1 implementation checklist

- [x] Audit the clean repository and document the baseline.
- [x] Establish SvelteKit / TypeScript / Tailwind, design tokens, typography, and original Krishna–Arjuna hero artwork.
- [x] Build the responsive shared shell and accessible, reusable components.
- [x] Implement home, chapter explorer, chapter, verse, topic, daily-wisdom, learning, search, bookmarks, about, and settings routes.
- [x] Add six-locale routing, interface dictionaries, native-script font support, and missing-content states.
- [x] Add local bookmarks, reading progress, preferences, manifest, offline shell, and SEO foundations.
- [x] Implement the Go / Chi / pgx API foundation, schema migrations, OpenAPI, and Docker Compose scaffolding.
- [x] Add frontend unit tests, Playwright E2E and accessibility coverage, and Go tests.
- [x] Run available checks, inspect responsive/accessibility behavior, and record results and remaining work.

## Deferred / follow-up

- Add CI workflows when repository CI policy and target deployment are known.
- Run Docker image and PostgreSQL integration tests in an environment with Docker and PostgreSQL available.
- Publish scripture text, translations, commentary, and daily selections only after source, rights, and editorial review are approved; none are seeded in this phase.

## Phase 2 — Scripture engine (in progress)

- [x] Research candidate corpora and record the source/edition/license gate outcome in [`scripture-source-review.md`](./scripture-source-review.md).
- [x] Add a strict 700-reference bundle schema and validator; reject missing/duplicate references, non-NFC text, non-Devanagari text, non-Roman IAST, and incomplete provenance metadata without silently normalizing source text.
- [x] Add source, edition, import, immutable verse-revision, verification-audit, and publication-gate schema. Imports are transactional, content-hashed, idempotent, and unpublished by default.
- [x] Add a local import/report CLI and protected API validation/staging/integrity routes. Rights approval, edition verification, and per-verse verification remain explicit gates.
- [x] Route public verse, search, daily-wisdom, manifest, and offline-bundle reads through approved, verified publication records; do not fall back to legacy unverified verse rows.
- [ ] Supply an edition-specific, licensed corpus and complete an independent verification review. **Blocked:** see the source review; no content is safe to publish yet.
- [ ] Complete reader/offline interaction, migration/integration tests on PostgreSQL, six-locale accessibility checks, and performance measurements after a dataset is approved.
