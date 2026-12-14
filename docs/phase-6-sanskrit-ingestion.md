# Phase 6 Sanskrit ingestion

## Pinned source manifest

The source manifest is `data/scripture/wikisource-revisions.json`. It pins the Wikisource index revision and the 18 chapter revisions, records the CC BY-SA attribution requirements, and maps each chapter to the existing canonical verse count.

## Build the unpublished bundle

Requires Node.js 22 and Go 1.23+.

```sh
node scripts/import-wikisource.mjs
cd backend
go run ./cmd/scripture-import validate --input ../data/scripture/wikisource-700.bundle.json
```

The workflow first runs `scripts/verify-wikisource-revisions.mjs`. It requests the pinned root and chapter revision IDs from the Wikisource MediaWiki API and verifies that each chapter revision resolves to the exact page title in the manifest. It records page IDs, revision timestamps, SHA-1 fingerprints, content models, and stable revision URLs in `artifacts/source-integrity/wikisource-source-integrity.json`. The preflight fails closed for missing/duplicate manifest entries, mismatched page titles, missing fingerprints/timestamps, or unexpected content models. The report is metadata evidence only; it does not establish text accuracy or rights approval.

The extractor then reads the pinned revisions through the Wikisource MediaWiki API, extracts verse paragraphs by their chapter/verse markers, generates IAST mechanically, and refuses to write a bundle unless every canonical reference is present exactly once. If Wikisource markup differs from the expected paragraph/marker structure, extraction stops and reports the chapter; do not weaken the check or fill missing verses manually without documenting the editorial decision.

The same checks can be run using the manual GitHub Actions workflow **Build Sanskrit corpus bundle**. It runs source-integrity tests, verifies the 18 chapter revision mappings and root index revision, extracts and validates the unpublished corpus, and runs the Sanskrit editorial and independent-witness comparator tests. A successful run uploads the unpublished bundle, source-integrity JSON, Sanskrit audit JSON, and 700-row CSV review register in one artifact retained for 14 days.

To run the source-integrity preflight and its tests locally:

    node --check scripts/verify-wikisource-revisions.mjs
    node --test scripts/lib/wikisource-integrity.test.mjs
    node scripts/verify-wikisource-revisions.mjs

To generate the review package locally after extraction:

    node --test scripts/lib/sanskrit-audit.test.mjs
    node scripts/audit-sanskrit-corpus.mjs --input data/scripture/wikisource-700.bundle.json --out-dir artifacts/sanskrit-review

See [Phase 6 Sanskrit editorial review](phase-6-sanskrit-editorial-review.md) for the review protocol, CSV fields, Chapter 13 concordance, and release gate.

## Important editorial boundary

A successful extraction and Go validation establish only structural completeness and text-format checks. They do not establish that the transcription is textually correct, that all source-page rights conditions have been approved, or that the generated IAST is linguistically perfect.

Before staging or publication:

1. Review the exact licence notice and attribution for every pinned source page.
2. Compare all 700 verses with an independent textual witness and record variants.
3. Have a Sanskrit reviewer verify the source text and IAST, including sandhi and orthography.
4. Resolve the Chapter 13 opening-passage concordance explicitly.
5. Stage through the existing importer only after the source/rights review; keep rights and verification approvals pending until separate audited decisions.

The script does not connect to PostgreSQL, stage imports, approve rights, or publish content. It must never be treated as a publishing command.
