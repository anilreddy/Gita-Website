# Database Migration Guide

## Scope and safety

The API embeds SQL migrations from `backend/internal/migrate/migrations/` and applies them in lexical filename order. The migrator serializes execution with PostgreSQL advisory lock `728140621` and records migration filenames in `schema_migrations`; the ledger insert is in the same transaction as that migration. The ledger also stores a SHA-256 checksum of each migration file and the migrator refuses to proceed if an already-recorded migration's file has changed (drift detection; pre-existing rows with no checksum are backfilled once, under the advisory lock, and that backfill is a baseline, not proof the file was unchanged before tracking began). The runner skips recorded filenames, but the SQL files themselves are not generally rerunnable (`007` creates types/tables/functions without `IF NOT EXISTS`). If schema objects exist without the corresponding ledger record, do not retry blindly—inspect the actual schema and restore/repair plan first. Use a separate schema-owner/migrator role for one-shot migration execution; application replicas use non-owner `gita_app`.

Migration 007 adds new community-owned tables, constraints, indexes, and triggers; it does not rewrite existing canonical scripture/translation rows. Migration 008 changes grants, role/function ownership, and trusted search paths rather than content records. Migration 009 enables a second, constrained suggestion target mode for provisional verse drafts while retaining the published-target rights checks and audited status transitions. This source-level compatibility review does not prove compatibility with any external database contents or custom roles; rehearse against an isolated sanitized copy before rollout.

**Never point a local/test migration command at production.** This audit did not connect to or alter any production database. Migration `008_community_privilege_hardening.up.sql` is forward-only. There is no `008` down migration. Do not execute `007_community_translations.down.sql` after 008 is installed.

## Migration inventory and noteworthy changes

- `001_core.up.sql`: baseline chapters, languages, scripture, and content tables.
- `002_scripture_provenance.up.sql`: source/edition rights, verification and import provenance, publication gates, and append-only audit history; includes review-state changes to legacy rows.
- `003_multilingual_editorial.up.sql`: editorial identities/roles/API keys, multilingual workflow and publication, revisions, review history, and typed content.
- `004_wisdom_content_types.up.sql`: typed wisdom category/topic content structures.
- `005_wisdom_discovery.up.sql`: wisdom taxonomy/discovery, editorial links, and publication constraints.
- `006_translation_draft_intake.up.sql`: reviewed draft intake and audit controls.
- `007_community_translations.up.sql`: separate community accounts, auth/session state, translation suggestions, immutable event history, and email outbox. Its down migration is destructive.
- `008_community_privilege_hardening.up.sql`: revokes runtime direct event/outbox writes and `PUBLIC` schema creation, narrows mutable columns/role attributes, hardens existing trigger search paths, assigns the suggestion audit trigger to `gita_community_audit`, and transfers legacy scripture/editorial definer functions to the bounded `gita_editorial_audit` role.
- `009_provisional_community_suggestions.up.sql`: makes `base_content_id` nullable for the provisional-target mode, adds per-user duplicate-open protection for provisional chapter/verse/language references, preserves the published-target validator on published inserts and all update transitions, and adds a separate insert validator for provisional references and verified community accounts. It grants the runtime role read-only access to canonical verse references when `gita_app` exists. It does not approve source rights or publish drafts.

Review actual SQL source and deploy diffs; this inventory is descriptive, not a replacement for migration review. Earlier migrations include data/status updates. Migration 008 needs a PostgreSQL 17 staging rehearsal and exact role/grant validation before rollout.

## Prerequisites

- Exact release commit and green Go/CI checks, including the PostgreSQL integration test.
- A recent backup or PITR point and a completed restore drill.
- A staging database created from a sanitized recent production copy.
- A maintenance/release plan, named DB owner, change approval, lock/duration estimate, and rollback/forward-fix owner.
- Separate migration and API credentials. The API role must be a restricted, non-owner role with no replication/RLS bypass, no role memberships, and no `CREATE` on `public`.
- A PostgreSQL 17 migration principal that can alter the existing trigger functions, create/configure `gita_community_audit` and `gita_editorial_audit` as `NOLOGIN`, revoke public-schema `CREATE`, and transfer function ownership. If it is not a superuser, the principal must own the affected functions/schema and be authorized to assume the appropriate audit role for ownership transfer; a DBA must pre-provision/authorize those memberships or execute the privileged steps where the managed service requires it.

