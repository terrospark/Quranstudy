-- QHVLE offline sync (Tier B): generic idempotency ledger for replay-safe writes.
--
-- A durable outbox on the device can replay the same logical action hours or days later
-- (airplane mode, app restart, flaky network). Several server writes were additive or
-- state-advancing, so replaying them would double-count reading time, advance a memorization
-- box twice, increment an exposure counter again, or delete/replace plan activities.
--
-- This table follows the proven `progress_review_events` pattern: one row per
-- (learner, request_id) holding the exact JSON result. A replay returns the stored result
-- and performs no mutation. Endpoints opt in by supplying an optional request_id; callers
-- that omit it keep the original behavior.
create table public.offline_replay_events (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  request_id uuid not null,
  endpoint text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique (learner_id, request_id)
);

create index offline_replay_events_learner_idx
  on public.offline_replay_events (learner_id, created_at desc);

alter table public.offline_replay_events enable row level security;
grant select, insert, update, delete on public.offline_replay_events to authenticated;
grant all on public.offline_replay_events to service_role;

create policy offline_replay_events_owner on public.offline_replay_events
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
