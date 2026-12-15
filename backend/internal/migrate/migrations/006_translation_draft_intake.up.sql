CREATE TYPE translation_draft_intake_status AS ENUM ('staged', 'rejected');

CREATE TABLE translation_draft_import_batches (
  batch_id BIGSERIAL PRIMARY KEY,
  bundle_sha256 CHAR(64) NOT NULL UNIQUE CHECK (bundle_sha256 ~ '^[a-f0-9]{64}$'),
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  translation_method TEXT NOT NULL CHECK (translation_method = 'original_ai_assisted_draft'),
  source_edition_title TEXT NOT NULL CHECK (length(trim(source_edition_title)) > 0),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%'),
  source_revision TEXT NOT NULL CHECK (length(trim(source_revision)) > 0),
  source_license TEXT NOT NULL CHECK (length(trim(source_license)) > 0),
  source_attribution TEXT NOT NULL CHECK (length(trim(source_attribution)) > 0),
  rights_review_status rights_review_status NOT NULL CHECK (rights_review_status = 'pending'),
  generated_at TIMESTAMPTZ NOT NULL,
  record_count INTEGER NOT NULL CHECK (record_count = 2100),
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE translation_draft_intake_records (
  intake_id BIGSERIAL PRIMARY KEY,
  batch_id BIGINT NOT NULL REFERENCES translation_draft_import_batches(batch_id) ON DELETE RESTRICT,
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  language_code TEXT NOT NULL REFERENCES languages(code),
  draft_text TEXT NOT NULL CHECK (length(trim(draft_text)) > 0),
  source_reference TEXT NOT NULL CHECK (length(trim(source_reference)) > 0),
  source_sanskrit TEXT NOT NULL CHECK (length(trim(source_sanskrit)) > 0),
  source_iast TEXT NOT NULL CHECK (length(trim(source_iast)) > 0),
  generation_model TEXT NOT NULL CHECK (length(trim(generation_model)) > 0),
  prompt_version TEXT NOT NULL CHECK (length(trim(prompt_version)) > 0),
  generated_at TIMESTAMPTZ NOT NULL,
  content_origin TEXT NOT NULL CHECK (content_origin = 'original_ai_assisted_draft'),
  workflow_status TEXT NOT NULL DEFAULT 'draft' CHECK (workflow_status = 'draft'),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status = 'pending'),
  is_ai_assisted BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_ai_assisted),
  reviewer TEXT CHECK (reviewer IS NULL),
  reviewed_at TIMESTAMPTZ CHECK (reviewed_at IS NULL),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (chapter_number, verse_number)
    REFERENCES verses(chapter_number, verse_number) ON DELETE RESTRICT,
  UNIQUE (batch_id, language_code, chapter_number, verse_number)
);

CREATE INDEX translation_draft_intake_queue_idx
  ON translation_draft_intake_records(language_code, chapter_number, verse_number)
  WHERE review_status = 'pending';

CREATE TABLE translation_draft_intake_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  batch_id BIGINT NOT NULL REFERENCES translation_draft_import_batches(batch_id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('staged', 'duplicate_import_skipped')),
  actor TEXT NOT NULL CHECK (length(trim(actor)) > 0),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE FUNCTION prevent_translation_draft_intake_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'translation draft intake audit records are append-only';
END;
$$;

CREATE TRIGGER translation_draft_intake_audit_immutable
BEFORE UPDATE OR DELETE ON translation_draft_intake_audit
FOR EACH ROW EXECUTE FUNCTION prevent_translation_draft_intake_audit_mutation();
