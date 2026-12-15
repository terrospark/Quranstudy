-- On Supabase a new table in public gets every privilege for the API roles by default. These tables
-- are read and written by the server alone and have no row level security policies, so the API
-- roles already saw no rows and changed none; row level security was the only thing in the way.
-- Take the privileges away as well, so a policy added by mistake, or row level security turned
-- off, cannot open them.

-- A child's sign-in on a family device, and the parent's PIN.
revoke all on public.child_credentials from anon, authenticated;
revoke all on public.parent_pins from anon, authenticated;
revoke all on public.child_devices from anon, authenticated;
revoke all on public.child_pairings from anon, authenticated;
revoke all on public.child_login_attempts from anon, authenticated;

-- The Quran lock a parent sets on a child's device.
revoke all on public.quran_lock_settings from anon, authenticated;
revoke all on public.quran_lock_overrides from anon, authenticated;
revoke all on public.quran_lock_tamper from anon, authenticated;

-- Reference data the server serves through its own routes.
revoke all on public.quran_words from anon, authenticated;
revoke all on public.quran_lemmas from anon, authenticated;
revoke all on public.quran_roots from anon, authenticated;
revoke all on public.algorithm_versions from anon, authenticated;
