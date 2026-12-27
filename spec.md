# Parola: Specification

- **Status:** Draft v1
- **Date:** 2026-12-27

## 1. Purpose

Parola (Filipino for "lighthouse") is a single app that checks whether my web apps are working, alerts me when one goes down, and shows its recent history.

### Goals

- Detect an outage within about 10 minutes.
- Send one alert when an app goes down and one when it recovers.
- Show current status, uptime and response times for every app in one place.
- Add a new app from the dashboard, without changing code.

### Out of scope for v1

- Multiple users, teams or a public status page
- Error log collection and Vercel deployment status
- SSL expiry checks
- Automatic restarts or fixes
- Checks from several regions

## 2. Apps to monitor

| App | Hosting | Health check dependency | Priority |
|---|---|---|---|
| Integrio PMS | Vercel | Its main database | 1 |
| DormVision | To confirm | Supabase | 2 |

## 3. Architecture

```
Supabase Cron (every 5 min)
        |
        v
Edge Function: run-checks ----> GET /api/health on each app
        |
        +----> Postgres: apps, checks, incidents
        |
        +----> Telegram bot

Next.js dashboard ----> Postgres (signed-in owner only)
```

| Part | Choice | Reason |
|---|---|---|
| Scheduler | Supabase Cron | Runs separately from Vercel |
| Checker | Supabase Edge Function (TypeScript) | Keeps working if Vercel is down |
| Database | Supabase Postgres, in its own project | Not affected by a problem in a monitored app's project |
| Dashboard | Next.js on Vercel | Familiar stack; alerts do not depend on it |
| Alerts | Telegram bot | Reaches my phone |

**Known limit:** an outage of Supabase itself can stop the monitor. The daily summary (section 7) helps reveal this: if it does not arrive, the monitor needs attention.

## 4. Health endpoint

Each monitored app exposes `GET /api/health`.

| Condition | Status | Body |
|---|---|---|
| App and database work | 200 | `{"status":"ok"}` |
| Database read fails or takes over 5 seconds | 503 | `{"status":"error"}` |

Requirements:

- Perform one small, read-only database request.
- Never cache: send `Cache-Control: no-store` and force dynamic rendering.
- Never return error messages, stack traces, versions, keys or customer data.
- Work without a login.

## 5. Checker

### Each run

1. Reject the request if its secret header is missing or wrong.
2. Load all enabled apps.
3. Check them in parallel. One failure must not stop the others.
4. Save one `checks` row per app.
5. Open or resolve incidents.
6. Send any alerts that have not been sent.

### Check rules

- Timeout: 10 seconds.
- Success: HTTP 200 only.
- Failure: any other status, a redirect, a timeout or a network error. Redirects are not followed, so a login page cannot count as healthy.
- `response_ms` is the time until the response arrives, or until the check fails.
- `error` holds a short category: `timeout`, `network` or `bad_status`.

### Incident rules

| Situation | Action |
|---|---|
| 1 failure | Record it only |
| 2 failures in a row, no open incident | Open an incident, starting at the first failure |
| More failures | Nothing; the incident stays open |
| 2 successes in a row, incident open | Resolve it, ending at the first success |

## 6. Data model

```sql
create table apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null unique check (url like 'https://%'),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table checks (
  id bigint generated always as identity primary key,
  app_id uuid not null references apps(id) on delete cascade,
  ok boolean not null,
  status_code int,
  response_ms int,
  error text,
  checked_at timestamptz not null default now()
);
create index checks_app_time_idx on checks (app_id, checked_at desc);

create table incidents (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references apps(id) on delete cascade,
  started_at timestamptz not null,
  resolved_at timestamptz,
  down_alert_sent_at timestamptz,
  recovery_alert_sent_at timestamptz
);

-- Only one open incident per app
create unique index incidents_one_open_idx
  on incidents (app_id) where resolved_at is null;

alter table apps enable row level security;
alter table checks enable row level security;
alter table incidents enable row level security;

-- Replace OWNER_USER_ID with the owner's auth user ID
create policy "owner manages apps" on apps
  for all to authenticated
  using (auth.uid() = 'OWNER_USER_ID'::uuid)
  with check (auth.uid() = 'OWNER_USER_ID'::uuid);

create policy "owner reads checks" on checks
  for select to authenticated
  using (auth.uid() = 'OWNER_USER_ID'::uuid);

create policy "owner reads incidents" on incidents
  for select to authenticated
  using (auth.uid() = 'OWNER_USER_ID'::uuid);
```

