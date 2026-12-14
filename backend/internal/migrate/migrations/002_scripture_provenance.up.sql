CREATE TYPE rights_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE scripture_verification_status AS ENUM ('pending', 'verified', 'rejected');
CREATE TYPE scripture_import_status AS ENUM ('staged', 'validated', 'rejected');
CREATE TYPE scripture_publication_status AS ENUM ('draft', 'published', 'withdrawn');

CREATE TABLE scripture_sources (
  source_id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%'),
  publisher TEXT NOT NULL CHECK (length(trim(publisher)) > 0),
  authors TEXT[] NOT NULL DEFAULT '{}',
  citation TEXT NOT NULL CHECK (length(trim(citation)) > 0),
  license_name TEXT NOT NULL CHECK (length(trim(license_name)) > 0),
  license_url TEXT CHECK (license_url IS NULL OR license_url LIKE 'https://%'),
  attribution_text TEXT NOT NULL CHECK (length(trim(attribution_text)) > 0),
  rights_evidence TEXT NOT NULL CHECK (length(trim(rights_evidence)) > 0),
  rights_status rights_review_status NOT NULL DEFAULT 'pending',
  rights_reviewed_by TEXT,
  rights_reviewed_at TIMESTAMPTZ,
  rights_review_note TEXT,
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    rights_status = 'pending' OR
    (rights_reviewed_by IS NOT NULL AND length(trim(rights_reviewed_by)) > 0
      AND rights_reviewed_at IS NOT NULL AND rights_review_note IS NOT NULL
      AND length(trim(rights_review_note)) > 0)
  )
);

CREATE TABLE scripture_editions (
  edition_id BIGSERIAL PRIMARY KEY,
  source_id BIGINT NOT NULL REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  edition_statement TEXT NOT NULL CHECK (length(trim(edition_statement)) > 0),
  publisher TEXT NOT NULL CHECK (length(trim(publisher)) > 0),
  publication_year SMALLINT CHECK (publication_year IS NULL OR publication_year BETWEEN 1 AND 3000),
  reference TEXT NOT NULL CHECK (length(trim(reference)) > 0),
  reference_url TEXT CHECK (reference_url IS NULL OR reference_url LIKE 'https://%'),
  source_revision TEXT NOT NULL CHECK (length(trim(source_revision)) > 0),
  textual_basis TEXT NOT NULL CHECK (length(trim(textual_basis)) > 0),
  numbering_convention TEXT NOT NULL CHECK (length(trim(numbering_convention)) > 0),
  transliteration_scheme TEXT NOT NULL CHECK (transliteration_scheme = 'IAST'),
  verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_method TEXT,
  verification_evidence TEXT,
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    verification_status = 'pending' OR
    (verified_by IS NOT NULL AND length(trim(verified_by)) > 0 AND verified_at IS NOT NULL
      AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0)
  )
);

CREATE TABLE scripture_import_runs (
  import_id BIGSERIAL PRIMARY KEY,
  edition_id BIGINT NOT NULL REFERENCES scripture_editions(edition_id) ON DELETE RESTRICT,
  bundle_sha256 CHAR(64) NOT NULL CHECK (bundle_sha256 ~ '^[a-f0-9]{64}$'),
  importer_version TEXT NOT NULL CHECK (length(trim(importer_version)) > 0),
  status scripture_import_status NOT NULL DEFAULT 'staged',
  source_revision TEXT NOT NULL CHECK (length(trim(source_revision)) > 0),
  record_count INTEGER NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  validation_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_claim JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status_changed_by TEXT,
  status_changed_at TIMESTAMPTZ,
  status_change_note TEXT,
  UNIQUE (edition_id, bundle_sha256),
  UNIQUE (import_id, edition_id),
  CHECK (status = 'staged' OR finished_at IS NOT NULL)
);

CREATE TABLE scripture_verse_revisions (
  revision_id BIGSERIAL PRIMARY KEY,
  edition_id BIGINT NOT NULL REFERENCES scripture_editions(edition_id) ON DELETE RESTRICT,
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number) ON DELETE RESTRICT,
  verse_number SMALLINT NOT NULL CHECK (verse_number BETWEEN 1 AND 100),
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  devanagari_text TEXT NOT NULL CHECK (length(trim(devanagari_text)) > 0),
  roman_text TEXT NOT NULL CHECK (length(trim(roman_text)) > 0),
  content_sha256 CHAR(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_method TEXT,
  verification_evidence TEXT,
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, chapter_number, verse_number, revision_number),
  UNIQUE (edition_id, chapter_number, verse_number, content_sha256),
  UNIQUE (revision_id, edition_id, chapter_number, verse_number),
  CHECK (
    verification_status = 'pending' OR
    (verified_by IS NOT NULL AND length(trim(verified_by)) > 0 AND verified_at IS NOT NULL
      AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0)
  )
);

