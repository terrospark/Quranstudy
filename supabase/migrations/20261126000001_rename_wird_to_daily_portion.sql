-- The product term is "Daily Portion" (see CONTEXT.md). Rename the tables created under the old name,
-- together with their policies and primary keys, so the schema matches the code. Data is untouched.
alter table public.wird_settings rename to daily_portion_settings;
alter table public.wird_days rename to daily_portion_days;
alter table public.wird_ayah_done rename to daily_portion_ayah_done;

alter policy wird_settings_owner on public.daily_portion_settings rename to daily_portion_settings_owner;
alter policy wird_days_owner on public.daily_portion_days rename to daily_portion_days_owner;
alter policy wird_ayah_done_owner on public.daily_portion_ayah_done rename to daily_portion_ayah_done_owner;

alter index if exists public.wird_settings_pkey rename to daily_portion_settings_pkey;
alter index if exists public.wird_days_pkey rename to daily_portion_days_pkey;
alter index if exists public.wird_ayah_done_pkey rename to daily_portion_ayah_done_pkey;
