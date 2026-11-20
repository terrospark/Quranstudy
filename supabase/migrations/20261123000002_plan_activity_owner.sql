-- QHVLE Phase 4 cross-check fix (P2): bind a plan activity to its plan's owner.
-- The redundant learner_id on plan_activities makes RLS a direct owner check, but on its
-- own it would let an authenticated client attach an activity (learner_id = self) to a
-- foreign plan_id. This trigger keeps the two consistently owned on INSERT/UPDATE.
create or replace function public.enforce_plan_activity_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_owner uuid;
begin
  select learner_id into plan_owner from public.daily_learning_plans where id = new.plan_id;
  if plan_owner is null then
    raise exception 'plan % does not exist', new.plan_id using errcode = '23503';
  end if;
  if plan_owner <> new.learner_id then
    raise exception 'activity learner % does not own plan %', new.learner_id, new.plan_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_plan_activity_owner() from public, anon, authenticated;

drop trigger if exists plan_activities_owner_guard on public.plan_activities;
create trigger plan_activities_owner_guard
  before insert or update of learner_id, plan_id on public.plan_activities
  for each row execute function public.enforce_plan_activity_owner();
