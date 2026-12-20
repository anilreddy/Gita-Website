# Phase 8 — Scripture source governance & editorial operations

## Objective

Make the existing scripture provenance and multilingual editorial model operable by authorized human editors. Provide an auditable workflow for registering source material, reviewing rights and edition metadata, tracking the 700-reference concordance, recording verse-level verification, and monitoring translation review. Public scripture endpoints must continue to serve approved, published content only.

This phase is an implementation phase, not a content-publication campaign. It must not fabricate missing scripture, translations, reviewer identities, rights decisions, or evidence.

## Repository baseline

The repository already contains PostgreSQL source, edition, import, verse-revision, publication, and append-only audit tables; multilingual editorial users, role assignments, API keys, content versions, review records, and publication states; a Go API with protected bundle validation, staging, and integrity routes; and a SvelteKit wisdom editorial desk with encrypted HttpOnly sessions. The Sanskrit extraction artifact and source review documents remain unpublished and unapproved.

The missing operational surface is the source/edition and Sanskrit verification workflow. The wisdom editorial UI is not a substitute for this workflow.

## Phase 8.2 — Canonical 700-reference index

**Reference index implemented on 2026-12-14:**

- Added `src/lib/data/scripture-references.ts` as the reader's explicit source for the traditional 700 chapter/verse coordinates.
- The index is generated from the existing 18 chapter counts and records the pinned root revision (407843) plus the corresponding pinned chapter revision for each reference.
- Chapter pages now render their verse-reference cards from this index rather than generating unlabelled numbers locally.
- Added automated tests for exactly 700 unique references, all 18 chapter counts, pinned chapter revisions, and the Chapter 13 34-reference convention.
- This index contains reference coordinates and provenance links only. It does not contain Sanskrit text, transliteration, translations, or commentary. No human editorial approval is required to publish these bare reference coordinates under the requested scope.

**Numbering note:** This profile uses the 700-reference convention with 34 references in Chapter 13. Some editions number the opening question as 13.1 and therefore use 35 references in Chapter 13 (701 total); those numbering profiles must not be mixed silently.

**Open editorial decision (2026-12-20):** Whether to retain the 34-reference Chapter 13 profile or adopt the 35-reference profile remains an open editorial decision, pending the persisted source-to-canonical concordance and a reviewer ruling. The 34-reference profile is the current working convention only — it matches the pinned Chapter 13 page, which opens directly at 13.1 ("इदं शरीरं…") with no opening question — and must not be treated as a final ruling on the numbering.

## Implementation status — 2026-12-14

**Phase 8.1 backend registry slice committed to `main`:**

- Authenticated editorial routes now list and register scripture sources and editions, and record separate rights and edition review decisions.
- New source and edition registrations are always pending; edition registration requires an already rights-approved source.
- Rights and edition review require the scriptural-reviewer role (or administrator through the existing role model), a different actor from the registrant, and non-empty rationale/evidence. Edition decisions also require a method.
- The implementation uses the existing immutable provenance tables and database audit triggers; provenance metadata is not edited in place.
- Added store validation tests for HTTPS provenance URLs, pinned source revision, and IAST metadata.

**Read-only content audit utility (incremental Phase 8.4 work):**

- `npm run audit:phase8` (or `node scripts/audit-phase8-content.mjs`) reports the canonical 700-reference profile, pinned chapter revision anchors, draft coverage and safeguards, source snapshots, word-token alignment, daily-quote references, source-hash consistency, and the intentionally missing Telugu word-meaning record at 15.13.
- A report can be saved outside `data/` and `static/data/` with `--json-out artifacts/phase8-content-audit.json`; content input trees are protected from report overwrites. `--as-of` provides a deterministic clock for timestamp diagnostics.
- A missing Sanskrit source bundle is reported as `blocked_source_bundle_missing` (exit 2). The currently absent `data/scripture/wikisource-700.bundle.json` therefore prevents any claim that the 700 Sanskrit texts, their IAST, or verse-level source mapping were audited.
- Structural checks do not provide semantic translation review, source-rights approval, independent-witness verification, reviewer evidence, or publication readiness. Draft records remain draft-only.

**Still not implemented:** the persisted 700-row source-to-canonical concordance and verse-verification workflow, Phase 8.3 localized editorial dashboard, and the remaining Phase 8.4 API authorization/integration/Playwright validation and deployment checks. No source rights or edition decisions have been made by this code change, and no scripture has been imported or published.

## Phase 8.1 — Source and edition registry

