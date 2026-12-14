CREATE TYPE editorial_content_type AS ENUM (
  'verse_translation', 'word_meanings', 'verse_explanation', 'chapter_translation'
);
CREATE TYPE editorial_content_status AS ENUM (
  'draft', 'submitted_for_review', 'under_review', 'revision_requested',
  'approved', 'published', 'rejected', 'archived', 'unpublished'
);
CREATE TYPE editorial_role AS ENUM (
  'writer', 'language_reviewer', 'scriptural_reviewer', 'publisher', 'administrator'
);
CREATE TYPE editorial_review_type AS ENUM ('language', 'scriptural');
CREATE TYPE editorial_review_decision AS ENUM ('approved', 'revision_requested', 'rejected');
CREATE TYPE interpretation_type AS ENUM (
  'simple_explanation', 'contextual_note', 'traditional_commentary', 'practical_interpretation'
);
CREATE TYPE source_kind AS ENUM ('scripture', 'translation', 'commentary', 'editorial', 'other');

CREATE FUNCTION editorial_source_kind_matches(requested_type editorial_content_type, requested_kind source_kind)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE requested_type
    WHEN 'verse_translation' THEN requested_kind IN ('translation', 'editorial', 'other')
    WHEN 'chapter_translation' THEN requested_kind IN ('translation', 'editorial', 'other')
    WHEN 'word_meanings' THEN requested_kind IN ('commentary', 'editorial', 'other')
    WHEN 'verse_explanation' THEN requested_kind IN ('commentary', 'editorial', 'other')
  END;
$$;

CREATE TABLE editorial_users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (length(trim(email)) > 0),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_human BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disabled_at TIMESTAMPTZ,
  CHECK ((active AND disabled_at IS NULL) OR (NOT active AND disabled_at IS NOT NULL))
);

CREATE TABLE editorial_user_roles (
  user_id UUID NOT NULL REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  role editorial_role NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_by TEXT NOT NULL CHECK (length(trim(assigned_by)) > 0),
  PRIMARY KEY (user_id, role)
);

