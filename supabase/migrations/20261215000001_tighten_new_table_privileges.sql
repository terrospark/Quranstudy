-- On Supabase a new table in public gets every privilege for the API roles by default, so a
-- migration that only grants what it means to allow takes nothing away: what was meant to be
-- refused was quietly filtered by row level security instead (a read gave no rows, a change
-- touched none). Take the privileges away so these are refused outright.

-- The Fātiḥah journey is never undone (ADR 0010): read and add only.
revoke all on public.learner_ayah_journey from anon, authenticated;
grant select, insert on public.learner_ayah_journey to authenticated;

-- Reports of a tutor mistake: read and add only.
revoke all on public.tutor_inaccuracy_reports from anon, authenticated;
grant select, insert on public.tutor_inaccuracy_reports to authenticated;

-- Reference and cache tables the server alone reads and writes.
revoke all on public.knowledge_nodes from anon, authenticated;
revoke all on public.knowledge_edges from anon, authenticated;
revoke all on public.word_knowledge_nodes from anon, authenticated;
revoke all on public.quran_fragments from anon, authenticated;
revoke all on public.balaghah_notes from anon, authenticated;
revoke all on public.hausa_cognates from anon, authenticated;
revoke all on public.tutor_response_cache from anon, authenticated;
