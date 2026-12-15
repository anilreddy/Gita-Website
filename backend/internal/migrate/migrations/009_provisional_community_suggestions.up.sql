-- Permit community corrections against trusted provisional verse references
-- without weakening the existing rights-cleared published-translation guard.
ALTER TABLE community_translation_suggestions
  ALTER COLUMN base_content_id DROP NOT NULL;

ALTER TABLE community_translation_suggestions
  ADD CONSTRAINT community_suggestion_provisional_language_check
  CHECK (base_content_id IS NOT NULL OR language_code IN ('en', 'hi', 'te'));

CREATE UNIQUE INDEX community_suggestions_one_open_per_provisional_ref_idx
  ON community_translation_suggestions(user_id, chapter_number, verse_number, language_code)
  WHERE base_content_id IS NULL AND status IN ('pending', 'in_review');

-- Preserve the original published-target validation unchanged. It runs on
-- inserts with a base content ID and on every update/status transition.
DROP TRIGGER community_translation_suggestion_guard ON community_translation_suggestions;
CREATE TRIGGER community_translation_suggestion_guard_insert
BEFORE INSERT ON community_translation_suggestions
FOR EACH ROW
WHEN (NEW.base_content_id IS NOT NULL)
EXECUTE FUNCTION validate_community_translation_suggestion();

CREATE TRIGGER community_translation_suggestion_guard_update
BEFORE UPDATE ON community_translation_suggestions
FOR EACH ROW
EXECUTE FUNCTION validate_community_translation_suggestion();

-- A provisional target is a canonical verse reference in one of the three
-- draft languages. No caller-supplied content ID or source-rights approval is
-- accepted for this path. The reference itself must exist in the canonical
-- verse revision registry; the application only accepts the three locales currently backed by the provisional bundle.
CREATE FUNCTION validate_community_provisional_suggestion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.base_content_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status <> 'pending' OR NEW.decision_note IS NOT NULL
    OR NEW.withdrawn_by_community_user_id IS NOT NULL
    OR NEW.moderated_by_editorial_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'provisional community suggestions must begin pending and without a decision';
  END IF;
  IF NEW.language_code NOT IN ('en', 'hi', 'te') THEN
    RAISE EXCEPTION 'provisional community suggestions require a supported draft language';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.scripture_verse_revisions
    WHERE chapter_number = NEW.chapter_number
      AND verse_number = NEW.verse_number
  ) THEN
    RAISE EXCEPTION 'provisional community suggestion target is not a canonical verse reference';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.community_users
    WHERE user_id = NEW.user_id AND active AND email_verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'an active, verified community account is required';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_provisional_suggestion_guard
BEFORE INSERT ON community_translation_suggestions
FOR EACH ROW
WHEN (NEW.base_content_id IS NULL)
EXECUTE FUNCTION validate_community_provisional_suggestion();

REVOKE ALL ON FUNCTION validate_community_provisional_suggestion() FROM PUBLIC;

-- The application needs read-only access to the canonical reference registry
-- for the same server-side target validation performed before insertion.
DO $grant$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    GRANT SELECT ON scripture_verse_revisions TO gita_app;
  END IF;
END;
$grant$;
