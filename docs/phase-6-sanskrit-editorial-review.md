# Phase 6 — Sanskrit corpus quality and editorial verification

## Purpose

The extraction workflow now produces a structurally complete 700-reference bundle. This quality gate creates a repeatable review package; it does **not** certify the text, IAST, edition, or rights.

## Run locally

Requires Node.js 22+.

    node scripts/audit-sanskrit-corpus.mjs --input data/scripture/wikisource-700.bundle.json --out-dir artifacts/sanskrit-review
    node --test scripts/lib/sanskrit-audit.test.mjs

The audit writes:

- sanskrit-audit.json: machine-readable coverage, anomaly flags, limitations, and review totals.
- sanskrit-verse-review.csv: one row for each canonical reference, with source text, mechanical IAST, anomaly flags, independent-witness fields, reviewer fields, and explicit pending statuses.

The audit fails on incomplete/duplicate canonical coverage. It flags missing script content, missing Latin transliteration, non-NFC text, residual HTML/entities or verse markers, source preambles or speaker labels accidentally retained in verse text, unusual text lengths, duplicate text for human inspection, and all Chapter 13 references for concordance review. The extractor removes the known chapter-opening invocation, chapter heading, and leading speaker attribution before generating IAST; regression tests protect these boundaries. This cleanup is structural only and does not establish textual accuracy. A duplicate-text flag is a prompt for inspection, not an automatic claim of error.

## Editorial workflow

For every verse:

1. Confirm the reference and Devanagari text against the pinned Wikisource revision.
2. Compare it with an independently identified textual witness. Record the witness name, exact edition/revision/page or URL, and the comparison result.
3. Record every variant; classify it as orthographic, punctuation, sandhi, numbering, substantive reading, or unresolved. Never overwrite a source reading silently.
4. Review the generated IAST against the Devanagari. Correct it only through a versioned editorial change with reviewer attribution.
5. Record reviewer identity, review date, notes, and explicit outcome.
6. Keep rights review separate: record page-level license evidence and attribution/share-alike compliance independently of textual approval.

### Chapter 13 special handling

All 34 canonical Chapter 13 references are marked pending for concordance review. The review must determine whether the source page includes an opening question/passage outside the website's existing 34-verse numbering, and record its mapping or exclusion rationale. Do not silently discard, merge, or renumber it. If the source and canonical map cannot be reconciled transparently, the edition remains blocked.

## Status meanings

- pending: not reviewed.
- approved: reviewer explicitly approved the exact source text or transliteration revision.
- needs_changes: a discrepancy or correction is required.
- blocked: source, numbering, rights, or evidence is insufficient.
- not_applicable: field does not apply (Chapter 13 concordance outside Chapter 13).

The generated CSV initializes every editorial decision as pending. It must not be interpreted as a completed review log until actual reviewers populate it and the evidence is retained.

## Release gate

The corpus may move to a staging candidate only when all of the following are evidenced:

- Exactly 700 unique canonical references, with no missing or duplicate references.
- Every verse has a recorded independent-witness comparison and disposition.
- Every Devanagari verse has been checked by a Sanskrit reviewer.
- Every IAST line has been checked by a Sanskrit reviewer.
- Chapter 13 concordance is resolved and documented.
- All 18 pinned page revisions and their page-level rights notices are confirmed.
- Attribution, license URL, and required change notices are present.
- A final audit report and bundle SHA-256 are retained with the editorial decision.

Even then, the database import remains unpublished until the existing rights and publication approval workflow separately authorizes it. No automated audit or CI run can grant those approvals.
