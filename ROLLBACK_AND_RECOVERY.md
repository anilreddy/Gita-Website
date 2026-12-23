# Rollback and Recovery

## Authority and safety

Only the named incident/release owner and database owner may authorize a production rollback or restore. This guide describes decision points; it does not authorize a production action. This assessment did not access, verify, modify, or deploy any production service and did not verify a target backup or restore point. Never paste credentials, connection strings, backup identifiers that disclose sensitive information, or user data into incident chat.

## Preferred rollback order

1. **Stop further rollout.** Pause canary/replica expansion and capture sanitized logs, release SHA, timestamps, migration version, and request IDs.
2. **Protect data.** If there is suspected corruption or unauthorized publication, disable affected write/publication paths through approved controls and preserve database logs/backups.
3. **Assess compatibility.** Identify whether the issue is Worker-only, API-only, schema-related, or data/privacy-related.
4. **Rollback the application first.** Return the Cloudflare Worker/API to the last known-good compatible release. Keep additive/forward-only schema changes in place unless the database owner approves a separate plan.
5. **Verify service and privacy.** Run public/unpublished-content, auth, editorial, and health checks; confirm no unintended canonical content was published.
6. **Communicate and monitor.** Notify the incident owner/stakeholders through approved channels and observe alerts until stable.

## Schema changes

Migration execution is transactional per migration, but previously committed migrations are not automatically reversed if a later migration fails. The runner records each migration filename with a SHA-256 checksum of the applied file in `schema_migrations` and refuses to start when a recorded checksum no longer matches the file (drift). Rows recorded before checksum tracking have a NULL checksum and are backfilled with the current file hash as the drift-detection baseline on the next run; that backfill does not prove the file was unchanged before tracking began. Inspect both the ledger and actual schema state using an authorized database operator before retrying or applying a forward fix. The assessment verified no target database or backup state.

Migrations `008_community_privilege_hardening.up.sql` and `010_assistant_rate_limits.up.sql` are forward-only: there is no down migration for either. Do not create an ad hoc down migration for 008 or 010, and do not run migration 007's destructive down script while 008 is installed. If a privilege or rate-limit change breaks the service, restore service through a reviewed forward fix or a compatible application version; preserve the stricter grants and limits where possible.

Older down migrations may drop tables or discard community data. Never run them as a routine app rollback. Require a verified backup, explicit data-owner approval, maintenance window, tested recovery plan, and a written assessment of contributions, audit events, and notifications created since the backup.

## Database restore/PITR decision

Restore only when application rollback or forward repair cannot contain data corruption, loss, or compromise. Before restore, establish:

- Incident lead and database owner approval, impact/legal review, recovery point/time, and acceptable RPO/RTO.
- Backup integrity and restore rehearsal results.
- Exact affected window and expected loss of suggestions, editorial events, auth/session state, and outbox records after the restore point.
- Plan to reconcile external SMTP deliveries and avoid duplicate/incorrect notifications.
- Read-only snapshot of the affected database where permitted and chain-of-custody requirements.
- Communication plan for community contributors if their submissions or account state may be lost.

Perform restore to an isolated target first when feasible, validate integrity, grants, migrations, public-read privacy, and editorial boundaries, then use the provider's approved recovery/cutover procedure. Do not overwrite the only copy of the affected database. After recovery, rotate only credentials confirmed exposed, under separate approval; this audit does not authorize credential rotation.

## Frontend/API rollback

- Cloudflare Worker: select the last reviewed compatible deployment using the platform's approved deployment/version controls. Verify the rollback is still compatible with database schema and environment bindings. No deployment was performed by this audit.
- Go API: deploy the prior immutable image tag/digest. Do not rebuild an old commit with unpinned mutable dependencies during an incident.
- Keep `API_INTERNAL_URL`, allowed origins, secure-cookie policy, and secrets aligned with the restored version. Change platform settings only with explicit operator approval.
- Confirm health/readiness, anonymous public reads, private-content isolation, contribution behavior, editorial authorization, and outbox delivery after rollback.

## Incident triggers

Escalate immediately for: unpublished/private data exposed publicly; unauthorized publication or role changes; forged audit history; credential leakage; widespread auth failures; corrupted migrations; database unavailability; unexpected data loss; sustained error/latency; or notification floods. Preserve evidence while minimizing additional access to private data.

## Recovery follow-up

Document timeline, scope, customer impact, data integrity, recovery point, deployment/migration IDs, root cause, decisions, and evidence. Keep logs redacted. Add a regression test and update this runbook/audit before closing. Schedule a backup restore drill at least as often as the organization's recovery policy requires.
