# Phase 6 — Independent Sanskrit witness comparison

## Current decision

The Sanskrit Wikisource transcription is the extraction source, not an independently verified edition. The repository's source review identifies a GRETIL BORI-based transcription as a possible comparison witness, but its exact reuse/permission terms are unresolved. It is a research lead only; no GRETIL text is bundled or copied by this feature.

Do not describe a source as independent until its edition identity and textual lineage have been checked. Two websites reproducing the same upstream transcription are not independent witnesses.

## Witness input contract

Start from \`data/scripture/independent-witness-template.json\`. Obtain and review a witness lawfully, then populate its metadata and exactly 700 records:

- \`chapter\`: website canonical chapter number, 1–18.
- \`verse\`: website canonical verse number for that chapter.
- \`devanagari\`: witness reading only; do not mix commentary, translation, footnotes, or source markers into the field.
- \`witness\`: title, publisher, edition statement, year, stable source URL/revision, textual basis, numbering convention, permission evidence, and access date.

Keep the witness file outside the repository unless its redistribution rights explicitly permit committing it. A local file can be supplied to the comparison CLI without adding it to Git.

## Run

Requires Node.js 22+.

    node --test scripts/lib/witness-compare.test.mjs
    node scripts/compare-sanskrit-witnesses.mjs \
      --primary data/scripture/wikisource-700.bundle.json \
      --witness /secure/path/independent-witness.json \
      --out-dir artifacts/witness-comparison

Outputs:

- \`witness-comparison.json\`: provenance, method, totals, per-reference comparison, and SHA-256 of each compared text.
- \`witness-comparison.csv\`: review worksheet for all 700 references.

The comparator refuses to generate comparisons if either input has a missing, duplicate, invalid, or empty canonical record. It does not infer or repair numbering.

## Classification

- \`exact_match\`: NFC-normalized readings match after whitespace collapse.
- \`punctuation_or_spacing_only\`: readings match after punctuation and danda normalization.
- \`orthographic_variant_review\`: readings match only after a limited normalization of anusvara/chandrabindu, avagraha, or nukta.
- \`textual_difference_review\`: readings still differ after those mechanical normalizations.

These labels are triage only. Even an exact match is not proof of correctness or independence. Orthographic normalization can conceal meaningful editorial distinctions; therefore every non-exact row remains a human review item, and reviewers must inspect the original source images/pages.

## Human disposition

For each row, the reviewer must record one of:

- \`accepted_same_reading\`
- \`accepted_orthographic_variant\`
- \`accepted_substantive_variant\`
- \`needs_second_witness\`
- \`blocked_source_or_numbering\`

Record reviewer identity, date, notes, witness page/folio/section, and any variant rationale. Never replace the selected source reading automatically. Preserve both readings and document the editorial decision.

## Chapter 13

The website's canonical map has 34 references in Chapter 13. A witness may number the opening question or other passages differently. If the witness cannot be mapped transparently, stop comparison for that chapter and document the concordance separately. Do not omit, merge, or renumber verses to force a 700-row match.

## Rights and release gate

Comparison access does not itself grant redistribution permission. Keep witness text in a private/local input unless the exact content license or permission allows repository storage and downstream distribution. The final release requires a human-reviewed comparison for all 700 references, documented Chapter 13 concordance, verified Wikisource page revisions, page-level rights review, and the existing unpublished import approval process.
