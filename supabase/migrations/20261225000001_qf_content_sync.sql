-- The server's copy of the Quran text, translations and word meanings, kept through Quran
-- Foundation's Content Sync (ADR 0032). Only the server reads it. It must never be readable with
-- the public key: handing the data out as data is redistribution, which their terms forbid.
create schema if not exists qf;
revoke all on schema qf from public, anon, authenticated;

create table qf.sync_state (
  -- The exact list of resources asked for; a different list is a different copy.
  filter text primary key,
  -- Where to go on from in Quran Foundation's list of changes.
  token text,
  last_success_at timestamptz,
  -- A run since the last success was refused, rather than Quran Foundation being unreachable.
  refused boolean not null default false,
  -- When a run last found them unreachable. Only this lets a copy stay in use past 7 days.
  unreachable_at timestamptz,
  -- One server process syncs at a time.
  running_until timestamptz
);

-- Rows exactly as received, 50 ayat to a block, gzip-compressed JSON.
create table qf.blocks (
  resource text not null,
  block integer not null check (block >= 0),
  body bytea not null,
  primary key (resource, block)
);
-- Already compressed: do not spend time compressing it again.
alter table qf.blocks alter column body set storage external;

alter table qf.sync_state enable row level security;
alter table qf.blocks enable row level security;
revoke all on all tables in schema qf from public, anon, authenticated;
