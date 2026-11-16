-- delete_children_on_consent_revoke() is a SECURITY DEFINER trigger function. Triggers still fire
-- without EXECUTE, so nobody needs to call it over the REST API (Supabase advisor 0028/0029).
revoke execute on function public.delete_children_on_consent_revoke() from public, anon, authenticated;
