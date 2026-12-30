-- Users are in Supabase's own auth.users. Only the backend reads these tables: row level security
-- is on without policies, so Supabase's public API and its keys for browsers get nothing.

create table projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  home text not null default 'sample-2bhk',
  share_code text unique, -- null when the link is off
  created_at timestamptz not null default now()
);
create index on projects (user_id);

create table versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  design jsonb not null,
  budget integer not null check (budget >= 0),
  city text not null,
  label text not null,
  created_at timestamptz not null default now()
);
create index on versions (project_id, created_at desc);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  project_id uuid references projects on delete cascade,
  kind text not null check (kind in ('brief', 'edit')),
  request jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'running', 'done', 'failed')),
  step text,
  result jsonb,
  error text,
  tries integer not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on jobs (user_id, created_at); -- the daily limit
create index on jobs (created_at) where status = 'waiting'; -- the queue

alter table projects enable row level security;
alter table versions enable row level security;
alter table jobs enable row level security;
revoke all on projects, versions, jobs from anon, authenticated;
