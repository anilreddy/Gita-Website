# Phase 9.1 — Canonical Sanskrit source recovery

## Purpose

The Phase 9 verifier expects a pinned Sanskrit bundle at `data/scripture/wikisource-700.bundle.json`. This repository does not currently contain that file. This recovery utility retrieves the Sanskrit Wikisource index and its chapter pages through the MediaWiki API, extracts only verse lines carrying chapter/verse markers, generates IAST transliteration from the Devanagari text, and records the exact revision ID and timestamp for every source page.

Primary source: https://sa.wikisource.org/wiki/भगवद्गीता

The page transcription is shared under CC BY-SA 4.0 according to its page notice. Attribution: Sanskrit Wikisource contributors. Preserve attribution and ShareAlike requirements. The generated bundle deliberately keeps `rightsReviewStatus: pending`; automated recovery does not grant editorial, legal, or publication approval.

## Local execution

Requires Node.js 22.19 or newer.

```sh
node scripts/recover-canonical-sanskrit.mjs --output /tmp/wikisource-700.bundle.json
```

The default output is `data/scripture/wikisource-700.bundle.json`. Existing files are never overwritten unless `--force` is explicitly supplied. The script fails closed unless it extracts exactly 700 verses across the repository's canonical 18-chapter verse counts. It records root and chapter revision IDs in the source metadata.

The transliteration is generated mechanically and is a reading aid, not an independent scholarly edition. It must not be treated as a second witness for the Devanagari source.

## GitHub Actions

Run **Phase 9.1 canonical Sanskrit recovery and multilingual audit** manually.

- `source-only`: recover the source and run deterministic validation without AI calls.
- `pilot`: recover the source, then evaluate references 1.1, 2.47 and 18.66 across selected verification locales.
- `full-ai`: recover the source and run the complete AI audit for all selected draft content records.

AI modes require at least one configured provider secret. Model names are read from repository variables. API keys remain in Actions secrets and are never written to reports or committed files.

The workflow uploads the recovered source bundle, reports and resumable state as a 30-day artifact. Review page revisions and rights metadata before committing the bundle. The workflow does not edit source content, apply correction proposals, approve rights or publish content.

## Validation

Extraction tests cover Devanagari verse-marker parsing, duplicate detection, chapter filtering and IAST transliteration. Full chapter-count validation runs before any output file is written.
