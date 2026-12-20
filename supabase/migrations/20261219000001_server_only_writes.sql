-- Privileges the API roles held but no client needs. The app talks only to the server, and the
-- server runs as `authenticated` for per-user work, so each grant below is one the server never
-- uses either. On Supabase every table and view in public starts with every privilege for anon
-- and authenticated, so a grant elsewhere that names less still left the rest in place.

-- An account is deleted only through DELETE /v1/me, which also signs out the family's devices
-- and removes the login. A direct delete would leave both behind.
revoke all on public.accounts from anon;
revoke delete, truncate, references, trigger on public.accounts from authenticated;

-- The AI tutor's daily fair-use count is the server's to keep; the owner may read it.
revoke all on public.tutor_daily_usage from anon, authenticated;
grant select on public.tutor_daily_usage to authenticated;

-- Word counts over the Quran text, for signed-in learners only (as quran_words itself is).
revoke all on public.vocab_lemma_frequency from anon, authenticated;
grant select on public.vocab_lemma_frequency to authenticated;