- List and inspect registered sources and editions, including provenance, immutable source revision, retrieval date, digest, license, attribution, rights evidence, and review state.
- Register sources as pending only. Registration must not imply rights approval.
- Record rights decisions (approved or rejected) with authenticated reviewer identity, timestamp, non-empty rationale, and evidence reference.
- Register editions as pending only, preserving edition statement, publisher, year, reference, pinned revision, textual basis, numbering convention, and IAST scheme.
- Record edition verification/rejection with reviewer, timestamp, method, evidence, and rationale.
- Keep provenance immutable. Corrections create a new source/edition record rather than rewriting history.
- Enforce role separation: writers cannot approve rights or editions; publishers cannot self-approve content they authored.

### API design

Add authenticated endpoints under /api/v1/editorial:

- GET /scripture/sources
- POST /scripture/sources
- POST /scripture/sources/{id}/rights-review
- GET /scripture/editions
- POST /scripture/editions
- POST /scripture/editions/{id}/verification-review

Use the existing editorial bearer-key authentication, identity, role model, request bounds, and append-only audit patterns. Individual editorial accountability must not be replaced by the general admin token.

## Phase 8.2 — Canonical concordance and verse verification

- Store an explicit source-to-canonical mapping for all 700 references, including the Chapter 13 introductory passage/numbering decision.
- Validate one-to-one canonical coverage, no duplicates, no missing references, no silent renumbering, and deterministic source-reference mapping.
- Record verse-level decisions with reviewer, timestamp, verification method, evidence, and notes.
- Keep Sanskrit text and IAST revisions immutable after staging; corrections create a new revision.
- Expose progress by chapter and overall: pending, verified, rejected, and unresolved discrepancy counts.
- Do not mark the full edition verified until all 700 canonical references and the concordance are reviewed and the edition-level gate is satisfied.

## Phase 8.3 — Editorial operations dashboard

Add a localized /[locale]/editorial/scripture workspace using the existing encrypted editorial session. It should provide:

- Source and edition registry with status filters.
- Rights and edition review queues with evidence visible before a decision.
- Concordance coverage and Chapter 13 exception status.
- Sanskrit/IAST verification progress by chapter.
- Translation coverage and review progress by language and content type.
- Clear blocked/pending/approved indicators and next-action ownership.
- Audit history for decisions and immutable revision references.

All mutations must be server actions calling the authenticated Go API. Never expose editorial tokens to the browser.

## Phase 8.4 — Reporting, safety and release validation

- Add deterministic JSON integrity/completeness reports and exportable CSV summaries without secrets or private reviewer credentials.
- Add unit, integration, API authorization, role-separation, audit immutability, and Playwright accessibility tests.
- Verify that missing, pending, rejected, or rights-uncleared content stays absent from public scripture, search, and offline endpoints.
- Keep offline bundles restricted to complete, verified, rights-cleared published content.
- Document a safe operator workflow and rollback/recovery procedure.

## Security and governance requirements

- Default deny for every editorial mutation.
- Authenticate each mutation with the existing individual editorial identity.
- Enforce role checks in the Go service and database transaction; hiding UI controls is not authorization.
- Require a non-empty reason/evidence for every rights, edition, concordance, and verse-review decision.
- Keep audit records append-only and include actor/request identifiers where available.
- Do not allow the same person to satisfy independent review gates where separation of duties is required.
- Do not log bearer tokens, session cookies, raw source credentials, or private notes.
- AI-assisted drafts must never count as evidence of human review.

## Acceptance criteria

- A source can be registered but remains pending until a separately audited rights decision.
- An edition can be registered but remains pending until a separately audited verification decision.
- Only rights-approved sources and eligible editions can be used downstream.
- All 700 canonical references have explicit concordance state; Chapter 13 treatment is visible and never silently normalized.
- Every verse verification decision has a reviewer, timestamp, method, evidence, and audit record.
- Role tests prove writers cannot approve source rights or edition verification and users cannot approve their own content where independent review is required.
- Dashboard totals match API/database integrity reports.
- Public scripture, search, and offline endpoints continue to return no unapproved content.
- CI passes frontend checks, unit tests, Go race tests/vet/build, Playwright E2E, and security checks.
- No production deployment, rights approval, content verification, or publication is claimed merely because code and CI pass.

## Explicitly out of scope

- Automatically approving any source, edition, verse, translation, or license.
- Treating an ancient-work/public-domain assertion or repository code license as text redistribution permission.
- Importing copyrighted modern translations.
- Publishing incomplete or unreviewed scripture to make progress indicators appear complete.
- Configuring Cloudflare, API hosting, PostgreSQL, DNS, secrets, monitoring, or backups in the user's accounts.
