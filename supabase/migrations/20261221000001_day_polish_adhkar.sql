-- Morning and evening adhkar on the day. A Learner can choose to have adhkar in their day
-- (`include_adhkar`), each day records which of the two were done, and a parent can ask for adhkar
-- before a child's Quran Lock opens (`require_adhkar`). The server writes all of it: the new
-- columns add no grants, so `quran_lock_settings.require_adhkar` stays server-only like the rest
-- of that table.
alter table public.daily_portion_settings
  add column include_adhkar boolean not null default false;

alter table public.daily_portion_days
  add column adhkar_morning boolean not null default false,
  add column adhkar_evening boolean not null default false;

alter table public.quran_lock_settings
  add column require_adhkar boolean not null default false;
