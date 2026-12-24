-- Community profile foundation for AWS Amplify Gen 3.
-- Auth identities are owned by Amplify's managed Better Auth schema. This
-- application table stores only Gita-specific profile data.
CREATE TABLE public.community_profiles (
  user_id TEXT PRIMARY KEY DEFAULT auth.uid()
    REFERENCES auth."user"(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL
    CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  preferred_locale TEXT NOT NULL DEFAULT 'en'
    CHECK (preferred_locale IN ('en', 'te', 'hi', 'kn', 'ta', 'ml')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX community_profiles_locale_idx
  ON public.community_profiles(preferred_locale);

ALTER TABLE public.community_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY community_profiles_select_own
  ON public.community_profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY community_profiles_insert_own
  ON public.community_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY community_profiles_update_own
  ON public.community_profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT ON public.community_profiles TO authenticated;
GRANT INSERT (display_name, preferred_locale)
  ON public.community_profiles TO authenticated;
GRANT UPDATE (display_name, preferred_locale)
  ON public.community_profiles TO authenticated;

CREATE FUNCTION public.set_community_profile_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_community_profile_updated_at() FROM PUBLIC;

CREATE TRIGGER community_profiles_set_updated_at
  BEFORE UPDATE ON public.community_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_community_profile_updated_at();
