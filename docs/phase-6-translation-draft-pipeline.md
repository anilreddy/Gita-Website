# Phase 6 — Multilingual translation draft pipeline

## Purpose and boundary

This milestone adds a repeatable intake and completeness audit for the six original translation drafts: English, Hindi, Telugu, Tamil, Kannada, and Malayalam. It does not supply or fabricate verse translations, fetch third-party translations, stage database records, approve rights, or publish content.

The target is **4,200 verse-level records**: 700 canonical references in each of the six languages. The existing canonical profile is retained, including 34 references in Chapter 13. Never silently import a 701-reference numbering profile into this 700-reference project.

## Draft bundle contract

The validator expects a JSON object with:

- `schemaVersion: 1`
- `translationMethod: "original_ai_assisted_draft"`
- `source`: `editionTitle`, `sourceUrl`, `sourceRevision`, `sourceLicense`, `sourceAttribution`, and `rightsReviewStatus`
- `languages`: one metadata entry for each of `en`, `hi`, `te`, `ta`, `kn`, and `ml`, each disclosing `translationMethod: "original_ai_assisted_draft"`
- `records`: one entry per canonical verse and language, with `chapter`, `verse`, `language`, `text`, `contentOrigin: "original_ai_assisted_draft"`, `workflowStatus: "draft"`, `reviewStatus: "pending"`, `isAiAssisted: true`, and null `reviewer`/`reviewedAt`

The source rights state must be recorded accurately as `pending`, `approved`, or `blocked`. A blocked source is rejected. A pending source can be audited as a private draft input but cannot be treated as cleared for redistribution.

## Run the audit

Requires Node.js 22+.

```sh
node --test scripts/lib/translation-draft-audit.test.mjs
node scripts/audit-translation-drafts.mjs --input /path/to/drafts.bundle.json
```

The CLI writes:

- `translation-draft-audit.json`: expected/received counts, per-language coverage, missing references, and errors.
- `translation-review-register.csv`: one row per supplied translation record for native-language editorial review.

The default input path is `data/translations/drafts.bundle.json`; no such corpus is checked in by this milestone. Supply a separately prepared draft bundle when one exists. The test fixture uses synthetic test-only strings and is never a scripture source.

## Release gates remain separate

A structurally complete bundle is **not publication-ready**. Every language requires qualified native-language review for accuracy, fluency, terminology, and theological/contextual fidelity. Review decisions must be recorded against the exact content version. Source rights, Sanskrit edition verification, Chapter 13 concordance, attribution/share-alike obligations, and the existing editorial publication workflow remain independent gates.

The audit intentionally rejects records marked approved or published. It never writes to PostgreSQL and cannot change any editorial status. Only the existing rights and editorial workflow may authorize publication.
