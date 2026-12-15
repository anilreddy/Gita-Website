-- PostgreSQL implicitly searches pg_temp before the configured path unless it
-- is listed explicitly. These SECURITY DEFINER functions must search trusted
-- application objects before pg_temp. This database is dedicated to Gita; no
-- untrusted runtime role may create objects in public.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Isolate the trigger's definer privileges from both the API runtime and the
-- schema/migration owner. Existing installations may not have this role yet.
DO $$
DECLARE
  audit_role_oid OID;
  audit_can_login BOOLEAN;
  audit_is_superuser BOOLEAN;
  audit_can_create_db BOOLEAN;
  audit_can_create_role BOOLEAN;
  audit_can_replicate BOOLEAN;
  audit_bypasses_rls BOOLEAN;
  audit_inherits BOOLEAN;
BEGIN
  SELECT oid, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
         rolreplication, rolbypassrls, rolinherit
  INTO audit_role_oid, audit_can_login, audit_is_superuser, audit_can_create_db,
       audit_can_create_role, audit_can_replicate, audit_bypasses_rls, audit_inherits
  FROM pg_roles WHERE rolname = 'gita_community_audit';

  IF NOT FOUND THEN
    EXECUTE 'CREATE ROLE gita_community_audit NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT';
    SELECT oid INTO audit_role_oid FROM pg_roles WHERE rolname = 'gita_community_audit';
  ELSIF audit_can_login OR audit_is_superuser OR audit_can_create_db OR audit_can_create_role
    OR audit_can_replicate OR audit_bypasses_rls OR audit_inherits THEN
    RAISE EXCEPTION 'existing gita_community_audit role must be NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, and NOINHERIT';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = audit_role_oid) THEN
    RAISE EXCEPTION 'gita_community_audit must not inherit from any other role';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_auth_members AS membership
    JOIN pg_roles AS member_role ON member_role.oid = membership.member
    WHERE membership.roleid = audit_role_oid AND member_role.rolname <> current_user
  ) THEN
    RAISE EXCEPTION 'gita_community_audit may only be granted to the current trusted migration principal';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_namespace
    WHERE nspname = 'public' AND nspowner = audit_role_oid
  ) THEN
    RAISE EXCEPTION 'gita_community_audit must not own the public schema';
  END IF;
END;
$$;
REVOKE CREATE ON SCHEMA public FROM gita_community_audit;
REVOKE ALL ON community_translation_suggestion_events, community_notification_outbox
  FROM gita_community_audit;
GRANT USAGE ON SCHEMA public TO gita_community_audit;

-- Give legacy scripture/editorial definer functions a separate bounded owner.
DO $$
DECLARE
  editorial_role_oid OID;
  can_login BOOLEAN;
  is_superuser BOOLEAN;
  can_create_db BOOLEAN;
  can_create_role BOOLEAN;
  can_replicate BOOLEAN;
  bypasses_rls BOOLEAN;
  inherits_roles BOOLEAN;
BEGIN
  SELECT oid, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
         rolreplication, rolbypassrls, rolinherit
  INTO editorial_role_oid, can_login, is_superuser, can_create_db, can_create_role,
       can_replicate, bypasses_rls, inherits_roles
  FROM pg_roles WHERE rolname = 'gita_editorial_audit';

  IF NOT FOUND THEN
    EXECUTE 'CREATE ROLE gita_editorial_audit NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT';
    SELECT oid INTO editorial_role_oid FROM pg_roles WHERE rolname = 'gita_editorial_audit';
  ELSIF can_login OR is_superuser OR can_create_db OR can_create_role
    OR can_replicate OR bypasses_rls OR inherits_roles THEN
    RAISE EXCEPTION 'existing gita_editorial_audit role must be NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, and NOINHERIT';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = editorial_role_oid) THEN
    RAISE EXCEPTION 'gita_editorial_audit must not inherit from any other role';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_auth_members AS membership
    JOIN pg_roles AS member_role ON member_role.oid = membership.member
    WHERE membership.roleid = editorial_role_oid AND member_role.rolname <> current_user
  ) THEN
    RAISE EXCEPTION 'gita_editorial_audit may only be granted to the current trusted migration principal';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_namespace
    WHERE nspname = 'public' AND nspowner = editorial_role_oid
  ) THEN
    RAISE EXCEPTION 'gita_editorial_audit must not own the public schema';
  END IF;
END;
$$;
REVOKE CREATE ON SCHEMA public FROM gita_editorial_audit;
REVOKE ALL ON
  editorial_content_items, editorial_users, content_revisions,
  scripture_verse_revisions, scripture_editions, scripture_sources,
  scripture_source_audit, scripture_edition_audit, scripture_import_audit,
  scripture_editorial_audit, editorial_audit_logs
  FROM gita_editorial_audit;