CREATE FUNCTION validate_scripture_verse_revision_reference() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  allowed_verses SMALLINT;
BEGIN
  SELECT verse_count INTO allowed_verses FROM chapters WHERE number = NEW.chapter_number;
  IF allowed_verses IS NULL OR NEW.verse_number > allowed_verses THEN
    RAISE EXCEPTION 'scripture verse number % is invalid for chapter %', NEW.verse_number, NEW.chapter_number;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_verse_revision_number_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON scripture_verse_revisions
FOR EACH ROW EXECUTE FUNCTION validate_scripture_verse_revision_reference();

CREATE TABLE scripture_import_records (
  import_id BIGINT NOT NULL,
  edition_id BIGINT NOT NULL,
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  revision_id BIGINT NOT NULL,
  source_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (import_id, chapter_number, verse_number),
  FOREIGN KEY (import_id, edition_id) REFERENCES scripture_import_runs(import_id, edition_id) ON DELETE RESTRICT,
  FOREIGN KEY (revision_id, edition_id, chapter_number, verse_number)
    REFERENCES scripture_verse_revisions(revision_id, edition_id, chapter_number, verse_number) ON DELETE RESTRICT
);

CREATE TABLE scripture_revision_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  revision_id BIGINT NOT NULL REFERENCES scripture_verse_revisions(revision_id) ON DELETE RESTRICT,
  previous_status scripture_verification_status NOT NULL,
  new_status scripture_verification_status NOT NULL,
  reviewer TEXT NOT NULL,
  method TEXT NOT NULL,
  evidence TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scripture_editorial_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id BIGINT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL,
  evidence TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scripture_source_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  source_id BIGINT NOT NULL REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  previous_status rights_review_status,
  new_status rights_review_status NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL,
  evidence TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scripture_edition_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  edition_id BIGINT NOT NULL REFERENCES scripture_editions(edition_id) ON DELETE RESTRICT,
  previous_status scripture_verification_status,
  new_status scripture_verification_status NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL,
  method TEXT,
  evidence TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scripture_import_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  import_id BIGINT NOT NULL REFERENCES scripture_import_runs(import_id) ON DELETE RESTRICT,
  previous_status scripture_import_status,
  new_status scripture_import_status NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE FUNCTION prevent_scripture_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'scripture review and publication audit records are append-only';
END;
$$;

CREATE TRIGGER scripture_revision_audit_immutable
BEFORE UPDATE OR DELETE ON scripture_revision_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TRIGGER scripture_editorial_audit_immutable
BEFORE UPDATE OR DELETE ON scripture_editorial_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TRIGGER scripture_source_audit_immutable
BEFORE UPDATE OR DELETE ON scripture_source_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TRIGGER scripture_edition_audit_immutable
BEFORE UPDATE OR DELETE ON scripture_edition_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TRIGGER scripture_import_audit_immutable
BEFORE UPDATE OR DELETE ON scripture_import_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TRIGGER content_review_audit_immutable
BEFORE UPDATE OR DELETE ON content_review_audit
FOR EACH ROW EXECUTE FUNCTION prevent_scripture_audit_mutation();