## Fresh disposable database rehearsal

Provision a **throwaway** PostgreSQL 17 database and set `TEST_DATABASE_URL` locally. Never reuse a production URL. The integration test creates or prepares `gita_app` where privileges permit, applies the migration chain, and exercises least-privilege/public-read behavior. CI provides an ephemeral PostgreSQL 17 service for the same test; the Phase 7.3 base run [49524463283](https://github.com/anilreddy/Gita-Website/actions/runs/49524463283) passed. This is not evidence that a staging or production database has the same schema, role attributes, data, or backup state.

The integration test expects a fresh test database and must not be used against a shared database. After it completes, inspect the exit status and logs; no secrets should be printed. PGlite can be used for quick syntax/privilege prototyping but is not a PostgreSQL replacement.

## Staging upgrade rehearsal

1. Restore a recent sanitized production backup into isolated staging; verify row counts and application version.
2. Take a second snapshot before migration. Record Postgres version, table sizes, active sessions, and available disk.
3. Run the one-shot migrator using its migration-owner connection. Do not start an API binary that can race a migration across replicas.
4. Record duration, lock waits, warnings, and exit status. Check `schema_migrations` contains the expected filenames in order.
5. Validate `gita_app` can perform only required reads/inserts/profile/state updates. Confirm direct `INSERT` into suggestion-event and notification-outbox tables is denied, while trigger-generated writes work through the suggestion path.
6. Run the API integration suite and public/unpublished-content tests against that database. Confirm unpublished verses, translations, and wisdom do not appear through anonymous read/search APIs.
7. Run smoke tests and exercise the separate suggestion acceptance/publication boundary with staging editorial identities.
8. Confirm `gita_community_audit` is no-login/no-superuser/no-createdb/no-createrole/no-replication/no-RLS-bypass/noinherit, has no inherited memberships, cannot create in `public`, has only `INSERT` on suggestion events and the notification outbox, owns `audit_community_translation_suggestion()`, and is not granted to `gita_app` or another application role.
9. Confirm `gita_editorial_audit` has the same restricted role attributes/no inherited memberships, is not granted to `gita_app`, cannot create in `public`, owns all ten legacy scripture/editorial `SECURITY DEFINER` functions, and has only the documented bounded reads, revision/audit inserts, `UPDATE(content_id)`, and serial-sequence `USAGE` grants. It must not read audit logs or write community event/outbox rows.
10. Confirm `gita_app` has no elevated role attributes or memberships, `PUBLIC` and `gita_app` lack `CREATE` on `public`, `gita_app` does not own the schema, trigger-only helpers are not executable by `PUBLIC`/`gita_app`, `append_editorial_content_revision()` is executable by the app, and all listed definer/validation functions have `search_path = pg_catalog, public, pg_temp` (the community audit function uses `pg_catalog, pg_temp`).
11. Test API rollback to the last compatible image while keeping the expanded schema.

## Production execution checklist

Only an authorized operator, after external approval:

1. Announce the window; confirm monitoring, on-call, and abort criteria.
2. Verify the target host/database by an approved secret-safe identity check. Do not echo the connection string.
3. Take/verify the pre-change backup and confirm restore/PITR access.
4. Pause writes only if the reviewed migration requires it; migration 008's deployment plan must state the expected lock and operational impact.
5. Run the one-shot migration job with the migrator secret. Do not paste its environment or connection string into logs.
6. Confirm success and migration version; inspect grants and trigger behavior through a safe administrative query.
7. Deploy compatible API code, confirm readiness, error rates, DB pool, query latency, and outbox status.
8. Release the hold only after public-read, privacy, and editorial smoke tests pass.

## Rollback and recovery

Prefer application rollback with the expanded schema retained. Migration 008 is forward-only; do not synthesize a down migration in production. If a migration partially fails, the runner executes each migration transactionally, but the operator must confirm the recorded version and actual schema state before retrying.

Do not use 007's destructive down migration to undo 008. A data restore can remove contributions written after the backup; incident command must decide how to preserve/reconcile those records. Follow `ROLLBACK_AND_RECOVERY.md` for restore approval and communications.
