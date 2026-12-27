// Discord slash commands. Set this function's URL as the application's
// "Interactions Endpoint URL" in the Discord Developer Portal.
//
// /status runs a real check of every enabled app (same code as the cron job, so
// results are saved and the incident rules apply), then replies with the result.
import { adminClient, json } from "../_shared/env.ts";
import { runChecks } from "../_shared/checker.ts";
import { EPHEMERAL, InteractionType, ResponseType, verifyDiscordRequest } from "../_shared/discord.ts";
import { type OverviewRow, statusReply } from "../_shared/status.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

async function editReply(applicationId: string, token: string, content: string) {
  await fetch(`https://discord.com/api/v10/webhooks/${applicationId}/${token}/messages/@original`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {});
}

async function checkAndReply(applicationId: string, token: string) {
  let content: string;
  try {
    const db = adminClient();
    await runChecks(db);
    const { data, error } = await db.rpc("app_overview");
    if (error) throw error;
    content = statusReply((data ?? []) as OverviewRow[], Date.now());
  } catch {
    content = "Parola couldn't run the check right now. Try again in a minute.";
  }
  await editReply(applicationId, token, content);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const publicKey = Deno.env.get("DISCORD_PUBLIC_KEY");
  if (!publicKey) return json({ error: "not_configured" }, 503);

  const body = await req.text();
  const valid = await verifyDiscordRequest(
    publicKey,
    req.headers.get("x-signature-ed25519"),
    req.headers.get("x-signature-timestamp"),
    body,
  );
  if (!valid) return new Response("invalid request signature", { status: 401 });

  const interaction = JSON.parse(body);

  if (interaction.type === InteractionType.PING) {
    return json({ type: ResponseType.PONG });
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "status") {
    // Checks take up to 10 s; Discord needs an answer within 3 s. Acknowledge now
    // ("Parola is thinking..."), then edit the reply when the checks finish.
    EdgeRuntime.waitUntil(checkAndReply(interaction.application_id, interaction.token));
    return json({ type: ResponseType.DEFERRED_CHANNEL_MESSAGE });
  }

  return json({
    type: ResponseType.CHANNEL_MESSAGE,
    data: { content: "Unknown command.", flags: EPHEMERAL },
  });
});