CREATE TABLE scripture_publications (
  publication_id BIGSERIAL PRIMARY KEY,
  edition_id BIGINT NOT NULL,
  import_id BIGINT NOT NULL,
  status scripture_publication_status NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by TEXT,
  published_at TIMESTAMPTZ,
  withdrawn_by TEXT,
  withdrawn_at TIMESTAMPTZ,
  decision_note TEXT,
  UNIQUE (edition_id, import_id),
  FOREIGN KEY (import_id, edition_id) REFERENCES scripture_import_runs(import_id, edition_id) ON DELETE RESTRICT,
  CHECK (
    (status = 'draft' AND published_by IS NULL AND published_at IS NULL AND withdrawn_by IS NULL AND withdrawn_at IS NULL) OR
    (status = 'published' AND published_by IS NOT NULL AND published_at IS NOT NULL AND withdrawn_by IS NULL AND withdrawn_at IS NULL) OR
    (status = 'withdrawn' AND published_by IS NOT NULL AND published_at IS NOT NULL AND withdrawn_by IS NOT NULL AND withdrawn_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX scripture_only_one_current_publication
  ON scripture_publications ((status)) WHERE status = 'published';
CREATE INDEX scripture_sources_rights_idx ON scripture_sources(rights_status, slug);
CREATE INDEX scripture_editions_verification_idx ON scripture_editions(verification_status, slug);
CREATE INDEX scripture_import_runs_status_idx ON scripture_import_runs(status, started_at DESC);
CREATE INDEX scripture_verse_revisions_reference_idx ON scripture_verse_revisions(edition_id, chapter_number, verse_number, revision_number DESC);
CREATE INDEX scripture_import_records_verse_idx ON scripture_import_records(import_id, chapter_number, verse_number);

CREATE FUNCTION audit_scripture_source_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.rights_status <> 'pending' OR NEW.rights_reviewed_by IS NOT NULL
      OR NEW.rights_reviewed_at IS NOT NULL OR NEW.rights_review_note IS NOT NULL THEN
      RAISE EXCEPTION 'scripture sources must be registered with pending rights; record a separate reviewed decision';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'scripture source history is append-only; register a new source record instead';
  END IF;
  IF NEW.source_id IS DISTINCT FROM OLD.source_id
    OR NEW.slug IS DISTINCT FROM OLD.slug
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.source_url IS DISTINCT FROM OLD.source_url
    OR NEW.publisher IS DISTINCT FROM OLD.publisher
    OR NEW.authors IS DISTINCT FROM OLD.authors
    OR NEW.citation IS DISTINCT FROM OLD.citation
    OR NEW.license_name IS DISTINCT FROM OLD.license_name
    OR NEW.license_url IS DISTINCT FROM OLD.license_url
    OR NEW.attribution_text IS DISTINCT FROM OLD.attribution_text
    OR NEW.rights_evidence IS DISTINCT FROM OLD.rights_evidence
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'scripture source provenance is immutable; register a new source slug for changed evidence';
  END IF;

  IF NEW.rights_status IS DISTINCT FROM OLD.rights_status THEN
    IF NEW.rights_status = 'pending' OR NEW.rights_reviewed_by IS NULL
      OR length(trim(NEW.rights_reviewed_by)) = 0 OR NEW.rights_reviewed_at IS NULL
      OR NEW.rights_review_note IS NULL OR length(trim(NEW.rights_review_note)) = 0 THEN
      RAISE EXCEPTION 'rights decisions require a reviewer, timestamp, and review note';
    END IF;
    INSERT INTO scripture_source_audit (source_id, previous_status, new_status, actor, note, evidence)
    VALUES (OLD.source_id, OLD.rights_status, NEW.rights_status, NEW.rights_reviewed_by,
      NEW.rights_review_note, NEW.rights_evidence);
  ELSIF NEW.rights_reviewed_by IS DISTINCT FROM OLD.rights_reviewed_by
    OR NEW.rights_reviewed_at IS DISTINCT FROM OLD.rights_reviewed_at
    OR NEW.rights_review_note IS DISTINCT FROM OLD.rights_review_note THEN
    RAISE EXCEPTION 'rights review metadata may only change with an audited status decision';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_sources_immutable_and_audited
BEFORE INSERT OR UPDATE OR DELETE ON scripture_sources
FOR EACH ROW EXECUTE FUNCTION audit_scripture_source_review();

CREATE FUNCTION record_scripture_source_registration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO scripture_source_audit (source_id, previous_status, new_status, actor, note, evidence)
  VALUES (NEW.source_id, NULL, NEW.rights_status, NEW.created_by,
    'Source registered; rights review is still pending.', NEW.rights_evidence);
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_source_registration_audit
AFTER INSERT ON scripture_sources
FOR EACH ROW EXECUTE FUNCTION record_scripture_source_registration();

CREATE FUNCTION audit_scripture_edition_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.verification_status <> 'pending' OR NEW.verified_by IS NOT NULL
      OR NEW.verified_at IS NOT NULL OR NEW.verification_method IS NOT NULL
      OR NEW.verification_evidence IS NOT NULL THEN
      RAISE EXCEPTION 'scripture editions must be registered as pending; record a separate verification decision';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'scripture edition history is append-only; register a new edition record instead';
  END IF;
  IF NEW.edition_id IS DISTINCT FROM OLD.edition_id
    OR NEW.source_id IS DISTINCT FROM OLD.source_id
    OR NEW.slug IS DISTINCT FROM OLD.slug
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.edition_statement IS DISTINCT FROM OLD.edition_statement
    OR NEW.publisher IS DISTINCT FROM OLD.publisher
    OR NEW.publication_year IS DISTINCT FROM OLD.publication_year
    OR NEW.reference IS DISTINCT FROM OLD.reference
    OR NEW.reference_url IS DISTINCT FROM OLD.reference_url
    OR NEW.source_revision IS DISTINCT FROM OLD.source_revision
    OR NEW.textual_basis IS DISTINCT FROM OLD.textual_basis
    OR NEW.numbering_convention IS DISTINCT FROM OLD.numbering_convention
    OR NEW.transliteration_scheme IS DISTINCT FROM OLD.transliteration_scheme
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'scripture edition metadata is immutable; register a new edition slug for changed bibliographic evidence';
  END IF;

  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
    IF NEW.verification_status = 'pending' OR NEW.verified_by IS NULL
      OR length(trim(NEW.verified_by)) = 0 OR NEW.verified_at IS NULL
      OR NEW.verification_method IS NULL OR length(trim(NEW.verification_method)) = 0
      OR NEW.verification_evidence IS NULL OR length(trim(NEW.verification_evidence)) = 0 THEN
      RAISE EXCEPTION 'edition decisions require a reviewer, timestamp, method, and evidence';
    END IF;
    INSERT INTO scripture_edition_audit (edition_id, previous_status, new_status, actor, note, method, evidence)
    VALUES (OLD.edition_id, OLD.verification_status, NEW.verification_status, NEW.verified_by,
      'Edition verification status changed.', NEW.verification_method, NEW.verification_evidence);
  ELSIF NEW.verified_by IS DISTINCT FROM OLD.verified_by
    OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
    OR NEW.verification_method IS DISTINCT FROM OLD.verification_method
    OR NEW.verification_evidence IS DISTINCT FROM OLD.verification_evidence THEN
    RAISE EXCEPTION 'edition review metadata may only change with an audited status decision';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_editions_immutable_and_audited
BEFORE INSERT OR UPDATE OR DELETE ON scripture_editions
FOR EACH ROW EXECUTE FUNCTION audit_scripture_edition_review();

CREATE FUNCTION record_scripture_edition_registration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO scripture_edition_audit (edition_id, previous_status, new_status, actor, note)
  VALUES (NEW.edition_id, NULL, NEW.verification_status, NEW.created_by,
    'Edition registered; editorial verification is still pending.');
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_edition_registration_audit
AFTER INSERT ON scripture_editions
FOR EACH ROW EXECUTE FUNCTION record_scripture_edition_registration();

CREATE FUNCTION protect_scripture_import_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'scripture import history is append-only';
  END IF;
  IF NEW.import_id IS DISTINCT FROM OLD.import_id
    OR NEW.edition_id IS DISTINCT FROM OLD.edition_id
    OR NEW.bundle_sha256 IS DISTINCT FROM OLD.bundle_sha256
    OR NEW.importer_version IS DISTINCT FROM OLD.importer_version
    OR NEW.source_revision IS DISTINCT FROM OLD.source_revision
    OR NEW.record_count IS DISTINCT FROM OLD.record_count
    OR NEW.validation_report IS DISTINCT FROM OLD.validation_report
    OR NEW.verification_claim IS DISTINCT FROM OLD.verification_claim
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    RAISE EXCEPTION 'scripture import evidence is immutable';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT ((OLD.status = 'staged' AND NEW.status IN ('validated', 'rejected'))
      OR (OLD.status = 'validated' AND NEW.status = 'rejected')) THEN
      RAISE EXCEPTION 'invalid scripture import status transition from % to %', OLD.status, NEW.status;
    END IF;
    IF NEW.status = 'rejected' AND EXISTS (
      SELECT 1 FROM scripture_publications AS publication
      WHERE publication.import_id = OLD.import_id AND publication.edition_id = OLD.edition_id
        AND publication.status = 'published'
    ) THEN
      RAISE EXCEPTION 'withdraw scripture publication before rejecting its import run';
    END IF;
    IF NEW.status_changed_by IS NULL OR length(trim(NEW.status_changed_by)) = 0
      OR NEW.status_changed_at IS NULL OR NEW.status_change_note IS NULL
      OR length(trim(NEW.status_change_note)) = 0 OR NEW.finished_at IS NULL THEN
      RAISE EXCEPTION 'import status changes require an actor, timestamp, note, and finish time';
    END IF;
  ELSIF NEW.status_changed_by IS DISTINCT FROM OLD.status_changed_by
    OR NEW.status_changed_at IS DISTINCT FROM OLD.status_changed_at
    OR NEW.status_change_note IS DISTINCT FROM OLD.status_change_note
    OR NEW.finished_at IS DISTINCT FROM OLD.finished_at THEN
    RAISE EXCEPTION 'import review metadata may only change with an audited status transition';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_import_runs_immutable_and_audited
BEFORE UPDATE OR DELETE ON scripture_import_runs
FOR EACH ROW EXECUTE FUNCTION protect_scripture_import_run();

CREATE FUNCTION record_scripture_import_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO scripture_import_audit (import_id, previous_status, new_status, actor, note, details)
    VALUES (NEW.import_id, NULL, NEW.status, NEW.created_by,
      CASE WHEN NEW.status = 'validated'
        THEN 'Bundle passed structural validation and was staged; rights and textual verification remain pending.'
        ELSE 'Import run created; bundle validation remains pending.' END,
      jsonb_build_object('bundleSha256', NEW.bundle_sha256, 'recordCount', NEW.record_count,
        'sourceRevision', NEW.source_revision));
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO scripture_import_audit (import_id, previous_status, new_status, actor, note, details)
    VALUES (NEW.import_id, OLD.status, NEW.status, NEW.status_changed_by, NEW.status_change_note,
      jsonb_build_object('bundleSha256', NEW.bundle_sha256, 'recordCount', NEW.record_count));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_import_audit_log
AFTER INSERT OR UPDATE ON scripture_import_runs
FOR EACH ROW EXECUTE FUNCTION record_scripture_import_audit();

CREATE FUNCTION protect_scripture_import_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'scripture import record mappings are append-only';
END;
$$;

CREATE TRIGGER scripture_import_records_immutable
BEFORE UPDATE OR DELETE ON scripture_import_records
FOR EACH ROW EXECUTE FUNCTION protect_scripture_import_record();

CREATE FUNCTION audit_scripture_revision_verification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.verification_status <> 'pending' OR NEW.verified_by IS NOT NULL
      OR NEW.verified_at IS NOT NULL OR NEW.verification_method IS NOT NULL
      OR NEW.verification_evidence IS NOT NULL THEN
      RAISE EXCEPTION 'scripture verse revisions must be registered as pending; verify them in a separate audited decision';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'scripture verse revision history is append-only';
  END IF;
  IF NEW.edition_id IS DISTINCT FROM OLD.edition_id
    OR NEW.chapter_number IS DISTINCT FROM OLD.chapter_number
    OR NEW.verse_number IS DISTINCT FROM OLD.verse_number
    OR NEW.revision_number IS DISTINCT FROM OLD.revision_number
    OR NEW.devanagari_text IS DISTINCT FROM OLD.devanagari_text
    OR NEW.roman_text IS DISTINCT FROM OLD.roman_text
    OR NEW.content_sha256 IS DISTINCT FROM OLD.content_sha256
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'scripture revision content is immutable; create a new revision instead';
  END IF;

  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
    IF NEW.verification_status = 'pending' OR NEW.verified_by IS NULL
      OR length(trim(NEW.verified_by)) = 0 OR NEW.verified_at IS NULL
      OR NEW.verification_method IS NULL OR length(trim(NEW.verification_method)) = 0
      OR NEW.verification_evidence IS NULL OR length(trim(NEW.verification_evidence)) = 0 THEN
      RAISE EXCEPTION 'verification decisions require reviewer, timestamp, method, and evidence';
    END IF;
    IF OLD.verified_at IS NOT NULL AND NEW.verified_at <= OLD.verified_at THEN
      RAISE EXCEPTION 'a new verification decision must have a later timestamp';
    END IF;
    INSERT INTO scripture_revision_audit (
      revision_id, previous_status, new_status, reviewer, method, evidence
    ) VALUES (
      OLD.revision_id, OLD.verification_status, NEW.verification_status,
      NEW.verified_by, NEW.verification_method, NEW.verification_evidence
    );
  ELSIF NEW.verified_by IS DISTINCT FROM OLD.verified_by
    OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
    OR NEW.verification_method IS DISTINCT FROM OLD.verification_method
    OR NEW.verification_evidence IS DISTINCT FROM OLD.verification_evidence THEN
    RAISE EXCEPTION 'revision review metadata may only change with an audited status decision';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_verse_revision_immutable_and_audited
BEFORE INSERT OR UPDATE OR DELETE ON scripture_verse_revisions
FOR EACH ROW EXECUTE FUNCTION audit_scripture_revision_verification();

CREATE FUNCTION ensure_scripture_publication_ready() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  current_rights_status rights_review_status;
  current_edition_status scripture_verification_status;
  current_import_status scripture_import_status;
  current_record_count INTEGER;
  published_record_count INTEGER;
  unverified_count INTEGER;
  missing_reference_count INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'scripture publication records must be created as drafts and explicitly reviewed before publication';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.publication_id IS DISTINCT FROM OLD.publication_id
    OR NEW.edition_id IS DISTINCT FROM OLD.edition_id
    OR NEW.import_id IS DISTINCT FROM OLD.import_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'publication identity is immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    IF NEW.published_by IS DISTINCT FROM OLD.published_by
      OR NEW.published_at IS DISTINCT FROM OLD.published_at
      OR NEW.withdrawn_by IS DISTINCT FROM OLD.withdrawn_by
      OR NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at
      OR NEW.decision_note IS DISTINCT FROM OLD.decision_note THEN
      RAISE EXCEPTION 'publication decisions may only change during a status transition';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    IF NEW.published_by IS NULL OR length(trim(NEW.published_by)) = 0
      OR NEW.decision_note IS NULL OR length(trim(NEW.decision_note)) = 0 THEN
      RAISE EXCEPTION 'publication requires an explicit publishing actor and decision note';
    END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());

    SELECT source.rights_status, edition.verification_status, import_run.status, import_run.record_count
      INTO current_rights_status, current_edition_status, current_import_status, current_record_count
    FROM scripture_editions AS edition
    JOIN scripture_sources AS source ON source.source_id = edition.source_id
    JOIN scripture_import_runs AS import_run ON import_run.edition_id = edition.edition_id
    WHERE edition.edition_id = NEW.edition_id AND import_run.import_id = NEW.import_id;

    IF NOT FOUND OR current_rights_status <> 'approved' OR current_edition_status <> 'verified'
      OR current_import_status <> 'validated' OR current_record_count <> 700 THEN
      RAISE EXCEPTION 'publication requires approved rights, a verified edition, and a validated 700-reference import';
    END IF;

    SELECT count(*)::integer INTO published_record_count
    FROM scripture_import_records
    WHERE import_id = NEW.import_id AND edition_id = NEW.edition_id;
    IF published_record_count <> 700 THEN
      RAISE EXCEPTION 'publication import has % records; exactly 700 are required', published_record_count;
    END IF;

    SELECT count(*)::integer INTO unverified_count
    FROM scripture_import_records AS record
    JOIN scripture_verse_revisions AS revision ON revision.revision_id = record.revision_id
    WHERE record.import_id = NEW.import_id AND revision.verification_status <> 'verified';
    IF unverified_count <> 0 THEN
      RAISE EXCEPTION 'publication import has % unverified verse revisions', unverified_count;
    END IF;

    SELECT count(*)::integer INTO missing_reference_count
    FROM chapters AS chapter
    CROSS JOIN LATERAL generate_series(1, chapter.verse_count) AS reference(verse_number)
    LEFT JOIN scripture_import_records AS record
      ON record.import_id = NEW.import_id
      AND record.edition_id = NEW.edition_id
      AND record.chapter_number = chapter.number
      AND record.verse_number = reference.verse_number
    WHERE record.import_id IS NULL;
    IF missing_reference_count <> 0 THEN
      RAISE EXCEPTION 'publication import has % missing canonical references', missing_reference_count;
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'published' AND NEW.status = 'withdrawn' THEN
    IF NEW.withdrawn_by IS NULL OR length(trim(NEW.withdrawn_by)) = 0
      OR NEW.decision_note IS NULL OR length(trim(NEW.decision_note)) = 0 THEN
      RAISE EXCEPTION 'withdrawal requires an explicit actor and decision note';
    END IF;
    NEW.withdrawn_at := COALESCE(NEW.withdrawn_at, now());
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'invalid scripture publication status transition from % to %', OLD.status, NEW.status;
END;
$$;

CREATE TRIGGER scripture_publication_gate
BEFORE INSERT OR UPDATE ON scripture_publications
FOR EACH ROW EXECUTE FUNCTION ensure_scripture_publication_ready();

CREATE FUNCTION audit_scripture_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'scripture publication history is append-only; withdraw it instead';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.edition_id IS DISTINCT FROM OLD.edition_id
    OR NEW.import_id IS DISTINCT FROM OLD.import_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'publication identity is immutable';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'withdrawn' AND NEW.status <> 'withdrawn' THEN
    RAISE EXCEPTION 'a withdrawn publication cannot be reactivated';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status OR TG_OP = 'INSERT' THEN
    INSERT INTO scripture_editorial_audit (entity_type, entity_id, action, actor, note, details)
    VALUES (
      'publication', NEW.publication_id,
      CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'status_changed' END,
      COALESCE(NULLIF(trim(NEW.published_by), ''), NULLIF(trim(NEW.withdrawn_by), ''), NEW.created_by),
      COALESCE(NULLIF(trim(NEW.decision_note), ''), 'Scripture publication state changed.'),
      jsonb_build_object('previousStatus', CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END, 'newStatus', NEW.status)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER scripture_publication_audit
AFTER INSERT OR UPDATE OR DELETE ON scripture_publications
FOR EACH ROW EXECUTE FUNCTION audit_scripture_publication();

-- The earlier schema had no edition or verification registry. Unreviewed
-- scripture-adjacent content is moved out of public status until it is tied to
-- an approved source and review record.
UPDATE chapter_summaries SET status = 'review', reviewed_at = NULL WHERE status = 'published';
UPDATE verse_translations SET status = 'review', reviewed_at = NULL WHERE status = 'published';
UPDATE verse_word_meanings SET status = 'review' WHERE status = 'published';
UPDATE commentaries SET status = 'review', reviewed_at = NULL WHERE status = 'published';
UPDATE daily_wisdom SET status = 'review', reviewed_at = NULL WHERE status = 'published';

ALTER TABLE verse_translations
  DROP CONSTRAINT verse_translations_chapter_number_verse_number_fkey,
  ADD COLUMN source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  ADD COLUMN verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN verified_by TEXT,
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT,
  ADD COLUMN verification_evidence TEXT,
  ADD CONSTRAINT verse_translation_verified_evidence_check CHECK (
    verification_status = 'pending' OR
    (source_id IS NOT NULL AND verified_by IS NOT NULL AND length(trim(verified_by)) > 0
      AND verified_at IS NOT NULL AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0)
  ),
  ADD CONSTRAINT verse_translations_chapter_number_fkey FOREIGN KEY (chapter_number)
    REFERENCES chapters(number) ON DELETE RESTRICT;

ALTER TABLE chapter_summaries
  ADD COLUMN source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  ADD COLUMN editorial_attribution TEXT,
  ADD COLUMN verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN verified_by TEXT,
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT,
  ADD COLUMN verification_evidence TEXT,
  ADD CONSTRAINT chapter_summary_verified_evidence_check CHECK (
    verification_status = 'pending' OR
    (reviewed_at IS NOT NULL AND verified_by IS NOT NULL AND length(trim(verified_by)) > 0
      AND verified_at IS NOT NULL AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0
      AND (source_id IS NOT NULL OR NULLIF(trim(editorial_attribution), '') IS NOT NULL))
  );

ALTER TABLE verse_word_meanings
  DROP CONSTRAINT verse_word_meanings_chapter_number_verse_number_fkey,
  ADD COLUMN source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  ADD COLUMN editorial_attribution TEXT,
  ADD COLUMN verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN reviewed_at TIMESTAMPTZ,
  ADD COLUMN verified_by TEXT,
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT,
  ADD COLUMN verification_evidence TEXT,
  ADD CONSTRAINT verse_word_meaning_verified_evidence_check CHECK (
    verification_status = 'pending' OR
    (reviewed_at IS NOT NULL AND verified_by IS NOT NULL AND length(trim(verified_by)) > 0
      AND verified_at IS NOT NULL AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0
      AND (source_id IS NOT NULL OR NULLIF(trim(editorial_attribution), '') IS NOT NULL))
  ),
  ADD CONSTRAINT verse_word_meanings_chapter_number_fkey FOREIGN KEY (chapter_number)
    REFERENCES chapters(number) ON DELETE RESTRICT;

ALTER TABLE commentaries
  DROP CONSTRAINT commentaries_chapter_number_verse_number_fkey,
  ADD COLUMN source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  ADD COLUMN editorial_attribution TEXT,
  ADD COLUMN verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN verified_by TEXT,
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT,
  ADD COLUMN verification_evidence TEXT,
  ADD CONSTRAINT commentary_verified_evidence_check CHECK (
    verification_status = 'pending' OR
    (reviewed_at IS NOT NULL AND verified_by IS NOT NULL AND length(trim(verified_by)) > 0
      AND verified_at IS NOT NULL AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0
      AND (source_id IS NOT NULL OR NULLIF(trim(editorial_attribution), '') IS NOT NULL))
  ),
  ADD CONSTRAINT commentaries_chapter_number_fkey FOREIGN KEY (chapter_number)
    REFERENCES chapters(number) ON DELETE RESTRICT;

ALTER TABLE daily_wisdom
  DROP CONSTRAINT daily_wisdom_chapter_number_verse_number_fkey,
  ADD COLUMN source_id BIGINT REFERENCES scripture_sources(source_id) ON DELETE RESTRICT,
  ADD COLUMN editorial_attribution TEXT,
  ADD COLUMN verification_status scripture_verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN verified_by TEXT,
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT,
  ADD COLUMN verification_evidence TEXT,
  ADD CONSTRAINT daily_wisdom_verified_evidence_check CHECK (
    verification_status = 'pending' OR
    (reviewed_at IS NOT NULL AND verified_by IS NOT NULL AND length(trim(verified_by)) > 0
      AND verified_at IS NOT NULL AND verification_method IS NOT NULL AND length(trim(verification_method)) > 0
      AND verification_evidence IS NOT NULL AND length(trim(verification_evidence)) > 0
      AND (source_id IS NOT NULL OR NULLIF(trim(editorial_attribution), '') IS NOT NULL))
  ),
  ADD CONSTRAINT daily_wisdom_chapter_number_fkey FOREIGN KEY (chapter_number)
    REFERENCES chapters(number) ON DELETE RESTRICT;

CREATE TRIGGER verse_translations_reference_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON verse_translations
FOR EACH ROW EXECUTE FUNCTION validate_chapter_verse_number();

CREATE TRIGGER verse_word_meanings_reference_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION validate_chapter_verse_number();

CREATE TRIGGER commentaries_reference_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON commentaries
FOR EACH ROW EXECUTE FUNCTION validate_chapter_verse_number();

CREATE TRIGGER daily_wisdom_reference_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON daily_wisdom
FOR EACH ROW EXECUTE FUNCTION validate_chapter_verse_number();

CREATE INDEX verse_translations_verified_source_idx
  ON verse_translations(language_code, chapter_number, verse_number)
  WHERE status = 'published' AND verification_status = 'verified';

CREATE FUNCTION ensure_verse_translation_publishable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  current_rights_status rights_review_status;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' AND NEW.status = 'published'
    AND to_jsonb(NEW) IS DISTINCT FROM to_jsonb(OLD) THEN
    RAISE EXCEPTION 'published translations must move to review before they can be edited';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.verification_status = 'verified' AND NEW.verification_status = 'verified'
    AND (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
    RAISE EXCEPTION 'verified translation content and provenance are immutable until it is re-reviewed';
  END IF;
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;
  IF NEW.verification_status <> 'verified' OR NEW.reviewed_at IS NULL OR NEW.source_id IS NULL THEN
    RAISE EXCEPTION 'publishing a translation requires verified text, a review timestamp, and a registered source';
  END IF;
  SELECT rights_status INTO current_rights_status
  FROM scripture_sources WHERE source_id = NEW.source_id;
  IF NOT FOUND OR current_rights_status <> 'approved' THEN
    RAISE EXCEPTION 'publishing a translation requires an approved source';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER verse_translations_publication_gate
BEFORE INSERT OR UPDATE ON verse_translations
FOR EACH ROW EXECUTE FUNCTION ensure_verse_translation_publishable();

CREATE FUNCTION ensure_editorial_content_publishable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  current_rights_status rights_review_status;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' AND NEW.status = 'published'
    AND to_jsonb(NEW) IS DISTINCT FROM to_jsonb(OLD) THEN
    RAISE EXCEPTION 'published editorial content must move to review before it can be edited';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.verification_status = 'verified' AND NEW.verification_status = 'verified'
    AND (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
    RAISE EXCEPTION 'verified editorial content and provenance are immutable until it is re-reviewed';
  END IF;
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;
  IF NEW.verification_status <> 'verified' OR NEW.reviewed_at IS NULL THEN
    RAISE EXCEPTION 'publishing editorial content requires a completed verification review';
  END IF;
  IF NEW.source_id IS NULL THEN
    IF NULLIF(trim(NEW.editorial_attribution), '') IS NULL THEN
      RAISE EXCEPTION 'publishing editorial content requires an approved source or explicit editorial attribution';
    END IF;
  ELSE
    SELECT rights_status INTO current_rights_status
    FROM scripture_sources WHERE source_id = NEW.source_id;
    IF NOT FOUND OR current_rights_status <> 'approved' THEN
      RAISE EXCEPTION 'publishing editorial content requires an approved source';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER chapter_summaries_publication_gate
BEFORE INSERT OR UPDATE ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION ensure_editorial_content_publishable();

CREATE TRIGGER verse_word_meanings_publication_gate
BEFORE INSERT OR UPDATE ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION ensure_editorial_content_publishable();

CREATE TRIGGER commentaries_publication_gate
BEFORE INSERT OR UPDATE ON commentaries
FOR EACH ROW EXECUTE FUNCTION ensure_editorial_content_publishable();

CREATE TRIGGER daily_wisdom_publication_gate
BEFORE INSERT OR UPDATE ON daily_wisdom
FOR EACH ROW EXECUTE FUNCTION ensure_editorial_content_publishable();

CREATE FUNCTION audit_reviewable_content_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  previous_publication_status publication_status;
  reviewer_label TEXT;
  entity_key TEXT;
  audit_note TEXT;
  old_verification_status scripture_verification_status;
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW.status IS NOT DISTINCT FROM OLD.status
    AND NEW.verification_status IS NOT DISTINCT FROM OLD.verification_status THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    previous_publication_status := OLD.status;
    old_verification_status := OLD.verification_status;
  END IF;
  reviewer_label := COALESCE(NULLIF(trim(NEW.verified_by), ''), current_user);
  entity_key := concat_ws(':',
    NULLIF(to_jsonb(NEW)->>'publication_date', ''),
    NULLIF(to_jsonb(NEW)->>'chapter_number', ''),
    NULLIF(to_jsonb(NEW)->>'verse_number', ''),
    NULLIF(to_jsonb(NEW)->>'language_code', ''),
    NULLIF(to_jsonb(NEW)->>'sequence', ''),
    NULLIF(to_jsonb(NEW)->>'id', ''));
  audit_note := CASE WHEN TG_OP = 'INSERT'
    THEN 'Reviewable content registered.'
    ELSE format('Verification status changed from %s to %s; %s', old_verification_status,
      NEW.verification_status, COALESCE(NULLIF(trim(NEW.verification_evidence), ''), 'no evidence note supplied.'))
    END;
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    audit_note := audit_note || format('; publication status changed from %s to %s', OLD.status, NEW.status);
  END IF;

  INSERT INTO content_review_audit (
    entity_type, entity_key, previous_status, new_status, reviewer_label, note
  ) VALUES (
    TG_TABLE_NAME, entity_key, previous_publication_status, NEW.status, reviewer_label, audit_note
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER verse_translations_review_audit
AFTER INSERT OR UPDATE OF status, verification_status ON verse_translations
FOR EACH ROW EXECUTE FUNCTION audit_reviewable_content_status();

CREATE TRIGGER chapter_summaries_review_audit
AFTER INSERT OR UPDATE OF status, verification_status ON chapter_summaries
FOR EACH ROW EXECUTE FUNCTION audit_reviewable_content_status();

CREATE TRIGGER verse_word_meanings_review_audit
AFTER INSERT OR UPDATE OF status, verification_status ON verse_word_meanings
FOR EACH ROW EXECUTE FUNCTION audit_reviewable_content_status();

CREATE TRIGGER commentaries_review_audit
AFTER INSERT OR UPDATE OF status, verification_status ON commentaries
FOR EACH ROW EXECUTE FUNCTION audit_reviewable_content_status();

CREATE TRIGGER daily_wisdom_review_audit
AFTER INSERT OR UPDATE OF status, verification_status ON daily_wisdom
FOR EACH ROW EXECUTE FUNCTION audit_reviewable_content_status();

-- The runtime role is read-only by default; allow only the inserts needed for
-- validation-backed staging. It receives no publication or review updates.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    EXECUTE 'GRANT INSERT ON TABLE scripture_sources, scripture_editions, scripture_import_runs, scripture_verse_revisions, scripture_import_records TO gita_app';
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE scripture_sources_source_id_seq, scripture_editions_edition_id_seq, scripture_import_runs_import_id_seq, scripture_verse_revisions_revision_id_seq TO gita_app';
  END IF;
END;
$$;
