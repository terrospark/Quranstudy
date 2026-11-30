-- Quran Lock: a parent-enabled setting that blocks apps on the child's phone until the Learner
-- finishes today's Daily Portion. The server stores only the schedule, a short allowlist of
-- package ids the parent chose, and tamper events. All tables are read and written only by the
-- server (service role): RLS is on and no client policy exists.

create table public.quran_lock_settings (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  enabled boolean not null default false,
  lock_start_time time not null default '16:00',
  device_id uuid references public.child_devices (id) on delete set null,
  allowlist jsonb not null default '[]'::jsonb check (jsonb_array_length(allowlist) <= 30),
  email_alerts boolean not null default false,
  policy_version text,
  last_checkin_at timestamptz,
  last_alert_email_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Temporary unlocks, from the parent's phone or from the child's device with the parent PIN.
create table public.quran_lock_overrides (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  source text not null check (source in ('parent_remote', 'child_device_pin'))
);
create index quran_lock_overrides_learner_idx on public.quran_lock_overrides (learner_id, expires_at desc);

-- Signals the phone reports when a permission the lock needs is taken away.
create table public.quran_lock_tamper (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  device_id uuid,
  type text not null check (type in ('usage_access_revoked', 'overlay_revoked', 'service_stopped')),
  at timestamptz not null default now()
);
create index quran_lock_tamper_learner_idx on public.quran_lock_tamper (learner_id, at desc);

alter table public.quran_lock_settings enable row level security;
alter table public.quran_lock_overrides enable row level security;
alter table public.quran_lock_tamper enable row level security;
grant all on public.quran_lock_settings, public.quran_lock_overrides, public.quran_lock_tamper to service_role;
