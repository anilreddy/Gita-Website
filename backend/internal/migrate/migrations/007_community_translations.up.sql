CREATE TYPE community_auth_provider AS ENUM ('email', 'google');
CREATE TYPE translation_suggestion_status AS ENUM ('pending', 'in_review', 'accepted', 'rejected', 'withdrawn');

-- Community identities are intentionally independent from editorial_users,
-- editorial_user_roles, and editorial_api_keys.
CREATE TABLE community_users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  preferred_locale TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'te', 'hi', 'kn', 'ta', 'ml')),
  email_verified_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disabled_at TIMESTAMPTZ,
  CHECK ((active AND disabled_at IS NULL) OR (NOT active AND disabled_at IS NOT NULL))
);

CREATE TABLE community_identities (
  identity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES community_users(user_id) ON DELETE RESTRICT,
  provider community_auth_provider NOT NULL,
  provider_subject TEXT NOT NULL CHECK (length(trim(provider_subject)) BETWEEN 1 AND 254),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_subject),
  UNIQUE (user_id, provider)
);
CREATE INDEX community_identities_user_idx ON community_identities(user_id);

CREATE TABLE community_magic_link_tokens (
  token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL CHECK (email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
  preferred_locale TEXT NOT NULL CHECK (preferred_locale IN ('en', 'te', 'hi', 'kn', 'ta', 'ml')),
  token_sha256 CHAR(64) NOT NULL UNIQUE CHECK (token_sha256 ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);
CREATE INDEX community_magic_link_email_idx ON community_magic_link_tokens(email, created_at DESC);
CREATE INDEX community_magic_link_expiry_idx ON community_magic_link_tokens(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE community_oauth_states (
  state_sha256 CHAR(64) PRIMARY KEY CHECK (state_sha256 ~ '^[a-f0-9]{64}$'),
  code_verifier_ciphertext BYTEA NOT NULL CHECK (octet_length(code_verifier_ciphertext) >= 29),
  preferred_locale TEXT NOT NULL CHECK (preferred_locale IN ('en', 'te', 'hi', 'kn', 'ta', 'ml')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);
CREATE INDEX community_oauth_state_expiry_idx ON community_oauth_states(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE community_sessions (
  session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES community_users(user_id) ON DELETE RESTRICT,
  token_sha256 CHAR(64) NOT NULL UNIQUE CHECK (token_sha256 ~ '^[a-f0-9]{64}$'),
  csrf_token_sha256 CHAR(64) NOT NULL CHECK (csrf_token_sha256 ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);
CREATE INDEX community_sessions_user_idx ON community_sessions(user_id, expires_at DESC);
CREATE INDEX community_sessions_expiry_idx ON community_sessions(expires_at) WHERE revoked_at IS NULL;

-- Only keyed digests of email, IP, or user identifiers are retained here.
CREATE TABLE community_rate_limit_buckets (
  scope TEXT NOT NULL CHECK (scope IN ('email_link_email', 'email_link_ip', 'google_ip', 'suggestion_user', 'profile_user')),
  identifier_hmac CHAR(64) NOT NULL CHECK (identifier_hmac ~ '^[a-f0-9]{64}$'),
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, identifier_hmac)
);
CREATE INDEX community_rate_limit_updated_idx ON community_rate_limit_buckets(updated_at);

CREATE TABLE community_translation_suggestions (
  suggestion_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES community_users(user_id) ON DELETE RESTRICT,
  base_content_id UUID NOT NULL REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  chapter_number SMALLINT NOT NULL CHECK (chapter_number BETWEEN 1 AND 18),
  verse_number SMALLINT NOT NULL CHECK (verse_number BETWEEN 1 AND 100),
  language_code TEXT NOT NULL REFERENCES languages(code),
  suggested_text TEXT NOT NULL CHECK (length(trim(suggested_text)) BETWEEN 1 AND 5000),
  rationale TEXT NOT NULL CHECK (length(trim(rationale)) BETWEEN 1 AND 1500),
  status translation_suggestion_status NOT NULL DEFAULT 'pending',
  decision_note TEXT,
  withdrawn_by_community_user_id UUID REFERENCES community_users(user_id) ON DELETE RESTRICT,
  moderated_by_editorial_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status IN ('pending', 'withdrawn') AND moderated_by_editorial_user_id IS NULL)
      OR (status IN ('in_review', 'accepted', 'rejected') AND moderated_by_editorial_user_id IS NOT NULL)),
  CHECK ((status = 'withdrawn' AND withdrawn_by_community_user_id IS NOT NULL)
      OR (status <> 'withdrawn' AND withdrawn_by_community_user_id IS NULL)),
  CHECK ((status IN ('in_review', 'accepted', 'rejected') AND decision_note IS NOT NULL AND length(trim(decision_note)) > 0)
      OR (status IN ('pending', 'withdrawn') AND decision_note IS NULL))
);
CREATE INDEX community_suggestions_owner_idx ON community_translation_suggestions(user_id, created_at DESC);
CREATE INDEX community_suggestions_queue_idx ON community_translation_suggestions(status, language_code, created_at DESC);
CREATE UNIQUE INDEX community_suggestions_one_open_per_base_idx
  ON community_translation_suggestions(user_id, base_content_id)
  WHERE status IN ('pending', 'in_review');

CREATE TABLE community_translation_suggestion_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  suggestion_id UUID NOT NULL REFERENCES community_translation_suggestions(suggestion_id) ON DELETE RESTRICT,
  previous_status translation_suggestion_status,
  new_status translation_suggestion_status NOT NULL,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('community', 'editorial')),
  community_user_id UUID REFERENCES community_users(user_id) ON DELETE RESTRICT,
  editorial_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((actor_kind = 'community' AND community_user_id IS NOT NULL AND editorial_user_id IS NULL)
      OR (actor_kind = 'editorial' AND editorial_user_id IS NOT NULL AND community_user_id IS NULL))
);
CREATE INDEX community_suggestion_events_history_idx
  ON community_translation_suggestion_events(suggestion_id, created_at DESC);

CREATE TABLE community_notification_outbox (
  notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL UNIQUE REFERENCES community_translation_suggestion_events(event_id) ON DELETE RESTRICT,
  suggestion_id UUID NOT NULL REFERENCES community_translation_suggestions(suggestion_id) ON DELETE RESTRICT,
  community_user_id UUID NOT NULL REFERENCES community_users(user_id) ON DELETE RESTRICT,
  status translation_suggestion_status NOT NULL CHECK (status IN ('in_review', 'accepted', 'rejected')),
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sent_at IS NULL OR claimed_at IS NULL)
);
CREATE INDEX community_notification_ready_idx
  ON community_notification_outbox(available_at, created_at)
  WHERE sent_at IS NULL AND attempts < 10;

