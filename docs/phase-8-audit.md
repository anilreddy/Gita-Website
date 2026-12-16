# Phase 8 repository audit

**Audited tree:** `origin/main` at `ec8b091` (branch fast-forwarded to this commit before audit). This is a code/repository and hosted-CI review; no production account, database, credentials, or source text was accessed. The tracked worktree was clean apart from the pre-existing untracked `.arena/` directory.

## Executive finding

Phase 8 is **in progress, not complete**. The repository has a mature SvelteKit/Go/PostgreSQL architecture, strong publication gates, a pinned 700-reference _index_, source/edition provenance tables, editorial roles and versioning, draft generators, and CI. It does **not** currently contain the verified Sanskrit text corpus, six-language translations, word-meaning corpus, page-level rights decisions, or the full scripture review dashboard/API. Do not claim content or production readiness from structural tests or generated drafts.

## Architecture and Phase 1–7 surface

- **Web:** SvelteKit/Svelte with six localized routes (`en`, `hi`, `te`, `kn`, `ta`, `ml`), Cloudflare adapter, native-script fonts, shared reader/search/wisdom components, and a local-first PWA. Bookmarks/collections/notes use IndexedDB; reading progress/preferences use browser storage; registration is not required for those features.
- **API/data:** Go 1.26 module using Chi and pgx; PostgreSQL migrations `001`–`009`; public reads, search, manifest/offline endpoints, translation intake, community endpoints, and editorial workflows. SvelteKit calls the Go API through server-side proxy/helpers; the Worker itself has no PostgreSQL binding.
- **Existing editorial governance:** source/edition registration and separate rights/edition review endpoints exist in Go and use the existing editorial identity/role model. Generic editorial content has draft/review/approval/publication states, content revisions, immutable review/audit records, AI-assistance metadata, and rights/source gates. The wisdom desk exists; the translation-intake desk is read-only. There is no localized scripture-source/concordance dashboard, no explicit 700-row concordance review API, and no per-verse verification queue/action API. The OpenAPI file does not currently document the source/edition governance routes.
- **Migration operations:** the migrator applies ordered `.up.sql` files transactionally under an advisory lock, but records filenames rather than checksums. Only migrations `001` and `007` have checked-in down scripts; the migration/recovery guides correctly warn against destructive rollback and describe forward repair for `008`. No local migration execution was possible in this environment.
- **Existing documentation:** Phase 6 and Phase 8 documents correctly state that content/rights/review gates remain open. `docs/implementation-plan.md` is stale relative to current main: it still marks already-implemented source/edition registry endpoints as TODO. `docs/repository-audit.md` is a historical empty-repository audit, not a current Phase 8 audit.

## Verified repository content counts

| Content                               | In-repository evidence                                                                                                   | Current count / status                                                                                                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canonical references                  | `src/lib/data/scripture-references.ts` generated from the 18 chapter counts                                              | 700 reference coordinates (Chapter 13 uses the 34-verse profile); these are not verse text or a verified concordance.                                                                                                                                |
| Sanskrit + IAST                       | Pinned source manifest `data/scripture/wikisource-revisions.json`; generated `wikisource-700.bundle.json` is not present | 0 bundled verse records. No source/edition text, IAST, or per-verse verification evidence is checked in. The independent-witness file is an empty template.                                                                                          |
| Translation drafts                    | `data/translations/drafts.bundle.json`; existing audit script passes structurally                                        | 2,100 / 4,200 target records: 700 each for English, Hindi, and Telugu; Kannada, Tamil, Malayalam = 0. All 2,100 are AI-assisted `draft/pending`; the bundle-level rights state is `pending`. The audit explicitly reports `publicationReady: false`. |
| Word meanings                         | Generator, token validator, audit script, and workflow exist; `data/word-meanings/drafts.bundle.json` is absent          | 0 / 2,100 target records. Generator supports six locales, but the workflow's initial default is English/Hindi/Telugu.                                                                                                                                |
| Verse explanations / practical wisdom | Reader supports approved explanation records; `src/lib/data/wisdom-drafts.ts` holds original English reflection drafts   | 24 English theme reflections, not 700 verse explanations; no Hindi/Telugu/etc. wisdom corpus or explicit verse mapping is evidenced.                                                                                                                 |
| Published scripture                   | README, source-review docs, schema gates, and public query paths                                                         | Repository documentation reports 0 verified/published verse records. No target database was inspected, so production counts are unknown.                                                                                                             |

