-- Read functions for the dashboard (spec section 8).
-- All are SECURITY INVOKER, so Row Level Security still applies: only the owner gets rows.

-- Overview: one row per app with its latest check, open incident and 24h uptime
create function public.app_overview()
returns table (
  id uuid,
  name text,
  url text,
  enabled boolean,
  open_incident_started_at timestamptz,
  last_checked_at timestamptz,
  last_ok boolean,
  last_response_ms int,
  last_error text,
  uptime_24h numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.id, a.name, a.url, a.enabled,
    (select i.started_at from public.incidents i
      where i.app_id = a.id and i.resolved_at is null),
    l.checked_at, l.ok, l.response_ms, l.error,
    (select round(100.0 * count(*) filter (where c.ok) / nullif(count(*), 0), 2)
       from public.checks c
      where c.app_id = a.id and c.checked_at > now() - interval '24 hours')
  from public.apps a
  left join lateral (
    select c.checked_at, c.ok, c.response_ms, c.error
      from public.checks c
     where c.app_id = a.id
     order by c.checked_at desc
     limit 1
  ) l on true
  order by a.name;
$$;

-- Detail: uptime for 24h, 7d and 30d (null = no data)
create function public.app_uptime(p_app_id uuid)
returns table (uptime_24h numeric, uptime_7d numeric, uptime_30d numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    round(100.0 * count(*) filter (where ok and checked_at > now() - interval '24 hours')
          / nullif(count(*) filter (where checked_at > now() - interval '24 hours'), 0), 2),
    round(100.0 * count(*) filter (where ok and checked_at > now() - interval '7 days')
          / nullif(count(*) filter (where checked_at > now() - interval '7 days'), 0), 2),
    round(100.0 * count(*) filter (where ok)
          / nullif(count(*), 0), 2)
  from public.checks
  where app_id = p_app_id and checked_at > now() - interval '30 days';
$$;

-- Detail: response times, bucketed so each range stays a readable number of points.
-- 24h: 5-minute buckets (one check each); 7d: hourly; 30d: 6-hourly.
-- avg_ms only averages successful checks, so timeouts don't distort the line.
create function public.response_series(p_app_id uuid, p_range text)
returns table (bucket_start timestamptz, avg_ms int, total int, failed int, top_error text)
language sql
stable
security invoker
set search_path = ''
as $$
  with p as (
    select
      case p_range when '7d' then interval '7 days' when '30d' then interval '30 days'
                   else interval '24 hours' end as span,
      case p_range when '7d' then interval '1 hour' when '30d' then interval '6 hours'
                   else interval '5 minutes' end as bucket
  )
  select
    date_bin(p.bucket, c.checked_at, timestamptz '2000-01-01 00:00:00+00'),
    round(avg(c.response_ms) filter (where c.ok))::int,
    count(*)::int,
    (count(*) filter (where not c.ok))::int,
    mode() within group (order by c.error) filter (where not c.ok)
  from public.checks c, p
  where c.app_id = p_app_id and c.checked_at > now() - p.span
  group by 1
  order by 1;
$$;

revoke all on function public.app_overview() from public, anon;
revoke all on function public.app_uptime(uuid) from public, anon;
revoke all on function public.response_series(uuid, text) from public, anon;
grant execute on function public.app_overview() to authenticated;
grant execute on function public.app_uptime(uuid) to authenticated;
grant execute on function public.response_series(uuid, text) to authenticated;
