// Spec section 5: one run of the checker, called by the 5-minute cron job.
import { adminClient, hasValidSecret, json } from "../_shared/env.ts";
import { runChecks } from "../_shared/checker.ts";

Deno.serve(async (req) => {
  // 1. Reject without the secret
  if (!hasValidSecret(req)) return json({ error: "unauthorized" }, 401);

  try {
    return json(await runChecks(adminClient()));
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "run_failed" }, 500);
  }
});
