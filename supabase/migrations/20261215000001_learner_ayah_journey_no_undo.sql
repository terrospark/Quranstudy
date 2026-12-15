-- The Fātiḥah journey is never undone (ADR 0010). On Supabase a new table gets every privilege
-- for the API roles by default, so the earlier "grant select, insert" took nothing away: a change
-- or removal by a signed-in account was quietly skipped by row level security instead of refused.
-- Take the other privileges away, so it is refused outright.
revoke all on public.learner_ayah_journey from anon, authenticated;
grant select, insert on public.learner_ayah_journey to authenticated;
