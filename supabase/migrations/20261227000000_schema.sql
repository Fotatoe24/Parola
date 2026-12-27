-- Parola schema (spec section 6)

create table public.apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null unique check (url like 'https://%'),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.checks (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  ok boolean not null,
  status_code int,
  response_ms int,
  error text check (error in ('timeout', 'network', 'bad_status')),
  checked_at timestamptz not null default now()
);
create index checks_app_time_idx on public.checks (app_id, checked_at desc);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  started_at timestamptz not null,
  resolved_at timestamptz,
  down_alert_sent_at timestamptz,
  recovery_alert_sent_at timestamptz
);

-- Only one open incident per app
create unique index incidents_one_open_idx
  on public.incidents (app_id) where resolved_at is null;

-- Owner identity lives outside the API-exposed schema, so the policies below
-- need no hard-coded UUID. After signing up, run once:
--   insert into private.owner (user_id) values ('<your auth user id>');
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.owner (
  user_id uuid primary key references auth.users(id) on delete cascade,
  singleton boolean not null default true unique check (singleton)
);

create function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.owner where user_id = (select auth.uid()));
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

alter table public.apps enable row level security;
alter table public.checks enable row level security;
alter table public.incidents enable row level security;

create policy "owner manages apps" on public.apps
  for all to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

create policy "owner reads checks" on public.checks
  for select to authenticated
  using ((select public.is_owner()));

create policy "owner reads incidents" on public.incidents
  for select to authenticated
  using ((select public.is_owner()));
