import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}

/** Server-side client with the secret key. Bypasses RLS; never ship to a browser. */
export function adminClient(): SupabaseClient {
  return createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Constant-time comparison of the x-cron-secret header with CRON_SECRET. */
export function hasValidSecret(req: Request): boolean {
  const expected = Deno.env.get("CRON_SECRET");
  const given = req.headers.get("x-cron-secret");
  if (!expected || !given) return false;
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(given);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Posts to the Discord channel webhook. Returns true only when Discord accepted
 * the message (`wait=true` makes it reply 200 with the created message), so a
 * rate limit (429) or outage leaves the alert unsent for the next run to retry.
 */
export async function sendAlert(text: string): Promise<boolean> {
  try {
    const url = new URL(required("DISCORD_WEBHOOK_URL"));
    url.searchParams.set("wait", "true");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: text,
        username: "Parola",
        avatar_url: "https://parola-rho.vercel.app/parola-icon-512.png",
        allowed_mentions: { parse: [] }, // app names must never ping anyone
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel().catch(() => {});
    return res.ok;
  } catch {
    return false;
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
