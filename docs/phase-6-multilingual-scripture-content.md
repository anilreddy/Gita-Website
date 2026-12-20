# Phase 6 — Multilingual Bhagavad Gita corpus (planned scope)

## Decision record

- Canonical website structure: **18 chapters, 700 numbered verses**.
- Supported display languages (planned target, not current coverage — see Current status): Sanskrit (Devanagari source), English, Telugu, Hindi, Kannada, Tamil, Malayalam.
- Existing chapter/verse URLs, bookmarks, progress references, and search references remain stable.
- Sanskrit is the source text. Transliteration is a reading aid and must never replace the canonical Sanskrit.
- Translations, word meanings, and explanations are separate editorial content types with independent provenance and review status.
- No unverified or AI-generated text may be represented as a verified scripture quotation.

## Scope

For every canonical verse reference:

1. Sanskrit text in Devanagari, with source edition and verse-level verification evidence.
2. IAST transliteration generated from the verified Sanskrit text and checked for diacritics and sandhi.
3. Original, plain-language meaning in English, Telugu, Hindi, Kannada, Tamil, and Malayalam.
4. Word-by-word glosses in the selected display language, retaining the Sanskrit lemma and grammatical/contextual notes.
5. A concise contextual explanation in the selected display language, clearly labeled as interpretation rather than scripture.
6. Attribution, source/license metadata, editorial version, reviewer, review timestamp, and publication state.

For every chapter:

- Localized chapter title and introduction.
- Chapter summary and key teachings.
- Learning objectives and key concepts.
- Verse navigation and links to relevant topics.
- Chapter-level completion and reading-progress integration.

## Critical textual convention

The 700-verse convention differs from some digital datasets that enumerate 701 records. The common discrepancy concerns whether the introductory question in Chapter 13 is counted as a numbered verse. The project must not silently drop a record or renumber verse references.

Before importing scripture, the editorial team must approve a written concordance that maps every source-edition verse to the site's 700 canonical references. The concordance must identify the treatment of the Chapter 13 introductory passage, preserve its text as an explicitly labeled unnumbered/introductory passage if the selected edition supports that treatment, and document any other edition-specific differences. All 700 canonical references must have exactly one verified Sanskrit record.

## Source and rights gate

The existing `docs/scripture-source-review.md` records why currently inspected datasets are leads rather than an approved edition. A software repository license is not automatically proof of the edition identity or textual accuracy of its contents.

Before corpus staging, record and review:

- Exact edition title, editor/translator, publisher, publication date, edition/printing, and verse-numbering convention.
- Source URL, immutable revision or archival identifier, retrieval date, and file-level digest.
- Text-specific redistribution license or written permission for the exact Sanskrit and transliteration files.
- Required attribution and any share-alike, non-commercial, or other conditions.
- A documented comparison method and discrepancy log against an identified witness/edition.
- Reviewer identity, decision, and date for the source and the 700-reference concordance.

Translation and commentary rights are assessed separately. Modern published translations must not be copied merely because the underlying ancient work is public domain. The six language renderings in this project should be newly written, reviewed translations with clear provenance; AI assistance, if used for drafts, must be disclosed and must not satisfy human review or publication approval.

## Import and publication workflow

1. **Source approval:** approve the exact Sanskrit edition and redistribution rights.
2. **Concordance:** produce a deterministic 700-reference mapping; validate all chapter counts against the existing canonical map.
3. **Sanskrit staging:** import source text as unpublished revisions; compute hashes; run Unicode, verse-count, duplicate, missing-reference, and chapter-boundary checks.
4. **Textual verification:** compare every Sanskrit record against the approved edition and record reviewer evidence.
5. **Transliteration:** generate IAST from the verified Sanskrit revision; validate diacritics and review exceptions.
6. **Translation drafting:** create original meanings for all six languages; store each language/version independently.
7. **Editorial review:** native-language review for accuracy, fluency, theological neutrality, and consistency; record reviewer decisions.
8. **Gloss and explanation:** create word meanings and contextual explanations as separately attributed interpretive content; review independently.
9. **Publication:** publish only records whose source rights, canonical mapping, textual verification, and language review gates are approved.
10. **Release audit:** generate a completeness report by chapter, verse, language, content type, source, and review status.

