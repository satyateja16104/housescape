-- The floor plans of a user. projects.home, a text that nothing reads, is from before this table.
create table homes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  rooms jsonb not null,
  created_at timestamptz not null default now()
);
create index on homes (user_id);
alter table homes enable row level security;
revoke all on homes from anon, authenticated;

alter table projects add column home_id uuid references homes on delete cascade; -- null for the sample flat
create index on projects (home_id);
