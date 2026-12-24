-- Follow-up to 20261224000100_create_community_profiles.
-- Keep the applied migration immutable: later schema changes belong here.
ALTER TABLE public.community_profiles
  ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Prevent callers from supplying another user's ID on INSERT. The default
-- supplies the authenticated identity, while the RLS policy remains the
-- final ownership boundary.
REVOKE INSERT (user_id)
  ON public.community_profiles FROM authenticated;
GRANT INSERT (display_name, preferred_locale)
  ON public.community_profiles TO authenticated;