CREATE FUNCTION validate_community_translation_suggestion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  reviewer_has_role BOOLEAN;
  public_base_exists BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' OR NEW.decision_note IS NOT NULL
      OR NEW.withdrawn_by_community_user_id IS NOT NULL
      OR NEW.moderated_by_editorial_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'community suggestions must begin pending and without a decision';
    END IF;
    SELECT EXISTS (
      SELECT 1
      FROM editorial_content_items AS item
      JOIN verse_translations AS translation ON translation.content_id = item.content_id
      JOIN scripture_sources AS translation_source
        ON translation_source.source_id = item.source_id
       AND translation_source.rights_status = 'approved'
       AND (item.license_reference = translation_source.license_name
         OR item.license_reference = translation_source.license_url)
      JOIN scripture_verse_revisions AS canonical_revision
        ON canonical_revision.revision_id = item.canonical_revision_id
       AND canonical_revision.chapter_number = item.chapter_number
       AND canonical_revision.verse_number = item.verse_number
       AND canonical_revision.verification_status = 'verified'
      JOIN scripture_import_records AS canonical_record
        ON canonical_record.revision_id = canonical_revision.revision_id
       AND canonical_record.chapter_number = item.chapter_number
       AND canonical_record.verse_number = item.verse_number
      JOIN scripture_publications AS canonical_publication
        ON canonical_publication.import_id = canonical_record.import_id
       AND canonical_publication.edition_id = canonical_record.edition_id
       AND canonical_publication.status = 'published'
      JOIN scripture_import_runs AS canonical_import
        ON canonical_import.import_id = canonical_publication.import_id
       AND canonical_import.edition_id = canonical_publication.edition_id
       AND canonical_import.status = 'validated'
      JOIN scripture_editions AS canonical_edition
        ON canonical_edition.edition_id = canonical_publication.edition_id
       AND canonical_edition.verification_status = 'verified'
      JOIN scripture_sources AS canonical_source
        ON canonical_source.source_id = canonical_edition.source_id
       AND canonical_source.rights_status = 'approved'
      WHERE item.content_id = NEW.base_content_id
        AND item.content_type = 'verse_translation'
        AND item.workflow_status = 'published'
        AND translation.status = 'published'
        AND translation.verification_status = 'verified'
        AND translation.reviewed_at IS NOT NULL
        AND item.chapter_number = NEW.chapter_number
        AND item.verse_number = NEW.verse_number
        AND item.language_code = NEW.language_code
    ) INTO public_base_exists;
    IF NOT public_base_exists THEN
      RAISE EXCEPTION 'suggestions must target a currently public, rights-cleared translation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM community_users WHERE user_id = NEW.user_id AND active AND email_verified_at IS NOT NULL) THEN
      RAISE EXCEPTION 'an active, verified community account is required';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.suggestion_id IS DISTINCT FROM OLD.suggestion_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.base_content_id IS DISTINCT FROM OLD.base_content_id
    OR NEW.chapter_number IS DISTINCT FROM OLD.chapter_number
    OR NEW.verse_number IS DISTINCT FROM OLD.verse_number
    OR NEW.language_code IS DISTINCT FROM OLD.language_code
    OR NEW.suggested_text IS DISTINCT FROM OLD.suggested_text
    OR NEW.rationale IS DISTINCT FROM OLD.rationale
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'community suggestion content and ownership are immutable';
  END IF;
  IF NEW.status = OLD.status THEN
    IF NEW.decision_note IS DISTINCT FROM OLD.decision_note
      OR NEW.withdrawn_by_community_user_id IS DISTINCT FROM OLD.withdrawn_by_community_user_id
      OR NEW.moderated_by_editorial_user_id IS DISTINCT FROM OLD.moderated_by_editorial_user_id THEN
      RAISE EXCEPTION 'suggestion decision metadata may only change with an audited status transition';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'withdrawn' THEN
    IF NEW.withdrawn_by_community_user_id IS DISTINCT FROM OLD.user_id
      OR NEW.moderated_by_editorial_user_id IS NOT NULL OR NEW.decision_note IS NOT NULL
      OR NOT EXISTS (SELECT 1 FROM community_users WHERE user_id = OLD.user_id AND active) THEN
      RAISE EXCEPTION 'only the active suggestion owner may withdraw a pending suggestion';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF (OLD.status = 'pending' AND NEW.status IN ('in_review', 'accepted', 'rejected'))
    OR (OLD.status = 'in_review' AND NEW.status IN ('accepted', 'rejected')) THEN
    IF NEW.moderated_by_editorial_user_id IS NULL
      OR NEW.withdrawn_by_community_user_id IS NOT NULL
      OR NEW.decision_note IS NULL OR length(trim(NEW.decision_note)) = 0 THEN
      RAISE EXCEPTION 'editorial decisions require an authenticated reviewer and a note';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM editorial_users AS user_record
      JOIN editorial_user_roles AS user_role ON user_role.user_id = user_record.user_id
      WHERE user_record.user_id = NEW.moderated_by_editorial_user_id AND user_record.active
        AND user_role.role IN ('language_reviewer', 'scriptural_reviewer', 'administrator')
    ) INTO reviewer_has_role;
    IF NOT reviewer_has_role THEN
      RAISE EXCEPTION 'community suggestion moderation requires an active editorial reviewer';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'invalid community suggestion transition from % to %', OLD.status, NEW.status;
