package store

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/migrate"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresMigrationsExposeMetadataButNoUnapprovedVerses(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set; PostgreSQL integration test skipped")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	checkCommunityPrivileges := prepareCommunityAppRole(t, ctx, pool)
	if err := migrate.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if checkCommunityPrivileges {
		assertCommunityAppPrivileges(t, ctx, pool)
		assertCommunityAuditRole(t, ctx, pool)
		assertEditorialAuditRole(t, ctx, pool)
		assertEditorialAuditFunctionsWork(t, ctx, pool)
	}
	assertProtectedFunctionSearchPaths(t, ctx, pool)
	assertCommunityAuditTriggerWorks(t, ctx, pool)
	repo := NewPostgres(pool)
	chapters, err := repo.ListChapters(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(chapters) != 18 {
		t.Fatalf("chapter count = %d, want 18", len(chapters))
	}
	verses, err := repo.ListVerses(ctx, 2, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(verses) != 0 {
		t.Fatalf("seeded %d verse rows; no verse text is approved in Phase 1", len(verses))
	}
	if _, err := repo.GetVerse(ctx, 2, 47, "en"); err != content.ErrNotFound {
		t.Fatalf("GetVerse error = %v, want ErrNotFound", err)
	}
	manifest, err := repo.ContentManifest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if manifest.PublishedVerses != 0 {
		t.Fatalf("published verse count = %d, want 0", manifest.PublishedVerses)
	}
	categories, err := repo.ListWisdomCategories(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(categories) != 8 {
		t.Fatalf("wisdom category count = %d, want 8", len(categories))
	}
	topicCount := 0
	for _, category := range categories {
		if category.ContentPublished {
			t.Errorf("category %q is marked published before editorial review", category.Slug)
		}
		topicCount += len(category.Topics)
	}
	if topicCount != 24 {
		t.Fatalf("wisdom topic count = %d, want 24", topicCount)
	}
	topics, err := repo.ListWisdomTopics(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(topics) != 24 {
		t.Fatalf("wisdom topic list count = %d, want 24", len(topics))
	}
	for _, topic := range topics {
		if topic.ContentPublished || len(topic.References) != 0 || topic.Summary != nil || topic.Body != nil ||
			topic.SafetyNote != nil || topic.Source != nil {
			t.Errorf("topic %q exposed unpublished editorial copy, provenance, or inferred references", topic.Slug)
		}
	}
	for _, category := range categories {
		if category.ContentPublished && (category.Description == nil || category.Source == nil) {
			t.Errorf("published category %q is missing its reviewed description or source", category.Slug)
		}
		if !category.ContentPublished && (category.Description != nil || category.Source != nil || category.PublishedTopicCount != 0) {
			t.Errorf("unpublished category %q exposed editorial description, provenance, or published-topic count", category.Slug)
		}
	}
	for _, topic := range topics {
		if topic.Title == "" {
			continue
		}
		searchResults, err := repo.Search(ctx, "en", topic.Title)
		if err != nil {
			t.Fatalf("search for unpublished wisdom topic %q: %v", topic.Slug, err)
		}
		for _, result := range searchResults {
			if result.Href == "/en/wisdom/"+topic.Slug {
				t.Fatalf("wisdom search exposed unpublished topic %q", topic.Slug)
			}
		}
	}
	for _, category := range categories {
		if category.Title == "" {
			continue
		}
		searchResults, err := repo.Search(ctx, "en", category.Title)
		if err != nil {
			t.Fatalf("search for unpublished wisdom category %q: %v", category.Slug, err)
		}
		for _, result := range searchResults {
			if result.Href == "/en/wisdom/category/"+category.Slug {
				t.Fatalf("wisdom search exposed unpublished category %q", category.Slug)
			}
		}
	}
	localized, err := repo.ListWisdomTopics(ctx, "te")
	if err != nil {
		t.Fatal(err)
	}
	for _, topic := range localized {
		if topic.Title != "" || topic.ContentPublished {
			t.Errorf("topic %q silently substituted a non-Telugu title or content", topic.Slug)
		}
	}
	if _, err := repo.GetWisdomCategory(ctx, "not-a-category", "en"); err != content.ErrNotFound {
		t.Fatalf("unknown wisdom category error = %v, want ErrNotFound", err)
	}
	if daily, err := repo.DailyWisdom(ctx, "en", time.Now().UTC()); err != content.ErrNotFound {
		t.Fatalf("DailyWisdom = %v, %v; want no published daily entry", daily, err)
	}
}

func prepareCommunityAppRole(t *testing.T, ctx context.Context, pool *pgxpool.Pool) bool {
	t.Helper()
	var exists bool
	if err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = 'gita_app')`).Scan(&exists); err != nil {
		t.Fatalf("check community application role: %v", err)
	}
	if exists {
		return true
	}

	// Do not create a role in a database whose migration ledger already exists:
	// migrations 002–008 conditionally grant privileges when gita_app is present.
	var hasLedger bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.schema_migrations') IS NOT NULL`).Scan(&hasLedger); err != nil {
		t.Fatalf("check migration ledger before creating test role: %v", err)
	}
	var hasAppliedMigrations bool
	if hasLedger {
		if err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM public.schema_migrations)`).Scan(&hasAppliedMigrations); err != nil {
			t.Fatalf("read migration ledger before creating test role: %v", err)
		}
	}
	if hasAppliedMigrations {
		t.Log("community application-role privilege assertions skipped for a previously migrated test database")
		return false
	}

	var canCreateRole bool
	if err := pool.QueryRow(ctx, `
		SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user`).Scan(&canCreateRole); err != nil {
		t.Fatalf("check test database role capabilities: %v", err)
	}
	if !canCreateRole {
		t.Log("community application-role privilege assertions skipped: test database role cannot create gita_app")
		return false
	}
	if _, err := pool.Exec(ctx, `CREATE ROLE gita_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT`); err != nil {
		t.Fatalf("create isolated community application role: %v", err)
	}
	return true
}

func assertCommunityAppPrivileges(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	var canInsertAudit, canInsertOutbox bool
	var canUpdateAccountActive, canUpdateOutboxEventID bool
	var canUpdateOutboxClaim, canUpdateProfile bool
	var canExecuteAudit, canCreatePublic, appDoesNotOwnPublic, appRoleRestricted bool
	var appCannotExecuteTriggerHelpers, appCanAppendRevision bool
	err := pool.QueryRow(ctx, `
		SELECT has_table_privilege('gita_app', 'community_translation_suggestion_events', 'INSERT'),
		       has_table_privilege('gita_app', 'community_notification_outbox', 'INSERT'),
		       has_column_privilege('gita_app', 'community_users', 'active', 'UPDATE'),
		       has_column_privilege('gita_app', 'community_notification_outbox', 'event_id', 'UPDATE'),
		       has_column_privilege('gita_app', 'community_notification_outbox', 'claimed_at', 'UPDATE'),
		       has_column_privilege('gita_app', 'community_users', 'display_name', 'UPDATE'),
		       has_function_privilege('gita_app', 'public.audit_community_translation_suggestion()', 'EXECUTE'),
		       NOT has_function_privilege('gita_app', 'public.record_scripture_source_registration()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.record_scripture_edition_registration()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.record_scripture_import_audit()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.validate_word_meaning_canonical_token()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.audit_editorial_content_transition()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.capture_editorial_content_revision()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.prevent_published_editorial_content_mutation()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.require_editorial_parent_published()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.audit_editorial_source_registration()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.validate_community_translation_suggestion()', 'EXECUTE')
		         AND NOT has_function_privilege('gita_app', 'public.prevent_community_suggestion_event_mutation()', 'EXECUTE'),
		       has_function_privilege('gita_app', 'public.append_editorial_content_revision(uuid,uuid,jsonb,text)', 'EXECUTE'),
		       has_schema_privilege('gita_app', 'public', 'CREATE'),
		       NOT EXISTS (
		         SELECT 1 FROM pg_namespace
		         WHERE nspname = 'public'
		           AND nspowner = (SELECT oid FROM pg_roles WHERE rolname = 'gita_app')
		       ),
		       (SELECT NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
		                 AND NOT rolreplication AND NOT rolbypassrls AND NOT rolinherit
		        FROM pg_roles WHERE rolname = 'gita_app')
		         AND NOT EXISTS (
		           SELECT 1 FROM pg_auth_members
		           WHERE member = (SELECT oid FROM pg_roles WHERE rolname = 'gita_app')
		         )`).Scan(
		&canInsertAudit, &canInsertOutbox, &canUpdateAccountActive,
		&canUpdateOutboxEventID, &canUpdateOutboxClaim, &canUpdateProfile,
		&canExecuteAudit, &appCannotExecuteTriggerHelpers, &appCanAppendRevision,
		&canCreatePublic, &appDoesNotOwnPublic, &appRoleRestricted,
	)
	if err != nil {
		t.Fatalf("inspect community application privileges: %v", err)
	}
	if canInsertAudit || canInsertOutbox || canUpdateAccountActive || canUpdateOutboxEventID ||
		canExecuteAudit || !appCannotExecuteTriggerHelpers || !appCanAppendRevision || canCreatePublic ||
		!appDoesNotOwnPublic || !appRoleRestricted || !canUpdateOutboxClaim || !canUpdateProfile {
		t.Fatalf("community application privileges are not least-privilege: audit_insert=%t outbox_insert=%t account_active_update=%t outbox_event_update=%t outbox_claim_update=%t profile_update=%t audit_function_execute=%t trigger_helper_execute_denied=%t append_revision_execute=%t public_schema_create=%t app_does_not_own_public=%t app_role_restricted=%t",
			canInsertAudit, canInsertOutbox, canUpdateAccountActive, canUpdateOutboxEventID, canUpdateOutboxClaim, canUpdateProfile, canExecuteAudit, appCannotExecuteTriggerHelpers, appCanAppendRevision, canCreatePublic, appDoesNotOwnPublic, appRoleRestricted)
	}
}

func assertCommunityAuditRole(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	var roleRestricted, appNotMember, functionOwnerMatches, securityDefiner, fixedSearchPath bool
	var insertOnlyPrivileges, publicExecuteDenied, schemaCreateDenied bool
	err := pool.QueryRow(ctx, `
		SELECT NOT audit_role.rolcanlogin AND NOT audit_role.rolsuper
		         AND NOT audit_role.rolcreatedb AND NOT audit_role.rolcreaterole
		         AND NOT audit_role.rolreplication AND NOT audit_role.rolbypassrls AND NOT audit_role.rolinherit
		         AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = audit_role.oid),
		       NOT pg_has_role('gita_app', 'gita_community_audit', 'MEMBER'),
		       function_owner.rolname = 'gita_community_audit',
		       routine.prosecdef,
		       COALESCE(routine.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=pg_catalog, pg_temp']::text[],
		       NOT EXISTS (
		         SELECT 1
		         FROM aclexplode(COALESCE(routine.proacl, acldefault('f', routine.proowner))) AS function_acl
		         WHERE function_acl.grantee = 0::oid AND function_acl.privilege_type = 'EXECUTE'
		       ),
		       has_table_privilege('gita_community_audit', 'public.community_translation_suggestion_events', 'INSERT')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_translation_suggestion_events', 'SELECT')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_translation_suggestion_events', 'UPDATE')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_translation_suggestion_events', 'DELETE')
		         AND has_table_privilege('gita_community_audit', 'public.community_notification_outbox', 'INSERT')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_notification_outbox', 'SELECT')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_notification_outbox', 'UPDATE')
		         AND NOT has_table_privilege('gita_community_audit', 'public.community_notification_outbox', 'DELETE'),
		       NOT has_schema_privilege('gita_community_audit', 'public', 'CREATE')
		         AND NOT EXISTS (
		           SELECT 1 FROM pg_namespace
		           WHERE nspname = 'public' AND nspowner = audit_role.oid
		         )
		FROM pg_roles AS audit_role
		JOIN pg_proc AS routine ON routine.proname = 'audit_community_translation_suggestion'
		JOIN pg_namespace AS function_schema ON function_schema.oid = routine.pronamespace AND function_schema.nspname = 'public'
		JOIN pg_roles AS function_owner ON function_owner.oid = routine.proowner
		WHERE audit_role.rolname = 'gita_community_audit'`).Scan(
		&roleRestricted, &appNotMember, &functionOwnerMatches, &securityDefiner,
		&fixedSearchPath, &publicExecuteDenied, &insertOnlyPrivileges, &schemaCreateDenied,
	)
	if err != nil {
		t.Fatalf("inspect community audit function owner and privileges: %v", err)
	}
	if !roleRestricted || !appNotMember || !functionOwnerMatches || !securityDefiner ||
		!fixedSearchPath || !publicExecuteDenied || !insertOnlyPrivileges || !schemaCreateDenied {
		t.Fatalf("community audit definer is not least-privilege: restricted_role=%t app_not_member=%t function_owner=%t security_definer=%t fixed_search_path=%t public_execute_denied=%t insert_only=%t schema_create_denied=%t",
			roleRestricted, appNotMember, functionOwnerMatches, securityDefiner,
			fixedSearchPath, publicExecuteDenied, insertOnlyPrivileges, schemaCreateDenied)
	}
}

func assertEditorialAuditRole(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	var restricted, appNotMember, schemaCreateDenied, contentPrivileges, auditInserts, sequencesUsable bool
	var functionsOwned bool
	err := pool.QueryRow(ctx, `
		SELECT NOT editorial_role.rolcanlogin AND NOT editorial_role.rolsuper
		         AND NOT editorial_role.rolcreatedb AND NOT editorial_role.rolcreaterole
		         AND NOT editorial_role.rolreplication AND NOT editorial_role.rolbypassrls
		         AND NOT editorial_role.rolinherit
		         AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = editorial_role.oid),
		       NOT pg_has_role('gita_app', 'gita_editorial_audit', 'MEMBER'),
		       NOT has_schema_privilege('gita_editorial_audit', 'public', 'CREATE')
		         AND NOT EXISTS (
		           SELECT 1 FROM pg_namespace
		           WHERE nspname = 'public' AND nspowner = editorial_role.oid
		         ),
		       has_table_privilege('gita_editorial_audit', 'public.editorial_users', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_users', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_users', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_users', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.editorial_content_items', 'SELECT')
		         AND has_column_privilege('gita_editorial_audit', 'public.editorial_content_items', 'content_id', 'UPDATE')
		         AND NOT has_column_privilege('gita_editorial_audit', 'public.editorial_content_items', 'workflow_status', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_content_items', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_content_items', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.content_revisions', 'SELECT')
		         AND has_table_privilege('gita_editorial_audit', 'public.content_revisions', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.content_revisions', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.content_revisions', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_verse_revisions', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_verse_revisions', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_verse_revisions', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_verse_revisions', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_editions', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editions', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editions', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editions', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_sources', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_sources', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_sources', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_sources', 'DELETE'),
		       has_table_privilege('gita_editorial_audit', 'public.editorial_audit_logs', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_audit_logs', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_audit_logs', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.editorial_audit_logs', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_source_audit', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_source_audit', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_source_audit', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_source_audit', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_edition_audit', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_edition_audit', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_edition_audit', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_edition_audit', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_import_audit', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_import_audit', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_import_audit', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_import_audit', 'DELETE')
		         AND has_table_privilege('gita_editorial_audit', 'public.scripture_editorial_audit', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editorial_audit', 'SELECT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editorial_audit', 'UPDATE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.scripture_editorial_audit', 'DELETE')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.community_notification_outbox', 'INSERT')
		         AND NOT has_table_privilege('gita_editorial_audit', 'public.community_translation_suggestion_events', 'INSERT'),
		       has_sequence_privilege('gita_editorial_audit', 'public.scripture_source_audit_audit_id_seq', 'USAGE')
		         AND has_sequence_privilege('gita_editorial_audit', 'public.scripture_edition_audit_audit_id_seq', 'USAGE')
		         AND has_sequence_privilege('gita_editorial_audit', 'public.scripture_import_audit_audit_id_seq', 'USAGE')
		         AND has_sequence_privilege('gita_editorial_audit', 'public.scripture_editorial_audit_audit_id_seq', 'USAGE'),
		       (SELECT count(*) = 10 AND bool_and(routine.prosecdef)
		        FROM pg_proc AS routine
		        WHERE routine.proowner = editorial_role.oid AND routine.prosecdef)
		FROM pg_roles AS editorial_role
		WHERE editorial_role.rolname = 'gita_editorial_audit'`).Scan(
		&restricted, &appNotMember, &schemaCreateDenied, &contentPrivileges,
		&auditInserts, &sequencesUsable, &functionsOwned,
	)
	if err != nil {
		t.Fatalf("inspect editorial audit role privileges: %v", err)
	}
	if !restricted || !appNotMember || !schemaCreateDenied || !contentPrivileges ||
		!auditInserts || !sequencesUsable || !functionsOwned {
		t.Fatalf("editorial audit definer is not least-privilege: restricted=%t app_not_member=%t schema_create_denied=%t content_privileges=%t audit_inserts=%t sequences_usable=%t functions_owned=%t",
			restricted, appNotMember, schemaCreateDenied, contentPrivileges,
			auditInserts, sequencesUsable, functionsOwned)
	}
}

func assertEditorialAuditFunctionsWork(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin editorial audit function probe: %v", err)
	}
	defer tx.Rollback(ctx)

	var editorID, contentID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO editorial_users(email, display_name, active, is_human)
		VALUES ('editorial-audit-probe@example.invalid', 'Editorial Audit Probe', TRUE, TRUE)
		RETURNING user_id::text`).Scan(&editorID); err != nil {
		t.Fatalf("create editorial audit probe user: %v", err)
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO editorial_content_items(
			content_type, chapter_number, verse_number, language_code, version, workflow_status
		) VALUES ('verse_translation', 2, 47, 'en', 1, 'unpublished')
		RETURNING content_id::text`).Scan(&contentID); err != nil {
		t.Fatalf("create editorial audit probe content: %v", err)
	}
	var canAssumeAppRole bool
	if err := tx.QueryRow(ctx, `
		SELECT rolsuper OR pg_has_role(current_user, 'gita_app', 'MEMBER')
		FROM pg_roles WHERE rolname = current_user`).Scan(&canAssumeAppRole); err != nil {
		t.Fatalf("check whether integration role can exercise gita_app: %v", err)
	}
	if canAssumeAppRole {
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE gita_app`); err != nil {
			t.Fatalf("assume gita_app for editorial revision probe: %v", err)
		}
	} else {
		t.Log("editorial revision execution probe uses the migration connection because it cannot assume gita_app")
	}
	if _, err := tx.Exec(ctx, `
		SELECT append_editorial_content_revision(
			$1::uuid, $2::uuid, '{"probe":true}'::jsonb, 'integration audit probe'
		)`, contentID, editorID); err != nil {
		t.Fatalf("call restricted editorial revision definer: %v", err)
	}
	if canAssumeAppRole {
		if _, err := tx.Exec(ctx, `RESET ROLE`); err != nil {
			t.Fatalf("restore integration role after editorial revision probe: %v", err)
		}
	}

	var sourceID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO scripture_sources(
			slug, title, source_url, publisher, citation, license_name,
			attribution_text, rights_evidence, created_by
		) VALUES (
			'editorial-audit-probe', 'Editorial Audit Probe', 'https://example.invalid/source',
			'Integration Test', 'probe citation', 'probe license', 'probe attribution',
			'probe rights evidence', 'integration-test'
		)
		RETURNING source_id::text`).Scan(&sourceID); err != nil {
		t.Fatalf("fire scripture source audit trigger: %v", err)
	}
	var editionID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO scripture_editions(
			source_id, slug, title, edition_statement, publisher, reference,
			source_revision, textual_basis, numbering_convention, transliteration_scheme, created_by
		) VALUES (
			$1::bigint, 'editorial-audit-probe-edition', 'Editorial Audit Probe Edition',
			'Integration test edition', 'Integration Test', 'Probe reference',
			'probe-revision', 'probe textual basis', 'probe numbering', 'IAST', 'integration-test'
		)
		RETURNING edition_id::text`, sourceID).Scan(&editionID); err != nil {
		t.Fatalf("fire scripture edition audit trigger: %v", err)
	}
	var importID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO scripture_import_runs(
			edition_id, bundle_sha256, importer_version, source_revision, created_by
		) VALUES ($1::bigint, repeat('a', 64), 'integration-test', 'probe-revision', 'integration-test')
		RETURNING import_id::text`, editionID).Scan(&importID); err != nil {
		t.Fatalf("fire scripture import audit trigger: %v", err)
	}

	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE editorial_audit_probe(
			content_id UUID,
			updated_by_user_id UUID,
			workflow_status public.editorial_content_status,
			review_round INTEGER,
			version INTEGER,
			editorial_attribution TEXT
		) ON COMMIT DROP`); err != nil {
		t.Fatalf("create editorial audit probe table: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TRIGGER editorial_audit_probe_trigger
		AFTER UPDATE ON editorial_audit_probe
		FOR EACH ROW EXECUTE FUNCTION public.audit_editorial_content_transition()`); err != nil {
		t.Fatalf("create editorial audit probe trigger: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO editorial_audit_probe
		VALUES ($1::uuid, $2::uuid, 'draft', 0, 1, 'integration probe')`, contentID, editorID); err != nil {
		t.Fatalf("seed editorial audit probe row: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE editorial_audit_probe SET workflow_status = 'revision_requested' WHERE content_id = $1::uuid`, contentID); err != nil {
		t.Fatalf("fire editorial content audit trigger: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE content_revision_probe(
			content_id UUID,
			version INTEGER,
			updated_by_user_id UUID,
			probe_text TEXT
		) ON COMMIT DROP`); err != nil {
		t.Fatalf("create content revision probe table: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TRIGGER content_revision_probe_trigger
		BEFORE UPDATE ON content_revision_probe
		FOR EACH ROW EXECUTE FUNCTION public.capture_editorial_content_revision()`); err != nil {
		t.Fatalf("create content revision probe trigger: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content_revision_probe VALUES ($1::uuid, 1, $2::uuid, 'before')`, contentID, editorID); err != nil {
		t.Fatalf("seed content revision probe row: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE content_revision_probe SET probe_text = 'after' WHERE content_id = $1::uuid`, contentID); err != nil {
		t.Fatalf("fire content revision capture trigger: %v", err)
	}

	var revisionCount, sourceAuditCount, sourceEditorialAuditCount int
	var editionAuditCount, importAuditCount, editorialAuditLogCount int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM content_revisions WHERE content_id = $1::uuid`, contentID).Scan(&revisionCount); err != nil {
		t.Fatalf("count editorial content revisions: %v", err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM scripture_source_audit WHERE source_id = $1::bigint`, sourceID).Scan(&sourceAuditCount); err != nil {
		t.Fatalf("count scripture source audit rows: %v", err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM scripture_editorial_audit WHERE entity_id = $1::bigint`, sourceID).Scan(&sourceEditorialAuditCount); err != nil {
		t.Fatalf("count scripture editorial audit rows: %v", err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM scripture_edition_audit WHERE edition_id = $1::bigint`, editionID).Scan(&editionAuditCount); err != nil {
		t.Fatalf("count scripture edition audit rows: %v", err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM scripture_import_audit WHERE import_id = $1::bigint`, importID).Scan(&importAuditCount); err != nil {
		t.Fatalf("count scripture import audit rows: %v", err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM editorial_audit_logs WHERE content_id = $1::uuid`, contentID).Scan(&editorialAuditLogCount); err != nil {
		t.Fatalf("count editorial audit log rows: %v", err)
	}
	if revisionCount != 2 || sourceAuditCount != 1 || sourceEditorialAuditCount != 1 ||
		editionAuditCount != 1 || importAuditCount != 1 || editorialAuditLogCount != 1 {
		t.Fatalf("editorial audit functions wrote revisions=%d source=%d source_editorial=%d edition=%d import=%d editorial_log=%d; want 2,1,1,1,1,1",
			revisionCount, sourceAuditCount, sourceEditorialAuditCount,
			editionAuditCount, importAuditCount, editorialAuditLogCount)
	}
}

func assertProtectedFunctionSearchPaths(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	var safe bool
	err := pool.QueryRow(ctx, `
		WITH expected(signature, security_definer, owner_name) AS (
			VALUES
				('public.record_scripture_source_registration()', TRUE, 'gita_editorial_audit'),
				('public.record_scripture_edition_registration()', TRUE, 'gita_editorial_audit'),
				('public.record_scripture_import_audit()', TRUE, 'gita_editorial_audit'),
				('public.validate_word_meaning_canonical_token()', TRUE, 'gita_editorial_audit'),
				('public.audit_editorial_content_transition()', TRUE, 'gita_editorial_audit'),
				('public.capture_editorial_content_revision()', TRUE, 'gita_editorial_audit'),
				('public.prevent_published_editorial_content_mutation()', TRUE, 'gita_editorial_audit'),
				('public.require_editorial_parent_published()', TRUE, 'gita_editorial_audit'),
				('public.audit_editorial_source_registration()', TRUE, 'gita_editorial_audit'),
				('public.append_editorial_content_revision(uuid,uuid,jsonb,text)', TRUE, 'gita_editorial_audit'),
				('public.validate_community_translation_suggestion()', FALSE, NULL::text)
		), resolved AS (
			SELECT expected.security_definer, expected.owner_name,
			       to_regprocedure(expected.signature) AS function_oid
			FROM expected
		)
		SELECT count(*) = 11 AND bool_and(
			resolved.function_oid IS NOT NULL
			AND routine.prosecdef = resolved.security_definer
			AND (resolved.owner_name IS NULL OR pg_get_userbyid(routine.proowner) = resolved.owner_name)
			AND COALESCE(routine.proconfig, ARRAY[]::text[])
				@> ARRAY['search_path=pg_catalog, public, pg_temp']::text[]
			AND NOT EXISTS (
				SELECT 1
				FROM aclexplode(COALESCE(routine.proacl, acldefault('f', routine.proowner))) AS function_acl
				WHERE function_acl.grantee = 0::oid AND function_acl.privilege_type = 'EXECUTE'
			)
		)
		FROM resolved
		LEFT JOIN pg_proc AS routine ON routine.oid = resolved.function_oid`).Scan(&safe)
	if err != nil {
		t.Fatalf("inspect protected function search paths: %v", err)
	}
	if !safe {
		t.Fatal("definer owners, PUBLIC execution ACLs, search paths, or community validator search path do not match the least-privilege configuration")
	}
}

func assertCommunityAuditTriggerWorks(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin community audit trigger probe: %v", err)
	}
	defer tx.Rollback(ctx)

	var communityUserID, editorialUserID, baseContentID, suggestionID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO community_users(email, display_name, email_verified_at)
		VALUES ('audit-probe@example.invalid', 'Audit Probe', now())
		RETURNING user_id::text`).Scan(&communityUserID); err != nil {
		t.Fatalf("create community audit probe user: %v", err)
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO editorial_users(email, display_name, active, is_human)
		VALUES ('audit-editor@example.invalid', 'Audit Editor', TRUE, TRUE)
		RETURNING user_id::text`).Scan(&editorialUserID); err != nil {
		t.Fatalf("create community audit probe editor: %v", err)
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO editorial_content_items(
			content_type, chapter_number, verse_number, language_code, version, workflow_status
		) VALUES ('verse_translation', 2, 47, 'en', 1, 'unpublished')
		RETURNING content_id::text`).Scan(&baseContentID); err != nil {
		t.Fatalf("create community audit probe base content: %v", err)
	}
	if _, err := tx.Exec(ctx, `SAVEPOINT verify_unpublished_suggestion_guard`); err != nil {
		t.Fatalf("create savepoint for unpublished suggestion guard: %v", err)
	}
	_, guardErr := tx.Exec(ctx, `
		INSERT INTO community_translation_suggestions(
			user_id, base_content_id, chapter_number, verse_number, language_code, suggested_text, rationale
		) VALUES ($1::uuid, $2::uuid, 2, 47, 'en', 'must stay private', 'guard probe')`,
		communityUserID, baseContentID)
	if guardErr == nil || !strings.Contains(guardErr.Error(), "suggestions must target a currently public, rights-cleared translation") {
		t.Fatalf("unpublished suggestion target must be rejected by the installed validator trigger, got %v", guardErr)
	}
	if _, err := tx.Exec(ctx, `ROLLBACK TO SAVEPOINT verify_unpublished_suggestion_guard`); err != nil {
		t.Fatalf("rollback unpublished suggestion guard probe: %v", err)
	}
	if _, err := tx.Exec(ctx, `ALTER TABLE community_translation_suggestions DISABLE TRIGGER USER`); err != nil {
		t.Fatalf("disable suggestion validation/audit triggers for isolated probe: %v", err)
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO community_translation_suggestions(
			user_id, base_content_id, chapter_number, verse_number, language_code, suggested_text, rationale
		) VALUES ($1::uuid, $2::uuid, 2, 47, 'en', 'audit probe', 'isolated trigger test')
		RETURNING suggestion_id::text`, communityUserID, baseContentID).Scan(&suggestionID); err != nil {
		t.Fatalf("create isolated suggestion row for trigger probe: %v", err)
	}
	if _, err := tx.Exec(ctx, `ALTER TABLE community_translation_suggestions ENABLE TRIGGER USER`); err != nil {
		t.Fatalf("restore suggestion triggers after isolated probe: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE community_audit_probe_suggestions(
			suggestion_id UUID NOT NULL,
			user_id UUID NOT NULL,
			status public.translation_suggestion_status NOT NULL,
			decision_note TEXT,
			withdrawn_by_community_user_id UUID,
			moderated_by_editorial_user_id UUID
		) ON COMMIT DROP`); err != nil {
		t.Fatalf("create temporary suggestion trigger probe: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TRIGGER community_audit_probe
		AFTER INSERT OR UPDATE ON community_audit_probe_suggestions
		FOR EACH ROW EXECUTE FUNCTION public.audit_community_translation_suggestion()`); err != nil {
		t.Fatalf("install temporary community audit trigger probe: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO community_audit_probe_suggestions(
			suggestion_id, user_id, status, decision_note,
			withdrawn_by_community_user_id, moderated_by_editorial_user_id
		) VALUES ($1::uuid, $2::uuid, 'pending', NULL, NULL, NULL)`, suggestionID, communityUserID); err != nil {
		t.Fatalf("fire audit trigger for suggestion creation: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE community_audit_probe_suggestions
		SET status = 'in_review', decision_note = 'isolated moderation probe', moderated_by_editorial_user_id = $2::uuid
		WHERE suggestion_id = $1::uuid`, suggestionID, editorialUserID); err != nil {
		t.Fatalf("fire audit trigger for suggestion status change: %v", err)
	}

	var eventCount, notificationCount int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM community_translation_suggestion_events WHERE suggestion_id = $1::uuid`, suggestionID).Scan(&eventCount); err != nil {
		t.Fatalf("count generated community suggestion events: %v", err)
	}
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM community_notification_outbox WHERE suggestion_id = $1::uuid`, suggestionID).Scan(&notificationCount); err != nil {
		t.Fatalf("count generated community notifications: %v", err)
	}
	if eventCount != 2 || notificationCount != 1 {
		t.Fatalf("audit trigger wrote events=%d notifications=%d; want 2 events and 1 notification", eventCount, notificationCount)
	}
}
