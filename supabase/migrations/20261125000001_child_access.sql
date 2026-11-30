-- Child login: a child signs in on their own device, as a hidden "device user" the server
-- creates, tied to exactly one learner of the parent's account. All tables here are written and
-- read only by the server (service role): RLS is on and no client policy exists.

-- Credentials live in their own server-only tables so no client query can ever select them.
create table public.child_credentials (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,20}$'),
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
create unique index child_credentials_username_key on public.child_credentials (lower(username));

create table public.parent_pins (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);

-- One row per signed-in child device. Revoking sets revoked_at and takes effect immediately.
create table public.child_devices (
  id uuid primary key default gen_random_uuid(),
  -- set null (not cascade): a device whose child or parent was deleted must stay on record so its
  -- still-valid token is refused, instead of looking like an ordinary account.
  learner_id uuid references public.learners (id) on delete set null,
  parent_account_id uuid references public.accounts (id) on delete set null,
  auth_user_id uuid not null unique,
  label text not null check (char_length(label) between 1 and 40),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index child_devices_learner_idx on public.child_devices (learner_id) where revoked_at is null;

-- One-time QR tokens. Only the SHA-256 of the token is stored.
create table public.child_pairings (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

-- Failed PIN tries, for lock-outs (key = "child:<username>" or "parent:<account id>").
create table public.child_login_attempts (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index child_login_attempts_key_idx on public.child_login_attempts (key, at desc);

alter table public.child_credentials enable row level security;
alter table public.parent_pins enable row level security;
alter table public.child_devices enable row level security;
alter table public.child_pairings enable row level security;
alter table public.child_login_attempts enable row level security;
grant all on public.child_credentials, public.parent_pins, public.child_devices, public.child_pairings, public.child_login_attempts to service_role;

