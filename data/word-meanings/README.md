# Word-meaning draft output

This directory is the canonical output location for the generated Sanskrit word-meaning draft bundle.

## Generate or resume

Run from the repository root:

```bash
node scripts/generate-word-meaning-drafts.mjs \
  --languages "en,hi,te" \
  --input data/scripture/wikisource-700.bundle.json \
  --output data/word-meanings/drafts.bundle.json \
  --batch-size 2 \
  --min-interval-ms 12000
```

The generator reads an existing `drafts.bundle.json`, validates its source-bundle hash and language selection, skips verse-language records already present, and atomically rewrites the bundle after each completed task. Keep this file in place to resume interrupted generation.

## Generated content and Git

The JSON bundle is generated output and is not created by checking out the repository. This README keeps the output directory visible in GitHub before the first generation run. After generation, review the bundle and commit it when appropriate.

All generated records are machine-assisted drafts with review status pending. Generation does not approve or publish content.

Do not commit API keys, provider credentials, or other secrets.

## Checked-in layout: the bundle is split

The single generated bundle (`drafts.bundle.json`, ~7 MB, 2,099 records) is
too large to push through the GitHub connector in one call, so the checked-in
representation is split — the split is lossless, every record is preserved:

- `source.json` — the shared bundle metadata (schema version, generation
  method, source bundle hash, source/licence/attribution, languages).
- `chunks/chunk-NNN.json` — the records in chapter/language order, each file
  kept under 100 KB so it can be pushed through the connector.

Regenerate the split from a generated bundle with:

```bash
node scripts/split-word-meanings-bundle.mjs \
  --input data/word-meanings/drafts.bundle.json \
  --output-dir data/word-meanings
```

Commit the resulting `source.json` and `chunks/` files, not the single
`drafts.bundle.json` — the website loader, the audit scripts and the tests
all read the split form. The generator still writes a single bundle as its
working output; run the split step before committing a regenerated bundle,
or newly generated records will not be served.


## Website availability

Word meanings are **not** shipped as public static bundles. The canonical
bundle is the server-only split bundle in this directory (`source.json` +
`chunks/chunk-NNN.json`, all locales, one record per verse-language), and
the verse page serves a single
verse through the server-side provisional gate in
`src/lib/server/draft-word-meanings.ts` — the same pattern as translations
(`src/lib/server/provisional-content.ts`) and simple explanations
(`src/lib/server/draft-explanations.ts`). The gate only serves a record when
`contentOrigin` is `original_ai_assisted_sanskrit_gloss`,
`workflowStatus` is `draft`, `reviewStatus` is `pending`, and
`isAiAssisted` is true; the served record is stamped `status: "provisional"`
and whitelisted to that verse's word items plus source attribution. The
browser never receives the whole bundle, and the component
(`src/lib/components/scripture/DraftWordMeanings.svelte`) performs no fetch.

Do **not** re-add `static/data/word-meanings/*.json`: anything under
`static/` is served publicly, so a locale bundle there would again expose
all 700 verses (and any future non-draft record) to any browser request.
The verse reader displays the matching verse record as an **AI-assisted
draft pending review**. These records are not promoted to published content
or included in the published-content API. The UI retains source attribution
and the pending page-level rights-review notice. Telugu 15.13 is not present
in this snapshot and is intentionally shown as unavailable; do not invent a
replacement gloss.