The source manifest pins a Wikisource root revision and 18 chapter revisions and records CC BY-SA attribution. The project documents that page-level rights review, exact source concordance, independent-witness comparison, Sanskrit/IAST review, and the Chapter 13 opening-passage decision are still required. A manifest license string is not a completed legal review. The generated Sanskrit bundle and word-meaning bundle were absent, so those corpus auditors cannot establish completeness on this checkout.

## Pipelines, editorial flow, and safety findings

- Translation generation is OpenAI-compatible at the script boundary and the workflow pins Gemini's compatible endpoint. It uses schema validation, bounded retries/rate pacing, atomic checkpoint writes, selected-locale resumption, and records model/prompt/time. It currently defaults to 3 locales, has no usage/cost accounting or retry jitter, and does not implement an explicit generic-provider validation contract.
- Word-meaning generation has strict ordered token matching, schema/script checks in the generator, checkpoints, retries, and malformed-batch splitting/failure isolation. The workflow selects Gemini or NVIDIA NIM with explicit base URLs, creates a draft PR, and defaults to 3 locales. It has no OpenAI-compatible provider option, token/cost accounting, configurable concurrency, or committed result corpus. The standalone audit CLI is less strict than the generator for localized-script validation and should be unified before claiming corpus QA complete.
- Translation imports can be validated/staged into a private intake table, but the current intake UI is read-only and there is no API action to convert an intake record into an editorial draft. The word-meaning workflow has no corresponding batch-import/intake path. The generic editorial API can create word-meaning drafts manually.
- **Publication-boundary risk (baseline at `ec8b091`, mitigated below):** `src/lib/server/provisional-content.ts` imported the AI translation bundle and public chapter/verse/community pages rendered matching records as labelled provisional content. The API's published-content queries excluded these records, but visitors could still view them on the site after the bundle was merged.
- Search is routed through the backend and includes published Sanskrit/transliteration, translations, word meanings, and explanations with provenance/status joins. It uses bounded substring `ILIKE` searches; no language-aware stemming/normalization or full-text ranking is implemented. The frontend keeps a limited local catalog fallback. Offline bundle APIs are publication-gated; public rendering is now restricted to published-content API results, but full deployment/cache behavior still needs production validation.

## CI/CD, deployment, and GitHub review

