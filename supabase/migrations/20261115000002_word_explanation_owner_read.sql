-- Let an account read its own word explanation usage and reports, so "Download my data" includes them.
-- Writes stay with the server (service role).

grant select on public.word_explanation_usage, public.word_explanation_reports to authenticated;

create policy word_explanation_usage_owner_read on public.word_explanation_usage
  for select to authenticated
  using (account_id = auth.uid());

create policy word_explanation_reports_owner_read on public.word_explanation_reports
  for select to authenticated
  using (account_id = auth.uid());