REVOKE ALL ON SEQUENCE
  scripture_source_audit_audit_id_seq, scripture_edition_audit_audit_id_seq,
  scripture_import_audit_audit_id_seq, scripture_editorial_audit_audit_id_seq
  FROM gita_editorial_audit;
GRANT USAGE ON SCHEMA public TO gita_editorial_audit;
GRANT SELECT ON
  editorial_content_items, editorial_users, content_revisions,
  scripture_verse_revisions, scripture_editions, scripture_sources
  TO gita_editorial_audit;
GRANT UPDATE (content_id) ON editorial_content_items TO gita_editorial_audit;
GRANT INSERT ON
  content_revisions, scripture_source_audit, scripture_edition_audit,
  scripture_import_audit, scripture_editorial_audit, editorial_audit_logs
  TO gita_editorial_audit;
GRANT USAGE ON SEQUENCE
  scripture_source_audit_audit_id_seq, scripture_edition_audit_audit_id_seq,
  scripture_import_audit_audit_id_seq, scripture_editorial_audit_audit_id_seq
  TO gita_editorial_audit;

-- Harden pre-existing definer triggers and the community validation trigger
-- against temp-table shadowing. Keep pg_temp last even with public read-only.
ALTER FUNCTION public.record_scripture_source_registration()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.record_scripture_edition_registration()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.record_scripture_import_audit()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.validate_word_meaning_canonical_token()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.audit_editorial_content_transition()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.capture_editorial_content_revision()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.prevent_published_editorial_content_mutation()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.require_editorial_parent_published()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.audit_editorial_source_registration()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.append_editorial_content_revision(UUID, UUID, JSONB, TEXT)
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.validate_community_translation_suggestion()
  SET search_path = pg_catalog, public, pg_temp;

-- Prevent application roles from attaching privileged trigger functions to
-- caller-owned temporary tables. Existing installed triggers keep working.
REVOKE ALL ON FUNCTION public.record_scripture_source_registration() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_scripture_edition_registration() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_scripture_import_audit() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_word_meaning_canonical_token() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.audit_editorial_content_transition() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.capture_editorial_content_revision() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_published_editorial_content_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.require_editorial_parent_published() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.audit_editorial_source_registration() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_community_translation_suggestion() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_community_suggestion_event_mutation() FROM PUBLIC;
GRANT INSERT ON community_translation_suggestion_events, community_notification_outbox
  TO gita_community_audit;

-- Use a catalog-only search path and schema-qualified targets so a temporary
-- or caller-created object cannot shadow the audit/outbox tables.
CREATE OR REPLACE FUNCTION audit_community_translation_suggestion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  event_identifier UUID;
  actor_kind TEXT;
  actor_community UUID;
  actor_editorial UUID;
  event_note TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    actor_kind := 'community';
    actor_community := NEW.user_id;
    actor_editorial := NULL;
    event_note := 'Suggestion submitted for editorial review.';
    event_identifier := pg_catalog.gen_random_uuid();
    INSERT INTO public.community_translation_suggestion_events (
      event_id, suggestion_id, previous_status, new_status, actor_kind,
      community_user_id, editorial_user_id, note
    ) VALUES (
      event_identifier, NEW.suggestion_id, NULL, NEW.status, actor_kind,
      actor_community, actor_editorial, event_note
    );
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'withdrawn' THEN
      actor_kind := 'community';
      actor_community := NEW.withdrawn_by_community_user_id;
      actor_editorial := NULL;
    ELSE
      actor_kind := 'editorial';
      actor_community := NULL;
      actor_editorial := NEW.moderated_by_editorial_user_id;
    END IF;
    event_note := NEW.decision_note;
    event_identifier := pg_catalog.gen_random_uuid();
    INSERT INTO public.community_translation_suggestion_events (
      event_id, suggestion_id, previous_status, new_status, actor_kind,
      community_user_id, editorial_user_id, note
    ) VALUES (
      event_identifier, NEW.suggestion_id, OLD.status, NEW.status, actor_kind,
      actor_community, actor_editorial, event_note
    );

    IF NEW.status IN ('in_review', 'accepted', 'rejected') THEN
      INSERT INTO public.community_notification_outbox (
        event_id, suggestion_id, community_user_id, status
      ) VALUES (event_identifier, NEW.suggestion_id, NEW.user_id, NEW.status);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION audit_community_translation_suggestion() FROM PUBLIC;

