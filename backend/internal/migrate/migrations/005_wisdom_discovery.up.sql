-- The eight category names and 24 topic names are taxonomy labels only.
-- They are not scripture, translations, commentary, or approved mappings.
CREATE TABLE wisdom_categories (
  slug TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_en TEXT NOT NULL CHECK (length(trim(title_en)) > 0),
  sort_order SMALLINT NOT NULL UNIQUE CHECK (sort_order BETWEEN 1 AND 8),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO wisdom_categories (slug, title_en, sort_order) VALUES
  ('mind-and-attention', 'Mind and attention', 1),
  ('work-and-responsibility', 'Work and responsibility', 2),
  ('relationships-and-care', 'Relationships and care', 3),
  ('emotions-and-resilience', 'Emotions and resilience', 4),
  ('self-understanding', 'Self-understanding', 5),
  ('devotion-and-trust', 'Devotion and trust', 6),
  ('values-and-discernment', 'Values and discernment', 7),
  ('balance-and-practice', 'Balance and practice', 8);

ALTER TABLE wisdom_topics
  ADD COLUMN category_slug TEXT REFERENCES wisdom_categories(slug) ON DELETE RESTRICT,
  ADD COLUMN title_en TEXT;

UPDATE wisdom_topics AS topic
SET category_slug = taxonomy.category_slug,
    title_en = COALESCE(english.title, taxonomy.title_en),
    status = 'published'
FROM (VALUES
  ('controlling-the-mind', 'mind-and-attention', 'Steadying the mind'),
  ('discipline', 'mind-and-attention', 'Discipline and practice'),
  ('peace-and-meditation', 'mind-and-attention', 'Peace and meditation'),
  ('karma-and-duty', 'work-and-responsibility', 'Karma and duty'),
  ('purpose-of-life', 'work-and-responsibility', 'Purpose and meaningful work'),
  ('relationships', 'relationships-and-care', 'Relationships'),
  ('compassion', 'relationships-and-care', 'Compassion'),
  ('overcoming-anger', 'emotions-and-resilience', 'Meeting anger'),
  ('fear-and-uncertainty', 'emotions-and-resilience', 'Fear and uncertainty'),
  ('happiness-and-suffering', 'emotions-and-resilience', 'Happiness and suffering'),
  ('attachment-and-detachment', 'self-understanding', 'Attachment and letting go'),
  ('ego-and-pride', 'self-understanding', 'Ego and pride')
) AS taxonomy(slug, category_slug, title_en)
LEFT JOIN wisdom_topic_translations AS english
  ON english.topic_slug = taxonomy.slug AND english.language_code = 'en'
WHERE topic.slug = taxonomy.slug;

INSERT INTO wisdom_topics (slug, sort_order, status, category_slug, title_en) VALUES
  ('service', 13, 'published', 'work-and-responsibility', 'Service'),
  ('forgiveness-and-repair', 14, 'published', 'relationships-and-care', 'Forgiveness and repair'),
  ('self-knowledge', 15, 'published', 'self-understanding', 'Self-knowledge'),
  ('devotion', 16, 'published', 'devotion-and-trust', 'Devotion'),
  ('trust-and-surrender', 17, 'published', 'devotion-and-trust', 'Trust and surrender'),
  ('gratitude', 18, 'published', 'devotion-and-trust', 'Gratitude'),
  ('discernment', 19, 'published', 'values-and-discernment', 'Discernment'),
  ('integrity', 20, 'published', 'values-and-discernment', 'Integrity'),
  ('equanimity', 21, 'published', 'values-and-discernment', 'Equanimity'),
  ('balance', 22, 'published', 'balance-and-practice', 'Balance'),
  ('perseverance', 23, 'published', 'balance-and-practice', 'Perseverance'),
  ('living-with-change', 24, 'published', 'balance-and-practice', 'Living with change');

ALTER TABLE wisdom_topics
  ALTER COLUMN category_slug SET NOT NULL,
  ALTER COLUMN title_en SET NOT NULL,
  ADD CONSTRAINT wisdom_topics_title_en_nonempty CHECK (length(trim(title_en)) > 0);

-- Legacy labels and mappings did not pass the Phase 3 rights/reviewer workflow.
-- Keep them available to editors as historical drafts; never expose them as verified scripture mappings.
UPDATE wisdom_topic_translations SET status = 'draft', reviewed_at = NULL WHERE status = 'published';
UPDATE wisdom_references SET status = 'draft' WHERE status = 'published';

ALTER TABLE editorial_content_items
  ALTER COLUMN chapter_number DROP NOT NULL,
  ADD COLUMN wisdom_category_slug TEXT REFERENCES wisdom_categories(slug) ON DELETE RESTRICT,
  ADD COLUMN wisdom_topic_slug TEXT REFERENCES wisdom_topics(slug) ON DELETE RESTRICT;

DO $$
DECLARE
  check_name TEXT;
BEGIN
  FOR check_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'editorial_content_items'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%content_type%'
  LOOP
    EXECUTE format('ALTER TABLE editorial_content_items DROP CONSTRAINT %I', check_name);
  END LOOP;
END;
$$;

ALTER TABLE editorial_content_items
  ADD CONSTRAINT editorial_content_target_check CHECK (
    (
      content_type IN ('verse_translation', 'word_meanings', 'verse_explanation')
      AND chapter_number IS NOT NULL AND verse_number IS NOT NULL
      AND verse_number BETWEEN 1 AND 100
      AND wisdom_category_slug IS NULL AND wisdom_topic_slug IS NULL
    ) OR (
      content_type = 'chapter_translation'
      AND chapter_number IS NOT NULL AND verse_number IS NULL AND canonical_revision_id IS NULL
      AND wisdom_category_slug IS NULL AND wisdom_topic_slug IS NULL
    ) OR (
      content_type = 'wisdom_category'
      AND chapter_number IS NULL AND verse_number IS NULL AND canonical_revision_id IS NULL
      AND wisdom_category_slug IS NOT NULL AND wisdom_topic_slug IS NULL
    ) OR (
      content_type = 'wisdom_topic'
      AND chapter_number IS NULL AND verse_number IS NULL AND canonical_revision_id IS NULL
      AND wisdom_category_slug IS NULL AND wisdom_topic_slug IS NOT NULL
    )
  );

DROP INDEX IF EXISTS editorial_content_chapter_version_uq;
DROP INDEX IF EXISTS editorial_content_one_published_chapter_uq;
CREATE UNIQUE INDEX editorial_content_chapter_version_uq
  ON editorial_content_items(content_type, chapter_number, language_code, version)
  WHERE content_type = 'chapter_translation' AND verse_number IS NULL;
CREATE UNIQUE INDEX editorial_content_one_published_chapter_uq
  ON editorial_content_items(content_type, chapter_number, language_code)
  WHERE content_type = 'chapter_translation' AND verse_number IS NULL AND workflow_status = 'published';
CREATE UNIQUE INDEX editorial_content_wisdom_category_version_uq
  ON editorial_content_items(wisdom_category_slug, language_code, version)
  WHERE content_type = 'wisdom_category';
CREATE UNIQUE INDEX editorial_content_one_published_wisdom_category_uq
  ON editorial_content_items(wisdom_category_slug, language_code)
  WHERE content_type = 'wisdom_category' AND workflow_status = 'published';
CREATE UNIQUE INDEX editorial_content_wisdom_topic_version_uq
  ON editorial_content_items(wisdom_topic_slug, language_code, version)
  WHERE content_type = 'wisdom_topic';
CREATE UNIQUE INDEX editorial_content_one_published_wisdom_topic_uq
  ON editorial_content_items(wisdom_topic_slug, language_code)
  WHERE content_type = 'wisdom_topic' AND workflow_status = 'published';
CREATE INDEX editorial_content_wisdom_target_idx
  ON editorial_content_items(content_type, language_code, workflow_status, wisdom_category_slug, wisdom_topic_slug);

CREATE TABLE wisdom_category_content (
  content_id UUID PRIMARY KEY REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  category_slug TEXT NOT NULL REFERENCES wisdom_categories(slug) ON DELETE RESTRICT,
  language_code TEXT NOT NULL REFERENCES languages(code),
  version INTEGER NOT NULL CHECK (version > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  source_id BIGINT NOT NULL REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  status publication_status NOT NULL DEFAULT 'draft',
  verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  reviewed_at TIMESTAMPTZ,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_method TEXT,
  verification_evidence TEXT,
  UNIQUE (category_slug, language_code, version),
  CHECK (
    verification_status = 'pending' OR
    (verified_by IS NOT NULL AND length(trim(verified_by)) > 0 AND verified_at IS NOT NULL
      AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0)
  ),
  CHECK (status <> 'published' OR (verification_status = 'verified' AND reviewed_at IS NOT NULL))
);

CREATE TABLE wisdom_topic_content (
  content_id UUID PRIMARY KEY REFERENCES editorial_content_items(content_id) ON DELETE RESTRICT,
  topic_slug TEXT NOT NULL REFERENCES wisdom_topics(slug) ON DELETE RESTRICT,
  language_code TEXT NOT NULL REFERENCES languages(code),
  version INTEGER NOT NULL CHECK (version > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  safety_note TEXT NOT NULL CHECK (length(trim(safety_note)) > 0),
  interpretation_type interpretation_type NOT NULL,
  source_id BIGINT NOT NULL REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  status publication_status NOT NULL DEFAULT 'draft',
  verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  reviewed_at TIMESTAMPTZ,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_method TEXT,
  verification_evidence TEXT,
  UNIQUE (topic_slug, language_code, version),
  CHECK (
    verification_status = 'pending' OR
    (verified_by IS NOT NULL AND length(trim(verified_by)) > 0 AND verified_at IS NOT NULL
      AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0)
  ),
  CHECK (status <> 'published' OR (verification_status = 'verified' AND reviewed_at IS NOT NULL))
);

CREATE TABLE wisdom_topic_content_references (
  content_id UUID NOT NULL REFERENCES wisdom_topic_content(content_id) ON DELETE CASCADE,
  sequence SMALLINT NOT NULL CHECK (sequence > 0),
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number) ON DELETE RESTRICT,
  verse_number SMALLINT NOT NULL CHECK (verse_number BETWEEN 1 AND 100),
  canonical_revision_id BIGINT REFERENCES scripture_verse_revisions(revision_id) ON DELETE RESTRICT,
  source_reference TEXT CHECK (source_reference IS NULL OR length(trim(source_reference)) > 0),
  mapping_rationale TEXT NOT NULL CHECK (length(trim(mapping_rationale)) > 0),
  PRIMARY KEY (content_id, sequence),
  UNIQUE (content_id, chapter_number, verse_number)
);
CREATE INDEX wisdom_topic_content_references_revision_idx
  ON wisdom_topic_content_references(canonical_revision_id, chapter_number, verse_number);

CREATE FUNCTION validate_wisdom_editorial_content_link() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  item editorial_content_items%ROWTYPE;
BEGIN
  SELECT * INTO item FROM editorial_content_items WHERE content_id = NEW.content_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'wisdom content requires an editorial workflow record';
  END IF;
  IF TG_TABLE_NAME = 'wisdom_category_content' THEN
    IF item.content_type <> 'wisdom_category'
      OR item.chapter_number IS NOT NULL OR item.verse_number IS NOT NULL
      OR item.wisdom_category_slug IS DISTINCT FROM NEW.category_slug
      OR item.wisdom_topic_slug IS NOT NULL
      OR item.language_code <> NEW.language_code OR item.version <> NEW.version
      OR item.source_id IS DISTINCT FROM NEW.source_id THEN
      RAISE EXCEPTION 'wisdom category translation does not match its editorial workflow record';
    END IF;
  ELSE
    IF item.content_type <> 'wisdom_topic'
      OR item.chapter_number IS NOT NULL OR item.verse_number IS NOT NULL
      OR item.wisdom_topic_slug IS DISTINCT FROM NEW.topic_slug
      OR item.wisdom_category_slug IS NOT NULL
      OR item.language_code <> NEW.language_code OR item.version <> NEW.version
      OR item.source_id IS DISTINCT FROM NEW.source_id THEN
      RAISE EXCEPTION 'wisdom topic translation does not match its editorial workflow record';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER wisdom_category_content_editorial_link
BEFORE INSERT OR UPDATE ON wisdom_category_content
FOR EACH ROW EXECUTE FUNCTION validate_wisdom_editorial_content_link();
CREATE TRIGGER wisdom_topic_content_editorial_link
BEFORE INSERT OR UPDATE ON wisdom_topic_content
FOR EACH ROW EXECUTE FUNCTION validate_wisdom_editorial_content_link();

CREATE FUNCTION validate_wisdom_topic_reference() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  content_item UUID;
  allowed_verses SMALLINT;
  revision_chapter SMALLINT;
  revision_verse SMALLINT;
BEGIN
  content_item := CASE WHEN TG_OP = 'DELETE' THEN OLD.content_id ELSE NEW.content_id END;
  IF NOT EXISTS (
    SELECT 1 FROM wisdom_topic_content AS topic_content
    JOIN editorial_content_items AS item ON item.content_id = topic_content.content_id
    WHERE topic_content.content_id = content_item AND item.content_type = 'wisdom_topic'
  ) THEN
    RAISE EXCEPTION 'scripture mapping requires a wisdom topic draft';
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT verse_count INTO allowed_verses FROM chapters WHERE number = NEW.chapter_number;
    IF allowed_verses IS NULL OR NEW.verse_number > allowed_verses THEN
      RAISE EXCEPTION 'wisdom mapping reference is outside the canonical chapter range';
    END IF;
    IF NEW.canonical_revision_id IS NOT NULL THEN
      SELECT chapter_number, verse_number INTO revision_chapter, revision_verse
      FROM scripture_verse_revisions WHERE revision_id = NEW.canonical_revision_id;
      IF NOT FOUND OR revision_chapter <> NEW.chapter_number OR revision_verse <> NEW.verse_number THEN
        RAISE EXCEPTION 'wisdom mapping revision must match its exact chapter and verse';
      END IF;
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION guard_wisdom_topic_reference_draft() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  parent_status editorial_content_status;
  parent_id UUID;
BEGIN
  parent_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.content_id ELSE NEW.content_id END;
  SELECT item.workflow_status INTO parent_status
  FROM wisdom_topic_content AS typed
  JOIN editorial_content_items AS item ON item.content_id = typed.content_id
  WHERE typed.content_id = parent_id;
  IF parent_status NOT IN ('draft', 'revision_requested') THEN
    RAISE EXCEPTION 'scripture mappings are immutable after submission; create a reviewed new version';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER wisdom_topic_reference_validate
BEFORE INSERT OR UPDATE ON wisdom_topic_content_references
FOR EACH ROW EXECUTE FUNCTION validate_wisdom_topic_reference();
CREATE TRIGGER wisdom_topic_reference_draft_guard
BEFORE INSERT OR UPDATE OR DELETE ON wisdom_topic_content_references
FOR EACH ROW EXECUTE FUNCTION guard_wisdom_topic_reference_draft();

-- Preserve the mature Phase 3 guard for scripture/chapter content and route new
-- wisdom item types through a parallel guard that adds exact-mapping gates.
DROP TRIGGER editorial_content_transition_guard ON editorial_content_items;
CREATE TRIGGER editorial_content_transition_guard
BEFORE INSERT OR UPDATE ON editorial_content_items
FOR EACH ROW WHEN (NEW.content_type NOT IN ('wisdom_category', 'wisdom_topic'))
EXECUTE FUNCTION guard_editorial_content_transition();

CREATE FUNCTION guard_wisdom_content_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  actor_role_ok BOOLEAN;
  language_reviewer UUID;
  scriptural_reviewer UUID;
  source_kind_matches BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.content_type NOT IN ('wisdom_category', 'wisdom_topic')
      OR NEW.workflow_status NOT IN ('draft', 'unpublished') THEN
      RAISE EXCEPTION 'wisdom editorial content must begin as a draft';
    END IF;
    IF NEW.workflow_status = 'draft' AND NEW.created_by_user_id IS NULL THEN
      RAISE EXCEPTION 'new wisdom drafts require an authenticated author';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.content_id IS DISTINCT FROM OLD.content_id
    OR NEW.content_type IS DISTINCT FROM OLD.content_type
    OR NEW.chapter_number IS DISTINCT FROM OLD.chapter_number
    OR NEW.verse_number IS DISTINCT FROM OLD.verse_number
    OR NEW.language_code IS DISTINCT FROM OLD.language_code
    OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.wisdom_category_slug IS DISTINCT FROM OLD.wisdom_category_slug
    OR NEW.wisdom_topic_slug IS DISTINCT FROM OLD.wisdom_topic_slug
    OR NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'wisdom editorial target, language, author, and version are immutable';
  END IF;

  IF NEW.workflow_status = OLD.workflow_status THEN
    IF OLD.workflow_status NOT IN ('draft', 'revision_requested')
      AND (NEW.source_id IS DISTINCT FROM OLD.source_id
        OR NEW.license_reference IS DISTINCT FROM OLD.license_reference
        OR NEW.author_name IS DISTINCT FROM OLD.author_name
        OR NEW.editorial_attribution IS DISTINCT FROM OLD.editorial_attribution
        OR NEW.is_ai_assisted IS DISTINCT FROM OLD.is_ai_assisted) THEN
      RAISE EXCEPTION 'submitted wisdom provenance is immutable; create a new version';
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
    RAISE EXCEPTION 'invalid wisdom editorial transition from % to %', OLD.workflow_status, NEW.workflow_status;
  END IF;
  IF NEW.updated_by_user_id IS NULL THEN
    RAISE EXCEPTION 'wisdom workflow transitions require an authenticated actor';
  END IF;

  IF NEW.workflow_status = 'submitted_for_review' THEN
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('writer', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok OR NEW.updated_by_user_id <> NEW.created_by_user_id THEN
      RAISE EXCEPTION 'only the wisdom draft author may submit for review';
    END IF;
    IF NEW.review_round <> OLD.review_round + 1 THEN
      RAISE EXCEPTION 'submitting wisdom content must open the next review round';
    END IF;
    IF NEW.source_id IS NULL OR NULLIF(trim(NEW.license_reference), '') IS NULL THEN
      RAISE EXCEPTION 'wisdom submission requires an approved editorial source and exact license reference';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) INTO source_kind_matches;
    IF NOT source_kind_matches THEN
      RAISE EXCEPTION 'wisdom submission requires approved source rights, a matching source kind, and license';
    END IF;
    IF NEW.content_type = 'wisdom_category' AND NOT EXISTS (
      SELECT 1 FROM wisdom_category_content WHERE content_id = NEW.content_id
    ) THEN
      RAISE EXCEPTION 'category submission requires a complete localized category record';
    END IF;
    IF NEW.content_type = 'wisdom_topic' THEN
      IF NOT EXISTS (SELECT 1 FROM wisdom_topic_content WHERE content_id = NEW.content_id) THEN
        RAISE EXCEPTION 'topic submission requires a complete localized topic record';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM wisdom_topic_content_references WHERE content_id = NEW.content_id) THEN
        RAISE EXCEPTION 'topic submission requires at least one explicit verse mapping';
      END IF;
      IF EXISTS (
        SELECT 1
        FROM wisdom_topic_content_references AS mapping
        LEFT JOIN scripture_verse_revisions AS revision
          ON revision.revision_id = mapping.canonical_revision_id
         AND revision.chapter_number = mapping.chapter_number
         AND revision.verse_number = mapping.verse_number
         AND revision.verification_status = 'verified'
        LEFT JOIN scripture_editions AS edition
          ON edition.edition_id = revision.edition_id AND edition.verification_status = 'verified'
        LEFT JOIN scripture_sources AS canonical_source
          ON canonical_source.source_id = edition.source_id AND canonical_source.rights_status = 'approved'
        WHERE mapping.content_id = NEW.content_id
          AND (revision.revision_id IS NULL OR edition.edition_id IS NULL OR canonical_source.source_id IS NULL)
      ) THEN
        RAISE EXCEPTION 'every topic mapping must point to the exact verified verse in a rights-approved edition before review';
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
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'wisdom review transitions require a reviewer'; END IF;
  END IF;

  IF NEW.workflow_status = 'approved' THEN
    SELECT (max(reviewer_user_id::text) FILTER (WHERE review_type = 'language'))::uuid,
           (max(reviewer_user_id::text) FILTER (WHERE review_type = 'scriptural'))::uuid
      INTO language_reviewer, scriptural_reviewer
    FROM translation_reviews
    WHERE content_id = NEW.content_id AND review_round = NEW.review_round
      AND decision = 'approved' AND reviewer_is_human;
    IF language_reviewer IS NULL OR scriptural_reviewer IS NULL OR language_reviewer = scriptural_reviewer
      OR NEW.created_by_user_id IN (language_reviewer, scriptural_reviewer) THEN
      RAISE EXCEPTION 'wisdom approval requires distinct human language and scriptural reviewers who did not author the content';
    END IF;
    IF NEW.source_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) THEN
      RAISE EXCEPTION 'wisdom approval requires current source-rights approval and an exact license';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id
        AND role IN ('language_reviewer', 'scriptural_reviewer', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'wisdom approval requires a qualified reviewer'; END IF;
    IF NEW.approved_at IS NULL THEN NEW.approved_at := now(); END IF;
  END IF;

  IF NEW.workflow_status = 'published' THEN
    IF OLD.workflow_status <> 'approved' OR NEW.published_by_user_id IS DISTINCT FROM NEW.updated_by_user_id
      OR NEW.published_at IS NULL THEN
      RAISE EXCEPTION 'wisdom publication requires an approved record and a named publisher';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('publisher', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'publisher permission is required for wisdom content'; END IF;
    SELECT (max(reviewer_user_id::text) FILTER (WHERE review_type = 'language'))::uuid,
           (max(reviewer_user_id::text) FILTER (WHERE review_type = 'scriptural'))::uuid
      INTO language_reviewer, scriptural_reviewer
    FROM translation_reviews
    WHERE content_id = NEW.content_id AND review_round = NEW.review_round
      AND decision = 'approved' AND reviewer_is_human;
    IF NEW.updated_by_user_id IN (NEW.created_by_user_id, language_reviewer, scriptural_reviewer) THEN
      RAISE EXCEPTION 'publisher must be separate from the wisdom author and both reviewers';
    END IF;
    IF NEW.source_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM scripture_sources AS source
      WHERE source.source_id = NEW.source_id AND source.rights_status = 'approved'
        AND (source.license_name = NEW.license_reference OR source.license_url = NEW.license_reference)
        AND editorial_source_kind_matches(NEW.content_type, source.source_kind)
    ) THEN
      RAISE EXCEPTION 'wisdom publication requires current source-rights approval and exact license';
    END IF;
    IF NEW.content_type = 'wisdom_category' AND NOT EXISTS (
      SELECT 1 FROM wisdom_category_content WHERE content_id = NEW.content_id
    ) THEN
      RAISE EXCEPTION 'published category has no localized content';
    END IF;
    IF NEW.content_type = 'wisdom_topic' THEN
      IF NOT EXISTS (SELECT 1 FROM wisdom_topic_content_references WHERE content_id = NEW.content_id) THEN
        RAISE EXCEPTION 'published topic must have at least one reviewed mapping';
      END IF;
      IF EXISTS (
        SELECT 1
        FROM wisdom_topic_content_references AS mapping
        WHERE mapping.content_id = NEW.content_id
          AND NOT EXISTS (
            SELECT 1
            FROM scripture_verse_revisions AS revision
            JOIN scripture_import_records AS record
              ON record.revision_id = revision.revision_id
             AND record.chapter_number = revision.chapter_number
             AND record.verse_number = revision.verse_number
            JOIN scripture_publications AS publication
              ON publication.import_id = record.import_id AND publication.edition_id = record.edition_id
             AND publication.status = 'published'
            JOIN scripture_import_runs AS import_run
              ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
             AND import_run.status = 'validated'
            JOIN scripture_editions AS edition
              ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
            JOIN scripture_sources AS canonical_source
              ON canonical_source.source_id = edition.source_id AND canonical_source.rights_status = 'approved'
            WHERE revision.revision_id = mapping.canonical_revision_id
              AND revision.chapter_number = mapping.chapter_number
              AND revision.verse_number = mapping.verse_number
              AND revision.verification_status = 'verified'
          )
      ) THEN
        RAISE EXCEPTION 'every topic mapping must resolve to a verified verse in the currently published rights-approved edition';
      END IF;
    END IF;
  END IF;

  IF NEW.workflow_status IN ('archived', 'unpublished') THEN
    SELECT EXISTS (
      SELECT 1 FROM editorial_user_roles
      WHERE user_id = NEW.updated_by_user_id AND role IN ('publisher', 'administrator')
    ) INTO actor_role_ok;
    IF NOT actor_role_ok THEN RAISE EXCEPTION 'publisher permission is required to archive or unpublish wisdom content'; END IF;
    IF NEW.workflow_status = 'archived' AND NEW.archived_at IS NULL THEN NEW.archived_at := now(); END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER wisdom_editorial_content_transition_guard
BEFORE INSERT OR UPDATE ON editorial_content_items
FOR EACH ROW WHEN (NEW.content_type IN ('wisdom_category', 'wisdom_topic'))
EXECUTE FUNCTION guard_wisdom_content_transition();

CREATE TRIGGER wisdom_category_content_revision
BEFORE UPDATE OR DELETE ON wisdom_category_content
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();
CREATE TRIGGER wisdom_topic_content_revision
BEFORE UPDATE OR DELETE ON wisdom_topic_content
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();
CREATE TRIGGER wisdom_topic_reference_revision
BEFORE UPDATE OR DELETE ON wisdom_topic_content_references
FOR EACH ROW EXECUTE FUNCTION capture_editorial_content_revision();

CREATE TRIGGER wisdom_category_content_immutable
BEFORE INSERT OR UPDATE OR DELETE ON wisdom_category_content
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();
CREATE TRIGGER wisdom_topic_content_immutable
BEFORE INSERT OR UPDATE OR DELETE ON wisdom_topic_content
FOR EACH ROW EXECUTE FUNCTION prevent_published_editorial_content_mutation();
CREATE TRIGGER wisdom_category_content_parent_status
BEFORE INSERT OR UPDATE ON wisdom_category_content
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();
CREATE TRIGGER wisdom_topic_content_parent_status
BEFORE INSERT OR UPDATE ON wisdom_topic_content
FOR EACH ROW EXECUTE FUNCTION require_editorial_parent_published();

CREATE OR REPLACE FUNCTION editorial_source_kind_matches(
  requested_type editorial_content_type,
  requested_kind source_kind
) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE requested_type
    WHEN 'verse_translation' THEN requested_kind IN ('translation', 'editorial', 'other')
    WHEN 'chapter_translation' THEN requested_kind IN ('translation', 'editorial', 'other')
    WHEN 'word_meanings' THEN requested_kind IN ('commentary', 'editorial', 'other')
    WHEN 'verse_explanation' THEN requested_kind IN ('commentary', 'editorial', 'other')
    WHEN 'wisdom_category' THEN requested_kind IN ('editorial', 'other')
    WHEN 'wisdom_topic' THEN requested_kind IN ('commentary', 'editorial', 'other')
  END;
$$;

-- Keep taxonomy metadata public, but keep every editorial translation and
-- scripture mapping behind its own exact-locale publication and provenance joins.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    EXECUTE 'GRANT SELECT ON TABLE wisdom_categories, wisdom_topics, wisdom_topic_translations, wisdom_references TO gita_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wisdom_category_content, wisdom_topic_content, wisdom_topic_content_references TO gita_app';
  END IF;
END;
$$;
