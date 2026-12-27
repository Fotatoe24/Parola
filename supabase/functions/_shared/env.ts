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

/** Returns true only when Telegram accepted the message. */
export async function sendTelegram(text: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${required("TELEGRAM_BOT_TOKEN")}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: required("TELEGRAM_CHAT_ID"), text }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const body = await res.json().catch(() => null);
    return res.ok && body?.ok === true;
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