DO $$
DECLARE
  app_role_oid OID;
  app_is_superuser BOOLEAN;
  app_can_create_db BOOLEAN;
  app_can_create_role BOOLEAN;
  app_can_replicate BOOLEAN;
  app_bypasses_rls BOOLEAN;
  app_inherits BOOLEAN;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    SELECT oid, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolinherit
    INTO app_role_oid, app_is_superuser, app_can_create_db, app_can_create_role,
         app_can_replicate, app_bypasses_rls, app_inherits
    FROM pg_roles WHERE rolname = 'gita_app';
    IF app_is_superuser OR app_can_create_db OR app_can_create_role OR app_can_replicate
      OR app_bypasses_rls OR app_inherits THEN
      RAISE EXCEPTION 'gita_app must be NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, and NOINHERIT';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = app_role_oid) THEN
      RAISE EXCEPTION 'gita_app must not be a member of another role';
    END IF;
    IF pg_has_role('gita_app', 'gita_community_audit', 'MEMBER') THEN
      RAISE EXCEPTION 'gita_app must not be a member of gita_community_audit';
    END IF;
    IF pg_has_role('gita_app', 'gita_editorial_audit', 'MEMBER') THEN
      RAISE EXCEPTION 'gita_app must not be a member of gita_editorial_audit';
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_namespace
      WHERE nspname = 'public'
        AND nspowner = (SELECT oid FROM pg_roles WHERE rolname = 'gita_app')
    ) THEN
      RAISE EXCEPTION 'gita_app must not own the public schema';
    END IF;
    REVOKE CREATE ON SCHEMA public FROM gita_app;
    IF has_schema_privilege('gita_app', 'public', 'CREATE') THEN
      RAISE EXCEPTION 'gita_app must not have CREATE on the public schema, directly or through membership';
    END IF;

    -- Replace table-wide write privileges with only the columns used by the
    -- application queries. SELECT privileges granted by migration 007 remain.
    REVOKE INSERT, UPDATE ON
      community_users,
      community_identities,
      community_magic_link_tokens,
      community_oauth_states,
      community_sessions,
      community_rate_limit_buckets,
      community_translation_suggestions,
      community_translation_suggestion_events,
      community_notification_outbox
    FROM gita_app;
    REVOKE ALL ON FUNCTION audit_community_translation_suggestion() FROM gita_app;
    REVOKE ALL ON FUNCTION
      public.record_scripture_source_registration(),
      public.record_scripture_edition_registration(),
      public.record_scripture_import_audit(),
      public.validate_word_meaning_canonical_token(),
      public.audit_editorial_content_transition(),
      public.capture_editorial_content_revision(),
      public.prevent_published_editorial_content_mutation(),
      public.require_editorial_parent_published(),
      public.audit_editorial_source_registration(),
      public.validate_community_translation_suggestion(),
      public.prevent_community_suggestion_event_mutation()
      FROM gita_app;

    GRANT INSERT ON
      community_users,
      community_identities,
      community_magic_link_tokens,
      community_oauth_states,
      community_sessions,
      community_rate_limit_buckets,
      community_translation_suggestions
    TO gita_app;

    GRANT UPDATE (display_name, preferred_locale, updated_at)
      ON community_users TO gita_app;
    GRANT UPDATE (consumed_at)
      ON community_magic_link_tokens, community_oauth_states TO gita_app;
    GRANT UPDATE (revoked_at)
      ON community_sessions TO gita_app;
    GRANT UPDATE (window_started_at, request_count, updated_at)
      ON community_rate_limit_buckets TO gita_app;
    GRANT UPDATE (status, withdrawn_by_community_user_id, moderated_by_editorial_user_id, decision_note)
      ON community_translation_suggestions TO gita_app;

    -- Outbox claiming/delivery needs these state columns only; inserts come
    -- from the SECURITY DEFINER audit trigger after a valid status change.
    GRANT UPDATE (attempts, available_at, claimed_at, sent_at)
      ON community_notification_outbox TO gita_app;
  END IF;

END;
$$;

-- PostgreSQL requires each new owner to have CREATE on the function schema at
-- transfer time. Both grants are temporary and revoked immediately afterward.
GRANT CREATE ON SCHEMA public TO gita_community_audit, gita_editorial_audit;
ALTER FUNCTION public.audit_community_translation_suggestion()
  OWNER TO gita_community_audit;
ALTER FUNCTION public.record_scripture_source_registration()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.record_scripture_edition_registration()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.record_scripture_import_audit()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.validate_word_meaning_canonical_token()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.audit_editorial_content_transition()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.capture_editorial_content_revision()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.prevent_published_editorial_content_mutation()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.require_editorial_parent_published()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.audit_editorial_source_registration()
  OWNER TO gita_editorial_audit;
ALTER FUNCTION public.append_editorial_content_revision(UUID, UUID, JSONB, TEXT)
  OWNER TO gita_editorial_audit;
REVOKE CREATE ON SCHEMA public FROM gita_community_audit, gita_editorial_audit;

DO $$
BEGIN
  IF has_schema_privilege('gita_community_audit', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'gita_community_audit must not retain CREATE on the public schema';
  END IF;
  IF has_schema_privilege('gita_editorial_audit', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'gita_editorial_audit must not retain CREATE on the public schema';
  END IF;
END;
$$;
