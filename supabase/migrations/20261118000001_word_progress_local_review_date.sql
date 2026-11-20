-- The FSRS scheduler measures elapsed days from the previous review date. Deriving that
-- date from `last_reviewed_at` (a UTC instant) shifts it by a day for learners outside UTC,
-- which skews stability updates. Store the learner's local calendar date instead.
alter table public.word_progress
  add column last_reviewed_on date;

-- Backfill legacy rows with the same UTC date the scheduler used before this change.
update public.word_progress
   set last_reviewed_on = (last_reviewed_at at time zone 'UTC')::date
 where last_reviewed_on is null and last_reviewed_at is not null;
