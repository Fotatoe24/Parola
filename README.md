# Parola

Uptime monitor for my web apps. See `spec.md` for the full spec.

## Layout

| Path | What |
|---|---|
| `supabase/migrations/` | Tables, RLS, cron jobs |
| `supabase/functions/run-checks` | Checker: runs every 5 min, opens/resolves incidents, sends alerts |
| `supabase/functions/daily-summary` | 8:00 AM Manila "still running" message |
| `supabase/functions/_shared` | Rules, alert text, Discord, auth |
| `dashboard/` | Next.js dashboard (login, overview, app detail, settings) |
| `health-endpoint/route.ts` | `/api/health` route to copy into each monitored app |
| `tests/` | Unit tests for the rules and alert text: `node --test tests/rules.test.ts` |

## Setup (Milestone 1 and 2)

1. Create a **new** Supabase project for Parola (not a monitored app's project).
2. Link and push the schema:
   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
3. Function secrets (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically):
   ```sh
   npx supabase secrets set CRON_SECRET=<long random string> DISCORD_WEBHOOK_URL=<webhook url>
   ```
4. Deploy the functions (JWT checks are off; they use the `x-cron-secret` header):
   ```sh
   npx supabase functions deploy run-checks
   npx supabase functions deploy daily-summary
   ```
5. In the SQL editor, give the cron jobs their copy of the secrets via Vault:
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   select vault.create_secret('<same CRON_SECRET>', 'cron_secret');
   ```
6. Add `/api/health` to Integrio (`health-endpoint/route.ts`), deploy, then register it:
   ```sql
   insert into apps (name, url) values ('Integrio PMS', 'https://<integrio-domain>');
   ```
7. In Auth settings, turn off public sign-ups. Create your user, then:
   ```sql
   insert into private.owner (user_id) values ('<your auth user id>');
   ```

## Dashboard (Milestone 3)

Next.js 16 app in `dashboard/`. It only talks to Supabase from the server, using the
publishable key, so every query runs as the signed-in user under RLS. The secret key is
never used here.

1. `npx supabase db push` to add `20261227000200_dashboard.sql` (uptime and chart SQL).
2. Copy `dashboard/.env.example` to `dashboard/.env.local` and fill in the URL and publishable key.
3. Local: `cd dashboard && npm install && npm run dev`, then sign in at http://localhost:3000.
4. Vercel: import the repo, set **Root Directory** to `dashboard`, add the same two env vars.
5. In Supabase Auth > URL Configuration, set the Site URL to the Vercel URL.

Pages: `/` overview, `/apps/[id]` detail (24h / 7d / 30d), `/settings` add/edit/pause/delete.
Status tests: `cd dashboard && npm test`.

## Discord

Alerts post through a channel webhook, so there is no bot to host. In Discord, open the
channel's **Edit Channel > Integrations > Webhooks > New Webhook**, then **Copy Webhook URL**.
Treat the URL like a password: anyone who has it can post to the channel.

### `/status` command

Typing `/status` in the server runs a real check of every app now and replies with the
result. It uses a Discord application whose interactions go to the
`discord-interactions` Edge Function, so there is no always-on bot to host.

1. https://discord.com/developers/applications > **New Application** ("Parola").
2. **Installation**: set Install Link to **None**. **Bot**: turn **Public Bot** off, so only you can add it.
3. **General Information**: copy the **Public Key**, then:
   `npx supabase secrets set DISCORD_PUBLIC_KEY=<public key>`
4. Still on General Information, set **Interactions Endpoint URL** to
   `https://<ref>.supabase.co/functions/v1/discord-interactions` and save. Discord tests it first.
5. **Bot** > **Reset Token**, copy it, and register the command (the token is only needed here):
   `DISCORD_APPLICATION_ID=<app id> DISCORD_BOT_TOKEN=<token> node scripts/register-discord-commands.mjs`
6. Add it to your server: open
   `https://discord.com/oauth2/authorize?client_id=<app id>&scope=applications.commands`

Only server admins can use `/status` by default (Server Settings > Integrations changes that).

## Manual run

```sh
curl -X POST https://<ref>.supabase.co/functions/v1/run-checks -H "x-cron-secret: <secret>"
```