-- API keys are opaque, random bearer secrets. Only the SHA-256 digest is stored.
CREATE TABLE editorial_api_keys (
  key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  token_sha256 CHAR(64) NOT NULL UNIQUE CHECK (token_sha256 ~ '^[a-f0-9]{64}$'),
  label TEXT NOT NULL CHECK (length(trim(label)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

ALTER TABLE scripture_sources ADD COLUMN source_kind source_kind NOT NULL DEFAULT 'scripture';

CREATE TABLE editorial_content_items (
  content_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type editorial_content_type NOT NULL,
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number) ON DELETE RESTRICT,
  verse_number SMALLINT CHECK (verse_number IS NULL OR verse_number BETWEEN 1 AND 100),
  language_code TEXT NOT NULL REFERENCES languages(code),
  version INTEGER NOT NULL CHECK (version > 0),
  workflow_status editorial_content_status NOT NULL DEFAULT 'draft',
  source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  canonical_revision_id BIGINT REFERENCES scripture_verse_revisions(revision_id) ON DELETE RESTRICT,
  license_reference TEXT,
  translator_name TEXT,
  translator_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  author_name TEXT,
  editorial_attribution TEXT,
  is_ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  updated_by_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  published_by_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  review_round INTEGER NOT NULL DEFAULT 0 CHECK (review_round >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  CHECK (
    (content_type = 'chapter_translation' AND verse_number IS NULL AND canonical_revision_id IS NULL)
    OR (content_type <> 'chapter_translation' AND verse_number IS NOT NULL)
  ),
  CHECK (workflow_status = 'unpublished' OR created_by_user_id IS NOT NULL),
  CHECK (workflow_status <> 'published' OR (published_by_user_id IS NOT NULL AND published_at IS NOT NULL))
);

CREATE UNIQUE INDEX editorial_content_verse_version_uq
  ON editorial_content_items(content_type, chapter_number, verse_number, language_code, version)
  WHERE verse_number IS NOT NULL;
CREATE UNIQUE INDEX editorial_content_chapter_version_uq
  ON editorial_content_items(content_type, chapter_number, language_code, version)
  WHERE verse_number IS NULL;
CREATE UNIQUE INDEX editorial_content_one_published_verse_uq
  ON editorial_content_items(content_type, chapter_number, verse_number, language_code)
  WHERE verse_number IS NOT NULL AND workflow_status = 'published';
CREATE UNIQUE INDEX editorial_content_one_published_chapter_uq
  ON editorial_content_items(content_type, chapter_number, language_code)
  WHERE verse_number IS NULL AND workflow_status = 'published';
CREATE INDEX editorial_content_language_state_idx
  ON editorial_content_items(language_code, workflow_status, content_type, chapter_number, verse_number);
CREATE INDEX editorial_content_canonical_revision_idx ON editorial_content_items(canonical_revision_id);

ALTER TABLE verse_translations
  ADD COLUMN content_id UUID,
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN canonical_revision_id BIGINT REFERENCES scripture_verse_revisions(revision_id) ON DELETE RESTRICT;

INSERT INTO editorial_content_items (
  content_type, chapter_number, verse_number, language_code, version, workflow_status,
  source_id, created_at, updated_at
)
SELECT 'verse_translation', chapter_number, verse_number, language_code, 1, 'unpublished',
       source_id, COALESCE(reviewed_at, now()), COALESCE(reviewed_at, now())
FROM verse_translations;
UPDATE verse_translations AS translation
SET content_id = item.content_id
FROM editorial_content_items AS item
WHERE item.content_type = 'verse_translation'
  AND item.chapter_number = translation.chapter_number
  AND item.verse_number = translation.verse_number
  AND item.language_code = translation.language_code
  AND item.version = translation.version;
ALTER TABLE verse_translations
  ALTER COLUMN content_id SET NOT NULL,
  DROP CONSTRAINT verse_translations_pkey,
  ADD CONSTRAINT verse_translations_pkey PRIMARY KEY (content_id),
  ADD CONSTRAINT verse_translations_content_id_fkey FOREIGN KEY (content_id)
    REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  ADD CONSTRAINT verse_translations_reference_version_uq UNIQUE (chapter_number, verse_number, language_code, version);
CREATE UNIQUE INDEX verse_translations_one_workflow_published
  ON verse_translations(chapter_number, verse_number, language_code)
  WHERE status = 'published';

ALTER TABLE verse_word_meanings
  ADD COLUMN content_id UUID,
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN transliteration TEXT,
  ADD COLUMN grammatical_notes TEXT,
  ADD COLUMN contextual_notes TEXT;

INSERT INTO editorial_content_items (
  content_type, chapter_number, verse_number, language_code, version, workflow_status, source_id
)
SELECT 'word_meanings', grouped.chapter_number, grouped.verse_number, grouped.language_code,
       grouped.version, 'unpublished', grouped.source_id
FROM (
  SELECT chapter_number, verse_number, language_code, source_id,
         row_number() OVER (
           PARTITION BY chapter_number, verse_number, language_code ORDER BY source_id NULLS FIRST
         )::integer AS version
  FROM (
    SELECT DISTINCT chapter_number, verse_number, language_code, source_id
    FROM verse_word_meanings
  ) AS distinct_sources
) AS grouped;
UPDATE verse_word_meanings AS meaning
SET content_id = item.content_id, version = item.version
FROM editorial_content_items AS item
WHERE item.content_type = 'word_meanings'
  AND item.chapter_number = meaning.chapter_number
  AND item.verse_number = meaning.verse_number
  AND item.language_code = meaning.language_code
  AND item.source_id IS NOT DISTINCT FROM meaning.source_id;
ALTER TABLE verse_word_meanings
  ALTER COLUMN content_id SET NOT NULL,
  DROP CONSTRAINT verse_word_meanings_pkey,
  ADD CONSTRAINT verse_word_meanings_pkey PRIMARY KEY (content_id, sequence),
  ADD CONSTRAINT verse_word_meanings_content_id_fkey FOREIGN KEY (content_id)
    REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT;

ALTER TABLE commentaries
  ADD COLUMN content_id UUID,
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN interpretation_type interpretation_type NOT NULL DEFAULT 'traditional_commentary';

INSERT INTO editorial_content_items (
  content_type, chapter_number, verse_number, language_code, version, workflow_status,
  source_id, author_name, created_at, updated_at
)
SELECT 'verse_explanation', chapter_number, verse_number, language_code,
       row_number() OVER (
         PARTITION BY chapter_number, verse_number, language_code ORDER BY id
       )::integer,
       'unpublished', source_id, author_name, created_at, created_at
FROM commentaries;
WITH numbered_commentaries AS (
  SELECT id, row_number() OVER (
    PARTITION BY chapter_number, verse_number, language_code ORDER BY id
  )::integer AS version
  FROM commentaries
)
UPDATE commentaries AS commentary
SET version = numbered_commentaries.version
FROM numbered_commentaries
WHERE commentary.id = numbered_commentaries.id;
UPDATE commentaries AS commentary
SET content_id = item.content_id
FROM editorial_content_items AS item
WHERE item.content_type = 'verse_explanation'
  AND item.chapter_number = commentary.chapter_number
  AND item.verse_number = commentary.verse_number
  AND item.language_code = commentary.language_code
  AND item.version = commentary.version;
ALTER TABLE commentaries
  ALTER COLUMN content_id SET NOT NULL,
  ADD CONSTRAINT commentaries_content_id_fkey FOREIGN KEY (content_id)
    REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  ADD CONSTRAINT commentaries_content_id_uq UNIQUE (content_id);

ALTER TABLE chapter_summaries
  ADD COLUMN content_id UUID,
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN title TEXT,
  ADD COLUMN introduction TEXT,
  ADD COLUMN key_concepts JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(key_concepts) = 'array'),
  ADD COLUMN learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(learning_objectives) = 'array');

INSERT INTO editorial_content_items (
  content_type, chapter_number, verse_number, language_code, version, workflow_status,
  source_id, created_at, updated_at
)
SELECT 'chapter_translation', chapter_number, NULL, language_code, 1, 'unpublished',
       source_id, COALESCE(reviewed_at, now()), COALESCE(reviewed_at, now())
FROM chapter_summaries;
UPDATE chapter_summaries AS summary
SET content_id = item.content_id
FROM editorial_content_items AS item
WHERE item.content_type = 'chapter_translation'
  AND item.chapter_number = summary.chapter_number
  AND item.language_code = summary.language_code
  AND item.version = summary.version;
ALTER TABLE chapter_summaries
  ALTER COLUMN content_id SET NOT NULL,
  DROP CONSTRAINT chapter_summaries_pkey,
  ADD CONSTRAINT chapter_summaries_pkey PRIMARY KEY (content_id),
  ADD CONSTRAINT chapter_summaries_content_id_fkey FOREIGN KEY (content_id)
    REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  ADD CONSTRAINT chapter_summaries_reference_version_uq UNIQUE (chapter_number, language_code, version);

ALTER TABLE editorial_content_items
  ADD CONSTRAINT editorial_content_source_license_check CHECK (
    workflow_status IN ('draft', 'unpublished')
    OR source_id IS NOT NULL
    OR NULLIF(trim(editorial_attribution), '') IS NOT NULL
  );

CREATE TABLE translation_reviews (
  review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  review_round INTEGER NOT NULL CHECK (review_round > 0),
  review_type editorial_review_type NOT NULL,
  reviewer_user_id UUID NOT NULL REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  reviewer_is_human BOOLEAN NOT NULL DEFAULT FALSE,
  decision editorial_review_decision NOT NULL,
  comments TEXT NOT NULL CHECK (length(trim(comments)) > 0),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (content_id, review_round, review_type)
);
CREATE INDEX translation_reviews_actor_idx ON translation_reviews(reviewer_user_id, reviewed_at DESC);

CREATE TABLE content_revisions (
  revision_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  version INTEGER NOT NULL CHECK (version > 0),
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  snapshot JSONB NOT NULL,
  changed_by_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  change_reason TEXT NOT NULL DEFAULT 'Content updated',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (content_id, revision_number)
);
CREATE INDEX content_revisions_content_idx ON content_revisions(content_id, revision_number DESC);

CREATE TABLE editorial_audit_logs (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES editorial_users(user_id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  previous_status editorial_content_status,
  new_status editorial_content_status,
  note TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX editorial_audit_content_idx ON editorial_audit_logs(content_id, created_at DESC);

CREATE FUNCTION prevent_editorial_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'editorial history is append-only';
END;
$$;
CREATE TRIGGER translation_reviews_immutable
BEFORE UPDATE OR DELETE ON translation_reviews
FOR EACH ROW EXECUTE FUNCTION prevent_editorial_history_mutation();
CREATE TRIGGER content_revisions_immutable
BEFORE UPDATE OR DELETE ON content_revisions
FOR EACH ROW EXECUTE FUNCTION prevent_editorial_history_mutation();
CREATE TRIGGER editorial_audit_logs_immutable
BEFORE UPDATE OR DELETE ON editorial_audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_editorial_history_mutation();

CREATE FUNCTION validate_editorial_content_link() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  item editorial_content_items%ROWTYPE;
  expected_type editorial_content_type;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'verse_translations' THEN expected_type := 'verse_translation';
    WHEN 'verse_word_meanings' THEN expected_type := 'word_meanings';
    WHEN 'commentaries' THEN expected_type := 'verse_explanation';
    WHEN 'chapter_summaries' THEN expected_type := 'chapter_translation';
    ELSE RAISE EXCEPTION 'unsupported editorial content table %', TG_TABLE_NAME;
  END CASE;

  SELECT * INTO item FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NOT FOUND OR item.content_type <> expected_type
    OR item.chapter_number <> NEW.chapter_number
    OR item.language_code <> NEW.language_code
    OR item.version <> NEW.version
    OR item.source_id IS DISTINCT FROM NEW.source_id THEN
    RAISE EXCEPTION 'editorial content item does not match its typed record';
  END IF;
  IF expected_type = 'chapter_translation' THEN
    IF item.verse_number IS NOT NULL THEN
      RAISE EXCEPTION 'chapter translation cannot reference a verse';
    END IF;
  ELSIF item.verse_number IS DISTINCT FROM NEW.verse_number THEN
    RAISE EXCEPTION 'editorial content verse reference does not match its typed record';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER verse_translations_editorial_link
BEFORE INSERT OR UPDATE ON verse_translations
FOR EACH ROW EXECUTE FUNCTION validate_editorial_content_link();
CREATE TRIGGER verse_word_meanings_editorial_link
BEFORE INSERT OR UPDATE ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION validate_editorial_content_link();

CREATE FUNCTION validate_word_meaning_canonical_token() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  item editorial_content_items%ROWTYPE;
  canonical_text TEXT;
  normalized_text TEXT;
  token_found BOOLEAN;
BEGIN
  SELECT * INTO item FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NOT FOUND OR item.content_type <> 'word_meanings' THEN
    RAISE EXCEPTION 'word meaning must reference a word-meanings editorial item';
  END IF;
  IF item.canonical_revision_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT revision.devanagari_text INTO canonical_text
  FROM scripture_verse_revisions AS revision
  JOIN scripture_editions AS edition ON edition.edition_id = revision.edition_id
  JOIN scripture_sources AS canonical_source
    ON canonical_source.source_id = edition.source_id AND canonical_source.rights_status = 'approved'
  WHERE revision.revision_id = item.canonical_revision_id
    AND revision.chapter_number = item.chapter_number
    AND revision.verse_number = item.verse_number
    AND revision.verification_status = 'verified'
    AND edition.verification_status = 'verified';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'word meanings require a verified canonical Sanskrit verse';
  END IF;
  normalized_text := regexp_replace(canonical_text, '[[:space:]।॥,;:!?|·—–-]+', ' ', 'g');
  normalized_text := regexp_replace(trim(normalized_text), '[[:space:]]+', ' ', 'g');
  SELECT EXISTS (
    SELECT 1 FROM regexp_split_to_table(normalized_text, ' ') AS canonical_word
    WHERE canonical_word = NEW.word
  ) INTO token_found;
  IF NOT token_found THEN
    RAISE EXCEPTION 'Sanskrit word meaning must match a canonical verse token exactly';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER verse_word_meanings_canonical_token
BEFORE INSERT OR UPDATE OF word, content_id ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION validate_word_meaning_canonical_token();

CREATE TRIGGER commentaries_editorial_link
BEFORE INSERT OR UPDATE ON commentaries
FOR EACH ROW EXECUTE FUNCTION validate_editorial_content_link();
CREATE TRIGGER chapter_summaries_editorial_link
BEFORE INSERT OR UPDATE ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION validate_editorial_content_link();

CREATE FUNCTION validate_translation_review() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  item editorial_content_items%ROWTYPE;
  required_role editorial_role;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'translation reviews are append-only';
  END IF;
  SELECT * INTO item FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NOT FOUND OR item.workflow_status NOT IN ('submitted_for_review', 'under_review')
    OR item.review_round <> NEW.review_round THEN
    RAISE EXCEPTION 'content must be submitted in the current review round';
  END IF;
  required_role := CASE NEW.review_type
    WHEN 'language' THEN 'language_reviewer'::editorial_role
    ELSE 'scriptural_reviewer'::editorial_role
  END;
  IF NOT EXISTS (
    SELECT 1 FROM editorial_users AS user_record
    JOIN editorial_user_roles AS user_role ON user_role.user_id = user_record.user_id
    WHERE user_record.user_id = NEW.reviewer_user_id AND user_record.active
      AND user_record.is_human AND user_role.role = required_role
  ) THEN
    RAISE EXCEPTION 'reviewer must be an active human with the required editorial role';
  END IF;
  NEW.reviewer_is_human := TRUE;
  IF NEW.reviewer_user_id = item.created_by_user_id OR NEW.reviewer_user_id = item.translator_user_id THEN
    RAISE EXCEPTION 'an author or translator cannot review their own content';
  END IF;
  IF NEW.decision = 'approved' AND EXISTS (
    SELECT 1 FROM translation_reviews AS previous_review
    WHERE previous_review.content_id = NEW.content_id
      AND previous_review.review_round = NEW.review_round
      AND previous_review.decision = 'approved'
      AND previous_review.reviewer_user_id = NEW.reviewer_user_id
      AND previous_review.review_type <> NEW.review_type
  ) THEN
    RAISE EXCEPTION 'language and scriptural approvals require different reviewers';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER translation_reviews_validate
BEFORE INSERT OR UPDATE OR DELETE ON translation_reviews
FOR EACH ROW EXECUTE FUNCTION validate_translation_review();

CREATE FUNCTION guard_editorial_content_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  actor_role_ok BOOLEAN;
  language_reviewer UUID;
  scriptural_reviewer UUID;
  rights_status rights_review_status;
  canonical_text TEXT;
  normalized_canonical_text TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.workflow_status NOT IN ('draft', 'unpublished') THEN
      RAISE EXCEPTION 'new editorial content must begin as a draft';
    END IF;
    IF NEW.workflow_status = 'draft' AND NEW.created_by_user_id IS NULL THEN
      RAISE EXCEPTION 'new editorial drafts require an authenticated author';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.content_id IS DISTINCT FROM OLD.content_id
    OR NEW.content_type IS DISTINCT FROM OLD.content_type
    OR NEW.chapter_number IS DISTINCT FROM OLD.chapter_number
    OR NEW.verse_number IS DISTINCT FROM OLD.verse_number
    OR NEW.language_code IS DISTINCT FROM OLD.language_code
    OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'editorial content identity and version are immutable';
  END IF;

  IF NEW.workflow_status = OLD.workflow_status THEN
    IF OLD.workflow_status NOT IN ('draft', 'revision_requested')
      AND (NEW.source_id IS DISTINCT FROM OLD.source_id
        OR NEW.canonical_revision_id IS DISTINCT FROM OLD.canonical_revision_id
        OR NEW.license_reference IS DISTINCT FROM OLD.license_reference
        OR NEW.translator_name IS DISTINCT FROM OLD.translator_name
        OR NEW.translator_user_id IS DISTINCT FROM OLD.translator_user_id
        OR NEW.author_name IS DISTINCT FROM OLD.author_name
        OR NEW.editorial_attribution IS DISTINCT FROM OLD.editorial_attribution
        OR NEW.is_ai_assisted IS DISTINCT FROM OLD.is_ai_assisted) THEN
      RAISE EXCEPTION 'submitted editorial provenance is immutable; create a new version';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT (
    (OLD.workflow_status IN ('draft', 'revision_requested') AND NEW.workflow_status = 'submitted_for_review')
    OR (OLD.workflow_status = 'submitted_for_review' AND NEW.workflow_status = 'under_review')
    OR (OLD.workflow_status = 'under_review' AND NEW.workflow_status IN ('approved', 'revision_requested', 'rejected'))
    OR (OLD.workflow_status = 'approved' AND NEW.workflow_status IN ('published', 'revision_requested', 'archived'))
    OR (OLD.workflow_status = 'published' AND NEW.workflow_status IN ('unpublished', 'archived'))
    OR (OLD.workflow_status = 'rejected' AND NEW.workflow_status IN ('draft', 'archived'))
    OR (OLD.workflow_status IN ('draft', 'revision_requested', 'unpublished') AND NEW.workflow_status = 'archived')
  ) THEN
    RAISE EXCEPTION 'invalid editorial content transition from % to %', OLD.workflow_status, NEW.workflow_status;
  END IF;
  IF NEW.updated_by_user_id IS NULL THEN
    RAISE EXCEPTION 'editorial state transitions require an authenticated actor';
  END IF;

  IF NEW.workflow_status = 'submitted_for_review' THEN
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('writer', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok OR NEW.updated_by_user_id <> NEW.created_by_user_id THEN
      RAISE EXCEPTION 'only the author may submit a draft for review';
    END IF;
    IF NEW.review_round <> OLD.review_round + 1 THEN
      RAISE EXCEPTION 'submitting content must open the next review round';
    END IF;
    IF NEW.source_id IS NULL OR NULLIF(trim(NEW.license_reference), '') IS NULL THEN
      RAISE EXCEPTION 'submission requires a registered source and exact license reference';
    END IF;
    IF NEW.content_type = 'verse_translation'
      AND NULLIF(trim(NEW.translator_name), '') IS NULL THEN
      RAISE EXCEPTION 'translation submission requires translator attribution';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) THEN
      RAISE EXCEPTION 'submission requires approved source rights, a matching source kind, and the registered license reference';
    END IF;
    IF NEW.content_type <> 'chapter_translation' AND (
      NEW.canonical_revision_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM scripture_verse_revisions AS revision
        JOIN scripture_editions AS edition ON edition.edition_id = revision.edition_id
        JOIN scripture_sources AS canonical_source
          ON canonical_source.source_id = edition.source_id AND canonical_source.rights_status = 'approved'
        WHERE revision.revision_id = NEW.canonical_revision_id
          AND revision.chapter_number = NEW.chapter_number AND revision.verse_number = NEW.verse_number
          AND revision.verification_status = 'verified' AND edition.verification_status = 'verified'
      )
    ) THEN
      RAISE EXCEPTION 'verse content must reference a verified canonical Sanskrit revision from an approved edition';
    END IF;
    IF NEW.content_type = 'word_meanings' THEN
      IF NOT EXISTS (SELECT 1 FROM verse_word_meanings WHERE content_id = NEW.content_id) THEN
        RAISE EXCEPTION 'word-meanings submission requires at least one word';
      END IF;
      SELECT revision.devanagari_text INTO canonical_text
      FROM scripture_verse_revisions AS revision
      WHERE revision.revision_id = NEW.canonical_revision_id;
      normalized_canonical_text := regexp_replace(canonical_text, '[[:space:]।॥,;:!?|·—–-]+', ' ', 'g');
      normalized_canonical_text := regexp_replace(trim(normalized_canonical_text), '[[:space:]]+', ' ', 'g');
      IF EXISTS (
        SELECT 1 FROM verse_word_meanings AS meaning
        WHERE meaning.content_id = NEW.content_id AND NOT EXISTS (
          SELECT 1 FROM regexp_split_to_table(normalized_canonical_text, ' ') AS canonical_word
          WHERE canonical_word = meaning.word
        )
      ) THEN
        RAISE EXCEPTION 'every Sanskrit word meaning must match a canonical verse token exactly';
      END IF;
    END IF;
    IF NEW.submitted_at IS NULL THEN NEW.submitted_at := now(); END IF;
  END IF;

  IF NEW.workflow_status = 'under_review' OR NEW.workflow_status IN ('revision_requested', 'rejected') THEN
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id
        AND role IN ('language_reviewer', 'scriptural_reviewer', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN
      RAISE EXCEPTION 'review state transitions require a reviewer';
    END IF;
  END IF;

  IF NEW.workflow_status = 'approved' THEN
    SELECT (max(reviewer_user_id::text) FILTER (WHERE review_type = 'language'))::uuid,
           (max(reviewer_user_id::text) FILTER (WHERE review_type = 'scriptural'))::uuid
      INTO language_reviewer, scriptural_reviewer
    FROM translation_reviews
    WHERE content_id = NEW.content_id AND review_round = NEW.review_round
      AND decision = 'approved' AND reviewer_is_human;
    IF language_reviewer IS NULL OR scriptural_reviewer IS NULL OR language_reviewer = scriptural_reviewer
      OR NEW.created_by_user_id IN (language_reviewer, scriptural_reviewer)
      OR NEW.translator_user_id IN (language_reviewer, scriptural_reviewer) THEN
      RAISE EXCEPTION 'approval requires distinct language and scriptural reviewers who did not author the content';
    END IF;
    IF NEW.source_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) THEN
      RAISE EXCEPTION 'approval requires currently approved source rights, a matching source kind, and license';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id
        AND role IN ('language_reviewer', 'scriptural_reviewer', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'approval requires a qualified reviewer'; END IF;
    IF NEW.approved_at IS NULL THEN NEW.approved_at := now(); END IF;
  END IF;

  IF NEW.workflow_status = 'published' THEN
    IF OLD.workflow_status <> 'approved' OR NEW.published_by_user_id IS DISTINCT FROM NEW.updated_by_user_id
      OR NEW.published_at IS NULL THEN
      RAISE EXCEPTION 'publishing requires an approved record and a named publisher';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('publisher', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'publisher permission is required'; END IF;
    SELECT (max(reviewer_user_id::text) FILTER (WHERE review_type = 'language'))::uuid,
           (max(reviewer_user_id::text) FILTER (WHERE review_type = 'scriptural'))::uuid
      INTO language_reviewer, scriptural_reviewer
    FROM translation_reviews
    WHERE content_id = NEW.content_id AND review_round = NEW.review_round
      AND decision = 'approved' AND reviewer_is_human;
    IF NEW.updated_by_user_id IN (NEW.created_by_user_id, NEW.translator_user_id, language_reviewer, scriptural_reviewer) THEN
      RAISE EXCEPTION 'the publisher must be separate from the author, translator, and reviewers';
    END IF;
    IF NEW.source_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) THEN
      RAISE EXCEPTION 'publication requires current source rights, a matching source kind, and license approval';
    END IF;
    IF NEW.content_type = 'chapter_translation' AND NOT EXISTS (
      SELECT 1 FROM chapters WHERE number = NEW.chapter_number AND status = 'published'
    ) THEN
      RAISE EXCEPTION 'chapter metadata can be published only for a published chapter';
    END IF;
    IF NEW.content_type <> 'chapter_translation' AND NOT EXISTS (
      SELECT 1
      FROM scripture_verse_revisions AS revision
      JOIN scripture_import_records AS record ON record.revision_id = revision.revision_id
      JOIN scripture_publications AS publication
        ON publication.import_id = record.import_id AND publication.edition_id = record.edition_id
       AND publication.status = 'published'
      JOIN scripture_editions AS edition
        ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
      JOIN scripture_sources AS scripture_source
        ON scripture_source.source_id = edition.source_id AND scripture_source.rights_status = 'approved'
      WHERE revision.revision_id = NEW.canonical_revision_id
        AND revision.chapter_number = NEW.chapter_number AND revision.verse_number = NEW.verse_number
        AND revision.verification_status = 'verified'
    ) THEN
      RAISE EXCEPTION 'publication requires the matching verified Sanskrit verse from the published canonical edition';
    END IF;
  END IF;

  IF NEW.workflow_status IN ('archived', 'unpublished') THEN
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('publisher', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'publisher permission is required to archive or unpublish content'; END IF;
    IF NEW.workflow_status = 'archived' AND NEW.archived_at IS NULL THEN NEW.archived_at := now(); END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER editorial_content_transition_guard
BEFORE INSERT OR UPDATE ON editorial_content_items
FOR EACH ROW EXECUTE FUNCTION guard_editorial_content_transition();

CREATE FUNCTION audit_editorial_content_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.workflow_status IS DISTINCT FROM OLD.workflow_status THEN
    INSERT INTO editorial_audit_logs (
      content_id, actor_user_id, action, previous_status, new_status, note, details
    ) VALUES (
      NEW.content_id, NEW.updated_by_user_id, 'status_transition', OLD.workflow_status, NEW.workflow_status,
      COALESCE(NULLIF(trim(NEW.editorial_attribution), ''), 'Editorial workflow state changed.'),
      jsonb_build_object('reviewRound', NEW.review_round, 'version', NEW.version)
    );
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER editorial_content_audit
AFTER UPDATE ON editorial_content_items
FOR EACH ROW EXECUTE FUNCTION audit_editorial_content_transition();

CREATE FUNCTION capture_editorial_content_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor_id UUID;
  next_revision INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) IS NOT DISTINCT FROM to_jsonb(OLD) THEN RETURN NEW; END IF;
  SELECT updated_by_user_id INTO actor_id FROM editorial_content_items WHERE content_id = OLD.content_id;
  SELECT COALESCE(max(revision_number), 0) + 1 INTO next_revision
  FROM content_revisions WHERE content_id = OLD.content_id;
  INSERT INTO content_revisions (content_id, version, revision_number, snapshot, changed_by_user_id)
  VALUES (OLD.content_id, OLD.version, next_revision, to_jsonb(OLD), actor_id);
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER verse_translation_content_revision
BEFORE UPDATE OR DELETE ON verse_translations
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();
CREATE TRIGGER word_meaning_content_revision
BEFORE UPDATE OR DELETE ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();
CREATE TRIGGER commentary_content_revision
BEFORE UPDATE OR DELETE ON commentaries
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();
CREATE TRIGGER chapter_summary_content_revision
BEFORE UPDATE OR DELETE ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();

CREATE FUNCTION prevent_published_editorial_content_mutation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  current_status editorial_content_status;
  immutable_fields TEXT[] := ARRAY[
    'status', 'verification_status', 'reviewed_at', 'verified_by', 'verified_at',
    'verification_method', 'verification_evidence'
  ];
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT workflow_status INTO current_status
    FROM editorial_content_items WHERE content_id = NEW.content_id;
    IF NOT FOUND OR current_status NOT IN ('draft', 'revision_requested') THEN
      RAISE EXCEPTION 'typed editorial content can change only while the editorial item is a draft or revision is requested';
    END IF;
    RETURN NEW;
  END IF;

  SELECT workflow_status INTO current_status
  FROM editorial_content_items WHERE content_id = OLD.content_id;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'published' AND NEW.status = 'published'
      AND NEW.verification_status = 'verified' AND current_status = 'published'
      AND (to_jsonb(NEW) - immutable_fields) IS NOT DISTINCT FROM (to_jsonb(OLD) - immutable_fields) THEN
      RETURN NEW;
    END IF;

    IF OLD.status = 'published' AND NEW.status = 'withdrawn'
      AND current_status IN ('unpublished', 'archived')
      AND (to_jsonb(NEW) - 'status') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
      RETURN NEW;
    END IF;
  END IF;

  IF current_status NOT IN ('draft', 'revision_requested') OR OLD.status = 'published' THEN
    RAISE EXCEPTION 'typed editorial content is immutable after submission; use a new reviewed version';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER verse_translation_published_immutable
BEFORE INSERT OR UPDATE OR DELETE ON verse_translations
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();
CREATE TRIGGER word_meaning_published_immutable
BEFORE INSERT OR UPDATE OR DELETE ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();
CREATE TRIGGER commentary_published_immutable
BEFORE INSERT OR UPDATE OR DELETE ON commentaries
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();
CREATE TRIGGER chapter_summary_published_immutable
BEFORE INSERT OR UPDATE OR DELETE ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();

CREATE FUNCTION require_editorial_parent_published() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  current_status editorial_content_status;
BEGIN
  SELECT workflow_status INTO current_status FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NEW.status = 'published' AND current_status <> 'published' THEN
    RAISE EXCEPTION 'typed content cannot publish unless its reviewed editorial item is published';
  END IF;
  IF NEW.status IN ('draft', 'review', 'withdrawn') AND current_status = 'published' THEN
    RAISE EXCEPTION 'change editorial state before changing a published content row';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER verse_translation_parent_status
BEFORE INSERT OR UPDATE ON verse_translations
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();
CREATE TRIGGER word_meaning_parent_status
BEFORE INSERT OR UPDATE ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();
CREATE TRIGGER commentary_parent_status
BEFORE INSERT OR UPDATE ON commentaries
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();
CREATE TRIGGER chapter_summary_parent_status
BEFORE INSERT OR UPDATE ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();

CREATE VIEW translation_sources AS
SELECT source_id, slug, title AS source_name, publisher, authors, citation, source_url,
       license_name, license_url, attribution_text, rights_evidence, rights_status,
       rights_reviewed_by, rights_reviewed_at, source_kind
FROM scripture_sources
WHERE source_kind IN ('translation', 'commentary', 'editorial', 'other');

CREATE VIEW word_meanings AS
SELECT meaning.content_id, meaning.version, meaning.chapter_number, meaning.verse_number,
       meaning.language_code, meaning.sequence AS word_order, meaning.word AS sanskrit_word,
       meaning.transliteration, meaning.meaning AS localized_meaning,
       meaning.grammatical_notes, meaning.contextual_notes, item.workflow_status,
       item.is_ai_assisted, item.source_id, item.license_reference, item.editorial_attribution,
       item.created_at, item.updated_at, item.published_at
FROM verse_word_meanings AS meaning
JOIN editorial_content_items AS item ON item.content_id = meaning.content_id;

CREATE VIEW verse_explanations AS
SELECT commentary.content_id, commentary.version, commentary.chapter_number, commentary.verse_number,
       commentary.language_code, commentary.interpretation_type, commentary.body AS explanation,
       commentary.author_name, commentary.source_name, commentary.source_url,
       item.workflow_status, item.source_id, item.editorial_attribution, item.is_ai_assisted,
       item.created_at, item.updated_at, item.published_at
FROM commentaries AS commentary
JOIN editorial_content_items AS item ON item.content_id = commentary.content_id;

CREATE VIEW chapter_translations AS
SELECT summary.content_id, summary.version, summary.chapter_number, summary.language_code,
       summary.title, summary.summary, summary.introduction, summary.key_concepts,
       summary.learning_objectives, item.workflow_status, item.source_id, item.license_reference,
       item.is_ai_assisted, item.created_at, item.updated_at, item.published_at
FROM chapter_summaries AS summary
JOIN editorial_content_items AS item ON item.content_id = summary.content_id;

CREATE VIEW language_content_status AS
WITH totals AS (
  SELECT COALESCE(sum(verse_count), 0)::integer AS total_verses FROM chapters
), workflow_counts AS (
  SELECT item.language_code,
    count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
      WHERE item.content_type = 'verse_translation'
        AND item.workflow_status NOT IN ('unpublished', 'archived')
    )::integer AS translated_verses,
    count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
      WHERE item.content_type = 'verse_translation' AND item.workflow_status IN ('approved', 'published')
    )::integer AS approved_verses,
    count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
      WHERE item.content_type = 'verse_translation'
        AND item.workflow_status IN ('under_review', 'revision_requested', 'approved', 'published', 'rejected')
    )::integer AS reviewed_verses,
    count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
      WHERE item.content_type = 'verse_translation' AND item.workflow_status IN ('submitted_for_review', 'under_review')
    )::integer AS pending_reviews,
    count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
      WHERE item.content_type = 'verse_translation' AND item.workflow_status = 'rejected'
    )::integer AS rejected_verses,
    count(*) FILTER (
      WHERE item.workflow_status IN ('submitted_for_review', 'under_review', 'approved', 'published')
        AND item.source_id IS NULL
    )::integer AS missing_source_records,
    count(*) FILTER (
      WHERE item.workflow_status IN ('submitted_for_review', 'under_review', 'approved', 'published')
        AND (item.source_id IS NULL OR item.license_reference IS NULL
          OR length(trim(item.license_reference)) = 0 OR source.rights_status IS DISTINCT FROM 'approved'
          OR (item.license_reference <> source.license_name
            AND item.license_reference IS DISTINCT FROM source.license_url))
    )::integer AS licensing_issues,
    max(item.updated_at) FILTER (WHERE item.workflow_status NOT IN ('unpublished', 'archived')) AS last_updated
  FROM editorial_content_items AS item
  LEFT JOIN scripture_sources AS source ON source.source_id = item.source_id
  GROUP BY item.language_code
), public_content AS (
  SELECT item.language_code, item.chapter_number, item.verse_number, item.content_type
  FROM editorial_content_items AS item
  JOIN verse_translations AS translation ON translation.content_id = item.content_id
  JOIN scripture_sources AS translation_source
    ON translation_source.source_id = item.source_id AND translation_source.rights_status = 'approved'
   AND (item.license_reference = translation_source.license_name
     OR item.license_reference = translation_source.license_url)
  JOIN scripture_verse_revisions AS revision
    ON revision.revision_id = item.canonical_revision_id
   AND revision.chapter_number = item.chapter_number AND revision.verse_number = item.verse_number
   AND revision.verification_status = 'verified'
  JOIN scripture_import_records AS record ON record.revision_id = revision.revision_id
   AND record.chapter_number = item.chapter_number AND record.verse_number = item.verse_number
  JOIN scripture_publications AS publication ON publication.import_id = record.import_id
   AND publication.edition_id = record.edition_id AND publication.status = 'published'
  JOIN scripture_import_runs AS import_run ON import_run.import_id = publication.import_id
   AND import_run.edition_id = publication.edition_id AND import_run.status = 'validated'
  JOIN scripture_editions AS edition ON edition.edition_id = publication.edition_id
   AND edition.verification_status = 'verified'
  JOIN scripture_sources AS canonical_source ON canonical_source.source_id = edition.source_id
   AND canonical_source.rights_status = 'approved'
  WHERE item.content_type = 'verse_translation' AND item.workflow_status = 'published'
    AND translation.status = 'published' AND translation.verification_status = 'verified'
    AND translation.reviewed_at IS NOT NULL

  UNION

  SELECT item.language_code, item.chapter_number, item.verse_number, item.content_type
  FROM editorial_content_items AS item
  JOIN verse_word_meanings AS meaning ON meaning.content_id = item.content_id
  JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
   AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
  JOIN scripture_verse_revisions AS revision ON revision.revision_id = item.canonical_revision_id
   AND revision.chapter_number = item.chapter_number AND revision.verse_number = item.verse_number
   AND revision.verification_status = 'verified'
  JOIN scripture_import_records AS record ON record.revision_id = revision.revision_id
   AND record.chapter_number = item.chapter_number AND record.verse_number = item.verse_number
  JOIN scripture_publications AS publication ON publication.import_id = record.import_id
   AND publication.edition_id = record.edition_id AND publication.status = 'published'
  JOIN scripture_import_runs AS import_run ON import_run.import_id = publication.import_id
   AND import_run.edition_id = publication.edition_id AND import_run.status = 'validated'
  JOIN scripture_editions AS edition ON edition.edition_id = publication.edition_id
   AND edition.verification_status = 'verified'
  JOIN scripture_sources AS canonical_source ON canonical_source.source_id = edition.source_id
   AND canonical_source.rights_status = 'approved'
  WHERE item.content_type = 'word_meanings' AND item.workflow_status = 'published'
    AND meaning.status = 'published' AND meaning.verification_status = 'verified'
    AND meaning.reviewed_at IS NOT NULL

  UNION

  SELECT item.language_code, item.chapter_number, item.verse_number, item.content_type
  FROM editorial_content_items AS item
  JOIN commentaries AS commentary ON commentary.content_id = item.content_id
  JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
   AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
  JOIN scripture_verse_revisions AS revision ON revision.revision_id = item.canonical_revision_id
   AND revision.chapter_number = item.chapter_number AND revision.verse_number = item.verse_number
   AND revision.verification_status = 'verified'
  JOIN scripture_import_records AS record ON record.revision_id = revision.revision_id
   AND record.chapter_number = item.chapter_number AND record.verse_number = item.verse_number
  JOIN scripture_publications AS publication ON publication.import_id = record.import_id
   AND publication.edition_id = record.edition_id AND publication.status = 'published'
  JOIN scripture_import_runs AS import_run ON import_run.import_id = publication.import_id
   AND import_run.edition_id = publication.edition_id AND import_run.status = 'validated'
  JOIN scripture_editions AS edition ON edition.edition_id = publication.edition_id
   AND edition.verification_status = 'verified'
  JOIN scripture_sources AS canonical_source ON canonical_source.source_id = edition.source_id
   AND canonical_source.rights_status = 'approved'
  WHERE item.content_type = 'verse_explanation' AND item.workflow_status = 'published'
    AND commentary.status = 'published' AND commentary.verification_status = 'verified'
    AND commentary.reviewed_at IS NOT NULL

  UNION

  SELECT item.language_code, item.chapter_number, NULL::smallint, item.content_type
  FROM editorial_content_items AS item
  JOIN chapter_summaries AS summary ON summary.content_id = item.content_id
  JOIN chapters AS chapter ON chapter.number = summary.chapter_number AND chapter.status = 'published'
  JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
   AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
  WHERE item.content_type = 'chapter_translation' AND item.workflow_status = 'published'
    AND summary.status = 'published' AND summary.verification_status = 'verified'
    AND summary.reviewed_at IS NOT NULL
), public_counts AS (
  SELECT language_code,
    count(DISTINCT (chapter_number, verse_number)) FILTER (WHERE content_type = 'verse_translation')::integer AS translated_verses,
    count(DISTINCT (chapter_number, verse_number)) FILTER (WHERE content_type = 'word_meanings')::integer AS word_meaning_verses,
    count(DISTINCT (chapter_number, verse_number)) FILTER (WHERE content_type = 'verse_explanation')::integer AS explanation_verses
  FROM public_content GROUP BY language_code
)
SELECT language.code AS language_code, language.english_name, language.native_name,
       totals.total_verses,
       COALESCE(workflow_counts.translated_verses, 0)::integer AS translated_verses,
       COALESCE(workflow_counts.reviewed_verses, 0)::integer AS reviewed_verses,
       COALESCE(workflow_counts.approved_verses, 0)::integer AS approved_verses,
       COALESCE(public_counts.translated_verses, 0)::integer AS published_verses,
       COALESCE(workflow_counts.pending_reviews, 0)::integer AS pending_reviews,
       COALESCE(workflow_counts.rejected_verses, 0)::integer AS rejected_verses,
       COALESCE(public_counts.word_meaning_verses, 0)::integer AS word_meaning_verses,
       CASE WHEN totals.total_verses = 0 THEN 0::numeric
         ELSE round(COALESCE(public_counts.word_meaning_verses, 0) * 100.0 / totals.total_verses, 2) END AS word_meaning_coverage,
       COALESCE(public_counts.explanation_verses, 0)::integer AS explanation_verses,
       CASE WHEN totals.total_verses = 0 THEN 0::numeric
         ELSE round(COALESCE(public_counts.explanation_verses, 0) * 100.0 / totals.total_verses, 2) END AS explanation_coverage,
       COALESCE(workflow_counts.missing_source_records, 0)::integer AS missing_source_records,
       COALESCE(workflow_counts.licensing_issues, 0)::integer AS licensing_issues,
       workflow_counts.last_updated