END;
$$;

CREATE TRIGGER community_translation_suggestion_guard
BEFORE INSERT OR UPDATE ON community_translation_suggestions
FOR EACH ROW EXECUTE FUNCTION validate_community_translation_suggestion();

CREATE FUNCTION audit_community_translation_suggestion() RETURNS trigger LANGUAGE plpgsql AS $$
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
    INSERT INTO community_translation_suggestion_events (
      suggestion_id, previous_status, new_status, actor_kind,
      community_user_id, editorial_user_id, note
    ) VALUES (
      NEW.suggestion_id, NULL, NEW.status, actor_kind, actor_community, actor_editorial, event_note
    ) RETURNING event_id INTO event_identifier;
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
    INSERT INTO community_translation_suggestion_events (
      suggestion_id, previous_status, new_status, actor_kind,
      community_user_id, editorial_user_id, note
    ) VALUES (
      NEW.suggestion_id, OLD.status, NEW.status, actor_kind, actor_community, actor_editorial, event_note
    ) RETURNING event_id INTO event_identifier;

    IF NEW.status IN ('in_review', 'accepted', 'rejected') THEN
      INSERT INTO community_notification_outbox (
        event_id, suggestion_id, community_user_id, status
      ) VALUES (event_identifier, NEW.suggestion_id, NEW.user_id, NEW.status);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_translation_suggestion_audit
AFTER INSERT OR UPDATE ON community_translation_suggestions
FOR EACH ROW EXECUTE FUNCTION audit_community_translation_suggestion();

CREATE FUNCTION prevent_community_suggestion_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'community suggestion history is append-only';
END;
$$;
CREATE TRIGGER community_suggestion_events_immutable
BEFORE UPDATE OR DELETE ON community_translation_suggestion_events
FOR EACH ROW EXECUTE FUNCTION prevent_community_suggestion_event_mutation();

-- The standard Docker application role may perform only the operations needed
-- by these routes. Other deployments should grant the same narrow privileges
-- to their own API runtime role (see the Phase 7 community runbook).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON community_users, community_identities, community_magic_link_tokens, community_oauth_states, community_sessions, community_rate_limit_buckets, community_translation_suggestions, community_notification_outbox TO gita_app';
    EXECUTE 'GRANT SELECT, INSERT ON community_translation_suggestion_events TO gita_app';
  END IF;
END;
$$;