The existing provenance-aware importer and editorial publication gates remain authoritative. Do not bypass them or seed scripture directly through migrations.

## Data and API expectations

Use the existing Go/PostgreSQL content model and SvelteKit API client wherever possible. Avoid a second scripture store or hard-coded verse arrays in page components.

The API must support:

- Chapter list and localized chapter metadata.
- Chapter verse list and individual verse retrieval.
- Published translation by verse and locale.
- Word meanings and explanations by verse and locale.
- Chapter introduction/summary by locale.
- Source attribution and editorial status appropriate to public display.
- Search across Sanskrit, transliteration, translations, glosses, and explanations.
- Manifest/completeness data for offline content packs.

Use stable canonical identifiers `chapter.verse`; retain current locale route conventions and local-first bookmarks/progress. Offline packs must include only published, rights-cleared records and must be versioned.

## Rollout plan

### 6.1 — Source and canonical mapping
Approve the Sanskrit edition and rights; create the 700-reference concordance and a machine-readable validation report. No public content release.

### 6.2 — Sanskrit and transliteration corpus
Stage all 700 Sanskrit records and IAST; complete source-level verification and editorial approval. Publish only after the full gate passes.

### 6.3 — English
Draft and review all 700 original English meanings, chapter introductions/summaries, word glosses, and explanations.

### 6.4 — Telugu and Hindi
Draft and review complete Telugu and Hindi content independently with native-language reviewers.

### 6.5 — Kannada, Tamil, and Malayalam
Draft and review complete Kannada, Tamil, and Malayalam content independently with native-language reviewers.

### 6.6 — Reader experience and offline
Complete multilingual reading UI, parallel language selection, transliteration toggle, word meanings, commentary separation, cross-language search, offline packs, and accessibility verification.

## Acceptance criteria

- Exactly 18 chapters and 700 stable canonical verse references.
- The approved concordance accounts for every source record, including the Chapter 13 numbering difference; no silent omission or renumbering.
- No duplicate or missing canonical Sanskrit references.
- Every published Sanskrit verse has an approved source, rights record, verification evidence, and content digest.
- Every published language translation is independently versioned, attributed, and reviewed by a qualified reviewer.
- Scripture, translation, word gloss, and interpretation are visually distinguished.
- Missing or pending content is shown as pending; it is never filled with fabricated placeholder scripture.
- Search, bookmarks, recent activity, learning paths, and reading progress continue to use stable chapter/verse references.
- Offline downloads contain only published, rights-cleared content and can be updated safely.
- Completeness reports show counts by chapter, language, and content type; publication is blocked when any required gate fails.
- Automated tests cover canonical mapping, import integrity, locale coverage, publication gates, API behavior, and offline manifest integrity.

## Current status

This document records the approved product scope and implementation sequence. It does **not** claim that the corpus has been imported or translated. At the time of this plan, the repository's source review records zero verified/published scripture records. The first implementation milestone is source/edition approval and the 700-reference concordance; content must not be fabricated to make the completeness dashboard appear full.

Actual status (2026-12-20): AI-assisted draft bundles exist only for English, Hindi, and Telugu — `data/translations/drafts.bundle.json` and `data/explanations/drafts.bundle.json`, 700 records per language, all with review status `pending`. Word meanings also exist as AI-assisted drafts (2,099 records: en 700, hi 700, te 699, with te 15.13 intentionally absent), checked in as the split bundle `data/word-meanings/source.json` + `chunks/chunk-NNN.json`. No Kannada, Tamil, or Malayalam content has been generated. **0 of 700 verses are verified or published in any language.** The Sanskrit source bundle the workflows expect (`data/scripture/wikisource-700.bundle.json`) is not present in the repository, so the corpus cannot be validated or regenerated from the repo as it stands.
