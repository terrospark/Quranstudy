-- Your memorizing: how many ayat a learner memorized or revised on each local day.
create table public.hifz_days (
  learner_id uuid not null references public.learners (id) on delete cascade,
  day date not null,
  ayat int not null default 0 check (ayat >= 0),
  primary key (learner_id, day)
);

alter table public.hifz_days enable row level security;
grant select, insert, update, delete on public.hifz_days to authenticated;
grant all on public.hifz_days to service_role;

create policy hifz_days_owner on public.hifz_days
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Backfill from what ayah_progress already remembers: the day each ayah was memorized
-- and the day it was last revised, in the learner's own time zone.
insert into public.hifz_days (learner_id, day, ayat)
select p.learner_id, e.day, count(*)
  from public.ayah_progress p
  left join public.daily_portion_settings s on s.learner_id = p.learner_id
  cross join lateral (
    values
      ((p.memorized_at at time zone coalesce(s.timezone, 'Africa/Lagos'))::date),
      ((p.last_reviewed_at at time zone coalesce(s.timezone, 'Africa/Lagos'))::date)
  ) as e (day)
 where e.day is not null
 group by p.learner_id, e.day
on conflict (learner_id, day) do update set ayat = public.hifz_days.ayat + excluded.ayat;
