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


## Website availability

The reviewed-in-progress snapshot is shipped as locale-specific static bundles:

- `static/data/word-meanings/en.json`
- `static/data/word-meanings/hi.json`
- `static/data/word-meanings/te.json`

The verse reader loads only the selected locale bundle and displays the matching verse record as an **AI-assisted draft pending review**. These records are not promoted to published content or included in the published-content API. The UI retains source attribution and the pending page-level rights-review notice. Telugu 15.13 is not present in this snapshot and is intentionally shown as unavailable; do not invent a replacement gloss.
