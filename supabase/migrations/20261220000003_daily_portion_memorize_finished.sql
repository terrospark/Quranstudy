-- Whether today's memorize slice was finished, whichever way completed the day first.
-- A reading undo on /daily-portion/log may only reopen a day that memorizing did not also finish.
alter table public.daily_portion_days
  add column memorize_finished boolean not null default false;

-- A day completed by memorizing had its memorize slice finished.
update public.daily_portion_days set memorize_finished = true where completed_by = 'memorize';