- The main CI workflow has read-only content permission and runs frontend check/test/build, Wrangler dry-run, Playwright, Go race tests/vet/build with ephemeral PostgreSQL, dependency scans, and container builds.
- The manual Sanskrit workflow verifies/extracts/validates and uploads an unpublished artifact; it does not open a review PR. Translation and word-meaning workflows have explicit `actions: read`, `contents: write`, and `pull-requests: write` permissions and create draft PRs with audit artifacts. The repository Actions-permissions REST endpoints returned 403 to this session, so the setting itself could not be read; the successful generated PRs (#57 and #62) show that PR creation worked for those runs.
- No open PRs were listed during audit. Recent merged PRs #57–#62 added the generators, provider/recovery fixes, and the 2,100 translation drafts. PR #62's CI checks passed (frontend, Go, browser, security, container, and Workers preview). Several later manual word-meaning generation runs were failed and another was in progress when inspected; no provider secret was read and no model call was initiated in this audit.
- `wrangler.jsonc` configures the Worker and static assets only. Production API hosting, `API_INTERNAL_URL`, PostgreSQL, DNS, secrets, backups, monitoring, and legal review remain external operator responsibilities; no production deployment was attempted.

## Baseline checks on `ec8b091`

| Check                             | Result                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                          | Passed; npm reported 0 vulnerabilities at install.                                                                                                                              |
| `npm run check`                   | Passed with 0 errors and 3 existing unused-CSS warnings in `daily-wisdom/+page.svelte`.                                                                                         |
| `npm test`                        | Passed: 59 Vitest tests and 19 Node generator/audit tests.                                                                                                                      |
| `npm run build`                   | Passed with the Cloudflare adapter; same 3 unused-CSS warnings.                                                                                                                 |
| `npm run test:e2e -- --workers=1` | 17/18 passed. One existing responsive-layout test exceeded its 120s timeout while scanning/serializing all `body *` nodes at each resize; hosted Browser E2E for PR #62 passed. |
| Go tests/vet/build                | Not run locally: `go` is not installed. Latest-main hosted Go check passed; no local PostgreSQL database was available/used.                                                    |
| Corpus audit                      | Translation audit passed structural checks for 2,100 drafts only. Sanskrit and word-meaning audits could not run because their generated bundle inputs are absent.              |

## Post-audit implementation update

After recording the baseline above, a focused publication-boundary fix was applied in this branch:

- Removed the static translation-draft fallback from chapter, verse-reader, and community page server loads. The reader now consumes only the published-content API results; empty references stay unavailable.
- Removed the public provisional translation panel and the community correction flow that prefilled text from the draft bundle. The community API still accepts historical provisional-target submissions for already-authorized records, but no public route retrieves or renders those underlying draft texts.
- Removed the AI-assisted wisdom-draft fallback from public topic/category loading. Unpublished backend topic payloads are reduced to metadata-only stubs; detail pages require `contentPublished` before rendering body or summary. Removed the public `provisional` status/type branches.
- Kept translation and wisdom draft files unchanged as review inputs; no record was approved, rights-cleared, modified, imported, or published.
- Updated public documentation and community copy to describe the boundary. Added regression checks for unpublished API payloads, public reader/community HTML, wisdom pages, and direct requests for the draft bundle/source module; the bundle and source module return 404 in the production preview.

This is a UI/API-consumption boundary, not a rights decision or review workflow. The static draft artifacts remain in the repository and still need an authorized private review/intake path. The repository's public API publication gates remain authoritative.

### Post-change validation

- `npm run check`: passed with 0 errors and the same 3 existing unused-CSS warnings in `daily-wisdom/+page.svelte`.
- `npm test`: passed 60 Vitest tests and 19 Node generator/audit tests.
- `npm run build`: passed with the Cloudflare adapter; same 3 warnings.
- `npm run test:e2e -- --workers=1`: passed 19/19 against the production preview. The reader/community and wisdom regression tests verify draft text is absent, while direct requests for `/data/translations/drafts.bundle.json` and `/src/lib/data/wisdom-drafts.ts` return 404. A scan of the generated client/server output found no matches for the sampled English/Telugu draft text or the removed provisional module. The responsive matrix was narrowed after the exhaustive route/width scan timed out: it checks all English layouts, representative Gita/learn/daily-wisdom/settings layouts in Telugu, and wisdom layouts in the other supported locales. The diagnostic now collects only concise overflow details. This is a successful local production-preview test, not a production deployment/cache rehearsal.
- The preview logged the known `Request.cf` TLS-fetch fallback and used a default placeholder; E2E still passed. The earlier baseline at `ec8b091` remains 17/18 with the original exhaustive responsive scan timing out; hosted PR #62 E2E passed.

## Next workstream priorities

1. Implement the missing 700-reference concordance and per-verse verification API, immutable audit evidence, and localized scripture editorial desk using existing tables and roles.
2. Establish and record page-level source/license review and the Chapter 13 mapping decision; do not treat generated extraction as approval.
3. Connect translation and word-meaning draft bundles to a private, reviewable editorial intake without overwriting approved content.
4. Complete six-language translation and English/Hindi/Telugu word-meaning coverage only from verified inputs; retain separate human review and rights gates.
5. Close generation gaps (provider/model validation, usage accounting, jitter/configurable concurrency, audit parity) and make corpus/report checks part of CI.
6. Broaden responsive E2E coverage without reintroducing the slow exhaustive diagnostics, and validate remaining frontend/API/migration behavior. Production/Cloudflare/database readiness remains external and cannot be claimed from this checkout.
