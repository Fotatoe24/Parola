// Spec section 5: one run of the checker.
import { adminClient, hasValidSecret, json, sendTelegram } from "../_shared/env.ts";
import {
  type CheckResult,
  classifyError,
  classifyResponse,
  decideIncident,
} from "../_shared/rules.ts";
import { downMessage, recoveredMessage } from "../_shared/format.ts";

const TIMEOUT_MS = 10_000;

interface App {
  id: string;
  name: string;
  url: string;
}

async function checkApp(app: App): Promise<CheckResult> {
  const healthUrl = new URL("/api/health", app.url).toString();
  const start = performance.now();
  try {
    const res = await fetch(healthUrl, {
      redirect: "manual", // a login-page redirect must not count as healthy
      headers: { "Cache-Control": "no-cache", "User-Agent": "Parola/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const elapsed = performance.now() - start;
    await res.body?.cancel().catch(() => {});
    return classifyResponse(res.status, elapsed);
  } catch (err) {
    return classifyError(err, performance.now() - start);
  }
}

Deno.serve(async (req) => {
  // 1. Reject without the secret
  if (!hasValidSecret(req)) return json({ error: "unauthorized" }, 401);

  const db = adminClient();

  // 2. Load enabled apps
  const { data: apps, error: appsErr } = await db
    .from("apps")
    .select("id, name, url")
    .eq("enabled", true);
  if (appsErr) return json({ error: "load_apps_failed" }, 500);

  // 3. Check in parallel; checkApp never throws, so one failure can't stop others
  const results = await Promise.all((apps as App[]).map(checkApp));

  // 4. One checks row per app
  if (results.length > 0) {
    const rows = results.map((r, i) => ({ app_id: apps![i].id, ...r }));
    const { error } = await db.from("checks").insert(rows);
    if (error) return json({ error: "save_checks_failed" }, 500);
  }

  // 5. Open or resolve incidents
  const { data: open } = await db
    .from("incidents")
    .select("id, app_id")
    .is("resolved_at", null);
  const openByApp = new Map((open ?? []).map((i) => [i.app_id as string, i.id as string]));

  await Promise.all((apps as App[]).map(async (app) => {
    const { data: recent } = await db
      .from("checks")
      .select("ok, checked_at")
      .eq("app_id", app.id)
      .order("checked_at", { ascending: false })
      .limit(2);
    const action = decideIncident(recent ?? [], openByApp.has(app.id));
    if (action.kind === "open") {
      // The partial unique index rejects a duplicate if two runs overlap; that's fine.
      await db.from("incidents").insert({ app_id: app.id, started_at: action.started_at });
    } else if (action.kind === "resolve") {
      await db
        .from("incidents")
        .update({ resolved_at: action.resolved_at })
        .eq("id", openByApp.get(app.id)!)
        .is("resolved_at", null);
    }
  }));

  // 6. Send unsent alerts (also retries ones that failed on earlier runs)
  const alerts = await sendPendingAlerts(db);

  return json({ checked: results.length, alerts });
});

async function sendPendingAlerts(db: ReturnType<typeof adminClient>) {
  const { data: pending } = await db
    .from("incidents")
    .select("id, app_id, started_at, resolved_at, down_alert_sent_at, recovery_alert_sent_at, apps(name)")
    .or("down_alert_sent_at.is.null,and(resolved_at.not.is.null,recovery_alert_sent_at.is.null)")
    .order("started_at", { ascending: true });

  let sent = 0;
  let failed = 0;

  for (const inc of pending ?? []) {
    const appName = (inc.apps as unknown as { name: string } | null)?.name ?? "Unknown app";
    let downSent = inc.down_alert_sent_at != null;

    if (!downSent) {
      // Reason comes from the first failing check of the incident
      const { data: first } = await db
        .from("checks")
        .select("error, status_code")
        .eq("app_id", inc.app_id)
        .gte("checked_at", inc.started_at)
        .eq("ok", false)
        .order("checked_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const text = downMessage(appName, first?.error ?? null, first?.status_code ?? null, inc.started_at);
      if (await sendTelegram(text)) {
        await db.from("incidents").update({ down_alert_sent_at: new Date().toISOString() }).eq("id", inc.id);
        downSent = true;
        sent++;
      } else {
        failed++;
      }
    }

    // Never send a recovery before its down alert
    if (downSent && inc.resolved_at && !inc.recovery_alert_sent_at) {
      if (await sendTelegram(recoveredMessage(appName, inc.started_at, inc.resolved_at))) {
        await db.from("incidents").update({ recovery_alert_sent_at: new Date().toISOString() }).eq("id", inc.id);
        sent++;
      } else {
        failed++;
      }
    }
  }
  return { sent, failed };
}
