// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyDiscordRequest } from "../supabase/functions/_shared/discord.ts";
import { statusReply } from "../supabase/functions/_shared/status.ts";

const toHex = (buf: ArrayBuffer) => Buffer.from(buf).toString("hex");

test("accepts a correctly signed request and rejects tampering", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = toHex(await crypto.subtle.exportKey("raw", pair.publicKey));
  const ts = "1766800000";
  const body = '{"type":1}';
  const sig = toHex(await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(ts + body)));

  assert.equal(await verifyDiscordRequest(pub, sig, ts, body), true);
  assert.equal(await verifyDiscordRequest(pub, sig, ts, '{"type":2}'), false);
  assert.equal(await verifyDiscordRequest(pub, sig, "1766800001", body), false);
  assert.equal(await verifyDiscordRequest(pub, "00".repeat(64), ts, body), false);
  assert.equal(await verifyDiscordRequest(pub, null, ts, body), false);
  assert.equal(await verifyDiscordRequest(pub, "not-hex", ts, body), false);
});

const now = Date.parse("2026-12-27T04:03:00Z"); // 12:03 PM Manila
const recent = "2026-12-27T04:02:30Z";
const row = (over: object) => ({
  name: "App",
  enabled: true,
  open_incident_started_at: null,
  last_checked_at: recent,
  last_ok: true,
  last_response_ms: 806,
  last_error: null,
  uptime_24h: 100,
  ...over,
});

test("status reply lists problems first and counts active apps", () => {
  const text = statusReply(
    [
      row({ name: "DormVision" }),
      row({ name: "Integrio PMS", last_ok: false, last_error: "timeout", open_incident_started_at: "2026-12-27T02:35:00Z", uptime_24h: "97.92" }),
      row({ name: "Old", enabled: false }),
    ],
    now,
  );
  assert.equal(
    text,
    [
      "**Parola status**, checked 12:03 PM",
      "🔴 **Integrio PMS**: Down since 10:35 AM (timeout). 24h uptime 97.92%.",
      "✅ **DormVision**: Up, 806 ms. 24h uptime 100%.",
      "⏸️ **Old**: Paused.",
      "1 of 2 apps up.",
    ].join("\n"),
  );
});

test("status reply handles degraded, unknown, no data and markdown in names", () => {
  const text = statusReply(
    [
      row({ name: "my_app*", last_ok: false, last_error: "bad_status", uptime_24h: null }),
      row({ name: "Stale", last_checked_at: "2026-12-27T03:40:00Z" }),
    ],
    now,
  );
  assert.match(text, /⚠️ \*\*my\\_app\\\*\*\*: Degraded, last check failed \(bad_status\)\. 24h uptime no data\./);
  assert.match(text, /❔ \*\*Stale\*\*: Unknown/);
  assert.match(text, /0 of 2 apps up\./);
});

test("status reply with no apps", () => {
  assert.match(statusReply([], now), /No apps are registered yet/);
});
