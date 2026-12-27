// Spec section 7: daily "still alive" message at 8:00 AM Manila.
// If this message doesn't arrive, the monitor itself needs attention.
import { adminClient, hasValidSecret, json, sendTelegram } from "../_shared/env.ts";
import { summaryMessage } from "../_shared/format.ts";

const UNKNOWN_AFTER_MS = 15 * 60 * 1000;

Deno.serve(async (req) => {
  if (!hasValidSecret(req)) return json({ error: "unauthorized" }, 401);

  const db = adminClient();
  const { data: apps, error } = await db.from("apps").select("id").eq("enabled", true);
  if (error) return json({ error: "load_apps_failed" }, 500);

  const { data: open } = await db.from("incidents").select("app_id").is("resolved_at", null);
  const down = new Set((open ?? []).map((i) => i.app_id));

  // "Up" matches the dashboard: recent check, no open incident, latest check ok
  let up = 0;
  for (const app of apps ?? []) {
    if (down.has(app.id)) continue;
    const { data: latest } = await db
      .from("checks")
      .select("ok, checked_at")
      .eq("app_id", app.id)
      .order("checked_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest?.ok && Date.now() - new Date(latest.checked_at).getTime() <= UNKNOWN_AFTER_MS) up++;
  }

  const delivered = await sendTelegram(summaryMessage(up, apps?.length ?? 0));
  return json({ delivered }, delivered ? 200 : 502);
});