FROM languages AS language CROSS JOIN totals
LEFT JOIN workflow_counts ON workflow_counts.language_code = language.code
LEFT JOIN public_counts ON public_counts.language_code = language.code;

CREATE VIEW chapter_language_content_status AS
SELECT chapter.number AS chapter_number, language.code AS language_code,
       chapter.verse_count AS total_verses,
       count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
         WHERE item.content_type = 'verse_translation' AND item.workflow_status = 'published'
       )::integer AS published_verses,
       count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
         WHERE item.content_type = 'verse_translation' AND item.workflow_status IN ('submitted_for_review', 'under_review')
       )::integer AS pending_reviews,
       count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
         WHERE item.content_type = 'word_meanings' AND item.workflow_status = 'published'
       )::integer AS word_meaning_verses,
       count(DISTINCT (item.chapter_number, item.verse_number)) FILTER (
         WHERE item.content_type = 'verse_explanation' AND item.workflow_status = 'published'
       )::integer AS explanation_verses
FROM chapters AS chapter CROSS JOIN languages AS language
LEFT JOIN editorial_content_items AS item
  ON item.chapter_number = chapter.number AND item.language_code = language.code
GROUP BY chapter.number, chapter.verse_count, language.code;

CREATE OR REPLACE FUNCTION ensure_verse_translation_publishable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  current_rights_status rights_review_status;
  parent_status editorial_content_status;
