# Bhagavad Gita source gate — Phase 2

**Decision: blocked for publication.** No Sanskrit verse or translation was imported into this repository. Phase 1 chapter counts are navigation metadata, not a verified edition. The Phase 2 importer intentionally has no bundled scripture fixture or seed data.

## Requirements before publication

For one selected text edition, the project must record and independently review:

- the printed/digital edition statement, publisher, date, reference, and numbering convention;
- the precise source and source revision or retrieval date;
- the license/permission that applies to the exact Devanagari and Roman text being redistributed, with required attribution and any non-commercial/share-alike limits;
- a repeatable textual verification method, including all 700 references and the editorial/reviewer record;
- a content digest and an integrity report for the exact staged bundle.

A repository-wide software license, an ancient-work public-domain claim, or a reference to an edition is not by itself proof that a particular transcription follows that edition or that the transcription may be republished.

## Findings recorded on 2026-12-14

## Phase 6 source decision — Sanskrit Wikisource

**User-approved starting source:** Sanskrit Wikisource's Bhagavad Gita transcription, pinned to the page revision `oldid=407843` (the page identifies its last edit as 2025-03-24). The source page lists all 18 chapter links and states that the text is available under the Creative Commons Attribution-ShareAlike licence. The project will use **CC BY-SA 4.0** attribution/share-alike handling for this transcription, subject to confirmation of the exact licence version and applicable page-level terms at bundle creation.

- Source page: <https://sa.wikisource.org/wiki/भगवद्गीता>
- Pinned revision: <https://sa.wikisource.org/w/index.php?title=भगवद्गीता&oldid=407843>
- Licence: <https://creativecommons.org/licenses/by-sa/4.0/>
- Attribution to retain: Sanskrit Wikisource contributors; Bhagavad Gita (भगवद्गीता); pinned page revision and each chapter page revision used; retrieval date; CC BY-SA 4.0; link to licence; note any changes.
- This is a **digital transcription**, not a claim that Wikisource itself is a critical printed edition. The source text remains subject to the same share-alike obligations when adapted. The site's own original translations and explanations must be separately authored and their licence/provenance recorded.

### Conditions before importing or publishing

1. Fetch and pin the revision IDs for all 18 chapter pages; do not rely on the mutable current page.
2. Extract verse text only (exclude navigation, commentary, page notes, and colophons) while preserving source attribution and exact wording.
3. Produce a deterministic source-to-canonical concordance for the site's existing 700 references. Explicitly record how the Chapter 13 opening/numbering is represented; never silently discard or renumber a source passage.
4. Compare the complete 700-reference corpus against an independent textual witness and log every discrepancy. A structural count alone is insufficient.
5. Run the existing bundle validator and retain its report and SHA-256 digest.
6. Stage as unpublished content. Rights approval, edition verification, and per-verse editorial verification remain separate audited decisions; no automatic publication.

**Current status:** the user has approved this source as the starting transcription. No verses have yet been fetched, imported, verified, or published by this decision record. The publication gate remains blocked pending the conditions above.


### `gita/gita`

- Repository: <https://github.com/gita/gita>
- Inspected revision: `c6fce39595445768876ddbb8d1268a9c935e1d2b` (shallow-clone HEAD; dated 2023-01-29 in the inspected clone).
- `LICENSE` is Unlicense, which is a clear reuse grant for the repository material.
- `data/verse.json` contains 701 verse records. The inspected repository does not identify a printed recension/edition or a verse-by-verse checking procedure. Its chapter-13 numbering cannot be used as the Phase 1 700-reference map without a documented editorial choice.
- **Disposition:** useful licensing lead, not an edition-verified publication source.

### GRETIL BORI witness

- GRETIL mirror: <https://github.com/INDOLOGY/GRETIL-mirror>
- Inspected mirror revision: `0baf718d8e450821eb0403c03aacc9a4a82316d7` (2026-02-21).
- The legacy `bhgce__u.htm` header says the text is based on the BORI edition of the Mahabharata, entered by Muneo Tokunaga et al. and revised by John Smith. It also says the file is for reference purposes only and that copyright/usage terms follow the source file; that source-file permission was not established in this review.
- The TEI witnesses `sa_bhagavadgItA-comm` and `sa_bhagavadgItA-4comm` identify Gaudiya Grantha Mandira as data-entry contributor and state CC BY-NC-SA 4.0. They are comparison witnesses containing/commenting on the Sanskrit, not a general-purpose commercial-use permission for the Gita transcription.
- **Disposition:** bibliographic/verification leads only. No GRETIL text was copied into the website or importer.

### `viveksarita` / Wisdom Library

- Repository: <https://github.com/namaserajesh/viveksarita>
- Inspected checkout HEAD: `2f7a630ab1fc3d53040dd90f7ccc41ee0bd90320` (2026-12-14).
- The checked-in `LICENSE` is CC BY-SA 4.0. Its README says the Gita Sanskrit base is `gita/gita` (Unlicense), with the GRETIL witnesses used for comparison and not stored. It describes Gita Press as a reference/witness, not a freely redistributed source text. It reports 658 exact GRETIL matches, 37 readings requiring editorial explanation, and five grouped references; those are repository-author claims, not an independent re-verification by this project.
- The README states that version 1.0.0 (2026-11-15) released its texts, meanings, and documentation under CC BY-SA 4.0, and separately says post-release work in several named site/tool/design areas is all-rights-reserved. The exact license status of later Gita-text corrections must be tied to the exact release/commit rather than inferred from the repository's current license file.
- The text also documents copyrighted Gita Press books as comparison-only witnesses. It is not a single transcription demonstrably taken from one openly reusable printed edition: its stated base is `gita/gita`, and its reference/witness policy combines several sources.
- **Disposition:** valuable audit/provenance research, but not selected as the Phase 2 edition. Edition identity and exact applicable rights for the target revision are not sufficiently settled.

### `Dharma Library`

- Repository: <https://github.com/ramnath086/dharma-library>
- Its Bhagavad Gita `work.json` describes a BORI/GRETIL basis, Gita Press numbering reference, and public-domain Sanskrit; the repository's MIT code license is not itself a text-specific license. The dataset history inspected for the Gita says it derived Sanskrit from `gita/gita` and compared it with GRETIL; the checked-in content includes other language work and metadata with separate terms.
- The actual GRETIL files referenced above carry CC BY-NC-SA 4.0. The work manifest's broad public-domain statement does not resolve the permissions applicable to every digital witness/transcription, and the `gita/gita` base still lacks an edition statement.
- **Disposition:** not imported. The source/edition and rights claims need independent, content-level verification.

## Publication gate outcome

As of this report, **0 of 700 scripture records are verified or published**. The `verses` table remains without a Phase 2 corpus. New imports are staged as unpublished revisions with pending source rights and pending editorial verification; publication requires the database gate to see approved source rights, a verified edition, all 700 distinct references, and verified per-verse revisions. A 700-reference integrity pass checks structure only—it does not establish textual correctness or legal clearance.

No translation, commentary, or word gloss was imported. No AI-generated scripture or translation was used. Chapter-13 numbering remains the existing Phase 1 reference map, not evidence of edition completeness.
