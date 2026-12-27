-- Scheduled jobs (spec sections 3, 6 and 7).
-- The cron jobs read the project URL and cron secret from Supabase Vault at run
-- time. Create those two secrets once, by hand (never commit them):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the CRON_SECRET function secret>', 'cron_secret');

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create function private.call_function(fn text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/' || fn,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$;

-- Every 5 minutes
select cron.schedule('parola-run-checks', '*/5 * * * *',
  $$ select private.call_function('run-checks'); $$);

-- 8:00 AM Asia/Manila = 00:00 UTC
select cron.schedule('parola-daily-summary', '0 0 * * *',
  $$ select private.call_function('daily-summary'); $$);

-- Retention: keep 30 days of checks; incidents are kept forever
select cron.schedule('parola-cleanup', '30 0 * * *',
  $$ delete from public.checks where checked_at < now() - interval '30 days'; $$);