BEGIN
  SELECT workflow_status INTO parent_status FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NEW.status = 'published' THEN
    IF parent_status <> 'published' OR NEW.verification_status <> 'verified'
      OR NEW.reviewed_at IS NULL OR NEW.source_id IS NULL THEN
      RAISE EXCEPTION 'publishing a translation requires an approved workflow, verified text, review time, and source';
    END IF;
    SELECT rights_status INTO current_rights_status FROM scripture_sources WHERE source_id = NEW.source_id;
    IF NOT FOUND OR current_rights_status <> 'approved' THEN
      RAISE EXCEPTION 'publishing a translation requires an approved source';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' AND NEW.status = 'published'
    AND (NEW.translation IS DISTINCT FROM OLD.translation OR NEW.source_id IS DISTINCT FROM OLD.source_id
      OR NEW.source_name IS DISTINCT FROM OLD.source_name OR NEW.source_url IS DISTINCT FROM OLD.source_url) THEN
    RAISE EXCEPTION 'published translation text and provenance are immutable; create a new version';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION audit_scripture_source_kind() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.source_kind IS DISTINCT FROM OLD.source_kind THEN
    RAISE EXCEPTION 'source kind is immutable; register a new source record';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER scripture_source_kind_immutable
BEFORE UPDATE OF source_kind ON scripture_sources
FOR EACH ROW EXECUTE FUNCTION audit_scripture_source_kind();

