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

All generated records are machine-assisted drafts with review status pending. Generation does not approve or publish content. Do not commit API keys, provider credentials, or other secrets.

## Checked-in layout: the bundle is split

The generated bundle is split into a small metadata file (`source.json`) and
chapter/language chunk files (`chunks/chunk-NNN.json`), each intended to stay
under 100 KB. Regenerate the split with:

```bash
node scripts/split-word-meanings-bundle.mjs \
  --input data/word-meanings/drafts.bundle.json \
  --output-dir data/word-meanings
```

Commit every generated chunk. The canonical snapshot contains 2,099 records
(en 700, hi 700, te 699; Telugu 15.13 is intentionally absent). A partial
set of chunks is not a usable corpus.

## Website availability and fail-closed behavior

Word meanings are never shipped as public static bundles. The verse page
serves only one verse through the server-side provisional gate in
`src/lib/server/draft-word-meanings.ts`. The loader discovers checked-in
chunks automatically, but it serves **nothing** unless all 2,099 expected
records are present. This prevents a partially transferred snapshot from
being presented as complete or from silently omitting verses.

When complete, the gate serves a single record only when
`contentOrigin` is `original_ai_assisted_sanskrit_gloss`,
`workflowStatus` is `draft`, `reviewStatus` is `pending`, and
`isAiAssisted` is true. The response is whitelisted to that verse's word
items plus source attribution and marked `status: "provisional"`. The browser
never receives the whole bundle.

Do **not** re-add `static/data/word-meanings/*.json`: anything under
`static/` is served publicly and would expose every verse in a locale bundle.
These records are not published content and remain subject to editorial and
rights review.