**Retention:** a daily job deletes checks older than 30 days. Incidents are kept.

**Volume:** one app produces 288 checks a day, or about 8,640 rows over 30 days.

## 7. Alerts

| Event | Message |
|---|---|
| Down | `Parola: DOWN: Integrio PMS. bad_status (503). Since 10:35 AM.` |
| Recovered | `Parola: RECOVERED: Integrio PMS. Down for 15 min.` |
| Daily summary, 8:00 AM | `Parola is running. 2 of 2 apps up.` |

- Times are shown in Asia/Manila and stored in UTC.
- An alert is marked as sent only after Telegram accepts it. Unsent alerts are retried on the next run.

## 8. Dashboard

### Overview (`/`)

- One card per app: name, status, last check, latest response time and 24-hour uptime.
- Apps that are down appear first.

| Status | Condition |
|---|---|
| Down | An incident is open |
| Unknown | No check in the last 15 minutes |
| Degraded | The latest check failed, no incident yet |
| Up | The latest check succeeded |
| Paused | The app is disabled |

Evaluate in this order: Paused, Unknown, Down, Degraded, Up.

### App detail (`/apps/[id]`)

- Uptime for 24 hours, 7 days and 30 days
- Response time chart
- Incident history with start, end and duration

Uptime = successful checks / total checks in the period. Calculate it in SQL. Show "No data" when there are no checks.

### Settings (`/settings`)

- Add, edit, pause and delete apps.
- Deleting asks for confirmation, because it also deletes the app's history.

## 9. Security

- Dashboard requires login. Public sign-ups are disabled.
- Row Level Security is on for every table.
- The Supabase secret key is used only in Edge Functions, never in the browser.
- The Telegram token, chat ID and cron secret are stored as Supabase secrets.
- The cron job reads its copy of the cron secret from Supabase Vault, not from plain SQL.
- `.env` files are never committed.

| Secret | Used by |
|---|---|
| `CRON_SECRET` | Cron job, Edge Functions |
| `TELEGRAM_BOT_TOKEN` | Edge Functions |
| `TELEGRAM_CHAT_ID` | Edge Functions |

## 10. Build plan

### Milestone 1: Checks

- [ ] Add `/api/health` to Integrio
- [ ] Create the Supabase project and tables
- [ ] Build `run-checks` and schedule it

**Done when:** a new row appears for Integrio every 5 minutes for 24 hours.

### Milestone 2: Alerts

- [ ] Add incident rules
- [ ] Add Telegram alerts and retries
- [ ] Add the daily summary

**Done when:** all alert tests in section 11 pass.

### Milestone 3: Dashboard

- [ ] Login and overview
- [ ] App detail
- [ ] Settings

**Done when:** I can add an app and see its first result without touching code.

### Milestone 4: Rollout

- [ ] Add `/api/health` to DormVision and register it
- [ ] Add the 30-day cleanup job

**Done when:** every app in section 2 is monitored.

## 11. Acceptance tests

Use a test endpoint that can be switched between healthy and failing.

| Test | Expected result |
|---|---|
| Fail once, then succeed | No incident, no alert |
| Fail twice | One incident, one down alert |
| Fail ten times | Still one incident and one down alert |
| Recover for two checks | Incident resolved, one recovery alert |
| Respond after 15 seconds | Recorded as `timeout` |
| Redirect to a login page | Recorded as a failure |
| One app times out | Other apps are still checked and saved |
| Telegram call fails once | Alert is sent on the next run |
| Call the checker without the secret | Rejected, no checks run |
| Read tables while signed out | No rows returned |
| Stop the cron job for 15 minutes | Dashboard shows Unknown |

## 12. Open questions

1. Where is DormVision hosted, and what is its production URL?
2. Is Telegram the right channel, or is Discord better?

## 13. Later ideas

- SSL expiry warnings
- Vercel deployment status
- Error log collection
- Public status page for Integrio subscribers