CREATE FUNCTION audit_editorial_source_registration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO scripture_editorial_audit(entity_type, entity_id, action, actor, note, details)
  VALUES ('editorial_source', NEW.source_id, 'registered', NEW.created_by,
    'Editorial source registered; rights review remains pending.',
    jsonb_build_object('kind', NEW.source_kind, 'license', NEW.license_name));
  RETURN NEW;
END;
$$;
CREATE TRIGGER scripture_editorial_source_registration_audit
AFTER INSERT ON scripture_sources
FOR EACH ROW EXECUTE FUNCTION audit_editorial_source_registration();

CREATE FUNCTION append_editorial_content_revision(
  requested_content_id UUID,
  requested_actor_id UUID,
  requested_snapshot JSONB,
  requested_reason TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  item_version INTEGER;
  next_revision INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM editorial_users
    WHERE user_id = requested_actor_id AND active
  ) THEN
    RAISE EXCEPTION 'an active editorial actor is required for content history';
  END IF;
  SELECT version INTO item_version
  FROM editorial_content_items
  WHERE content_id = requested_content_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'editorial content item does not exist';
  END IF;
  SELECT COALESCE(max(revision_number), 0) + 1 INTO next_revision
  FROM content_revisions WHERE content_id = requested_content_id;
  INSERT INTO content_revisions (
    content_id, version, revision_number, snapshot, changed_by_user_id, change_reason
  ) VALUES (
    requested_content_id, item_version, next_revision, requested_snapshot,
    requested_actor_id, requested_reason
  );
