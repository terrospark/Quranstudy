-- Daily Portion ways: a Learner completes the day by reading, by memorizing, or by either.
-- Each way has its own unit, amount, start, position and per-day slice. Reading also gains a juz
-- unit. See docs/superpowers/specs/2026-12-20-daily-portion-ways-design.md.

alter table public.daily_portion_settings
  drop constraint wird_settings_unit_check;
alter table public.daily_portion_settings
  add constraint daily_portion_settings_unit_check
    check (unit in ('ayahs', 'pages', 'minutes', 'juz')),
  add constraint daily_portion_settings_juz_amount_check
    check (unit <> 'juz' or amount <= 30),
  add column ways text not null default 'read'
    check (ways in ('read', 'memorize', 'either')),
  add column memorize_unit text
    check (memorize_unit is null or memorize_unit in ('ayahs', 'pages')),
  add column memorize_amount int
    check (memorize_amount is null or memorize_amount between 1 and 50),
  add column memorize_start_position text
    check (memorize_start_position is null or memorize_start_position ~ '^(\d{1,3}:\d{1,3}|p:\d{1,3})$'),
  add column memorize_position text
    check (memorize_position is null or memorize_position ~ '^\d{1,3}:\d{1,3}$'),
  add constraint daily_portion_settings_ways_memorize_check
    check (ways = 'read' or (memorize_unit is not null and memorize_amount is not null));

-- Which way finished the day first. Never changed once set.
alter table public.daily_portion_days
  add column completed_by text check (completed_by is null or completed_by in ('read', 'memorize')),
  add column memorize_done int not null default 0 check (memorize_done >= 0),
  add column memorize_from text
    check (memorize_from is null or memorize_from ~ '^\d{1,3}:\d{1,3}$');

-- Every day completed until now was completed by reading.
update public.daily_portion_days set completed_by = 'read' where completed and completed_by is null;

-- A tick belongs to a way: the same ayah can be read and memorized on the same day.
alter table public.daily_portion_ayah_done
  add column way text not null default 'read' check (way in ('read', 'memorize'));
alter table public.daily_portion_ayah_done drop constraint daily_portion_ayah_done_pkey;
alter table public.daily_portion_ayah_done
  add constraint daily_portion_ayah_done_pkey primary key (learner_id, local_date, verse_key, way);
