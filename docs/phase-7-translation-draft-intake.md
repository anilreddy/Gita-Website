# Phase 7 — Translation draft intake

## Scope

Phase 7 imports the checked-in English, Telugu and Hindi AI-assisted translation bundle into a **private staging queue**. It does not create publishable editorial content and does not change the existing source-rights or editorial approval gates.

The intake accepts exactly 2,100 records: 700 canonical references per language. It requires the source rights state to be `pending`, and every record to remain `workflowStatus: draft`, `reviewStatus: pending`, `isAiAssisted: true`, with null reviewer fields.

## Apply migrations

Run the normal backend migration command after deployment:

```sh
cd backend
DATABASE_URL="$DATABASE_URL" go run ./cmd/migrate
```

This creates isolated `translation_draft_import_batches`, `translation_draft_intake_records` and append-only `translation_draft_intake_audit` tables. The intake records are not queried by public reader endpoints.

## Validate and stage

```sh
cd backend
go run ./cmd/translation-draft-import --validate-only --input ../data/translations/drafts.bundle.json
DATABASE_URL="$DATABASE_URL" go run ./cmd/translation-draft-import --input ../data/translations/drafts.bundle.json --actor "operator-id"
```

The importer validates the canonical 700-verse profile, three language totals, metadata, provenance, untouched pending workflow state, and unique references before opening a transaction. A bundle hash makes repeated imports idempotent. A repeat import records an audit event and inserts no duplicate rows. Existing editorial records and public content are never modified.

## Review and publication boundary

Staged records remain private intake records. The `rights_review_status` is constrained to `pending`; no approval or publication status can be assigned through this importer. The existing editorial API still requires an approved, registered source for publishable editorial content. Translation intake must be exposed through a separately authenticated editorial review interface before editors can review it. Do not copy these records into `editorial_content_items` or public translation tables until rights and editorial review have been completed through the established governance workflow.