END;
$$;
REVOKE ALL ON FUNCTION append_editorial_content_revision(UUID, UUID, JSONB, TEXT) FROM PUBLIC;

-- Runtime edits use the API's role checks; the database still owns the final
-- publication and immutable-history gates. No credentials or content are seeded.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    EXECUTE 'GRANT SELECT ON TABLE editorial_users, editorial_user_roles, editorial_api_keys, editorial_content_items, translation_reviews, content_revisions TO gita_app';
    EXECUTE 'GRANT INSERT, UPDATE ON TABLE editorial_content_items TO gita_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE verse_translations, verse_word_meanings, commentaries, chapter_summaries TO gita_app';
    EXECUTE 'GRANT SELECT, INSERT ON TABLE translation_reviews TO gita_app';
    EXECUTE 'GRANT SELECT ON TABLE language_content_status, chapter_language_content_status, translation_sources, word_meanings, verse_explanations, chapter_translations TO gita_app';
    EXECUTE 'GRANT SELECT ON TABLE scripture_sources, scripture_verse_revisions, scripture_import_records, scripture_publications, scripture_import_runs, scripture_editions TO gita_app';
    EXECUTE 'GRANT EXECUTE ON FUNCTION append_editorial_content_revision(UUID, UUID, JSONB, TEXT) TO gita_app';
  END IF;
END;
$$;
