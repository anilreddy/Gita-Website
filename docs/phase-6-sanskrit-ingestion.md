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

The extractor reads the pinned revisions through the Wikisource MediaWiki API, extracts verse paragraphs by their chapter/verse markers, generates IAST mechanically, and refuses to write a bundle unless every canonical reference is present exactly once. If Wikisource markup differs from the expected paragraph/marker structure, extraction stops and reports the chapter; do not weaken the check or fill missing verses manually without documenting the editorial decision.

The same extraction and validation can be run using the manual GitHub Actions workflow **Build Sanskrit corpus bundle**. A successful run uploads an unpublished bundle retained for 14 days. The workflow also runs the Sanskrit editorial audit and its unit tests, then includes the JSON audit and 700-row CSV review register in the same artifact.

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
