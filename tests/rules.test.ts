// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyError, classifyResponse, decideIncident } from "../supabase/functions/_shared/rules.ts";
import { downMessage, formatDuration, recoveredMessage, summaryMessage } from "../supabase/functions/_shared/format.ts";

const c = (ok: boolean, t: string) => ({ ok, checked_at: t });

// Simulates a sequence of check outcomes through the incident rules.
function simulate(outcomes: boolean[]) {
  const checks: { ok: boolean; checked_at: string }[] = [];
  const incidents: { started_at: string; resolved_at: string | null }[] = [];
  outcomes.forEach((ok, i) => {
    checks.unshift(c(ok, `t${String(i).padStart(2, "0")}`));
    const open = incidents.find((x) => x.resolved_at === null);
    const action = decideIncident(checks.slice(0, 2), !!open);
    if (action.kind === "open") incidents.push({ started_at: action.started_at, resolved_at: null });
    if (action.kind === "resolve") open!.resolved_at = action.resolved_at;
  });
  return incidents;
}

test("fail once, then succeed: no incident", () => {
  assert.deepEqual(simulate([true, false, true]), []);
});

test("fail twice: one incident starting at the first failure", () => {
  assert.deepEqual(simulate([true, false, false]), [{ started_at: "t01", resolved_at: null }]);
});

test("fail ten times: still one incident", () => {
  assert.equal(simulate(Array(10).fill(false)).length, 1);
});

test("recover for two checks: resolved at the first success", () => {
  assert.deepEqual(simulate([false, false, false, true, true]), [
    { started_at: "t00", resolved_at: "t03" },
  ]);
});

test("one success between failures does not resolve", () => {
  const inc = simulate([false, false, true, false, true, true]);
  assert.deepEqual(inc, [{ started_at: "t00", resolved_at: "t04" }]);
});

test("only HTTP 200 is a success", () => {
  assert.equal(classifyResponse(200, 120).ok, true);
  for (const s of [201, 204, 301, 302, 307, 401, 500, 503]) {
    const r = classifyResponse(s, 50);
    assert.equal(r.ok, false);
    assert.equal(r.error, "bad_status");
  }
});

test("timeouts and network errors are categorized", () => {
  assert.equal(classifyError(new DOMException("t", "TimeoutError"), 10000).error, "timeout");
  assert.equal(classifyError(new TypeError("dns"), 30).error, "network");
});

test("alert text matches the spec", () => {
  // 02:35 UTC = 10:35 AM Manila
  assert.equal(
    downMessage("Integrio PMS", "bad_status", 503, "2026-12-27T02:35:00Z"),
    "Parola: DOWN: Integrio PMS. bad_status (503). Since 10:35 AM.",
  );
  assert.equal(
    recoveredMessage("Integrio PMS", "2026-12-27T02:35:00Z", "2026-12-27T02:50:00Z"),
    "Parola: RECOVERED: Integrio PMS. Down for 15 min.",
  );
  assert.equal(summaryMessage(2, 2), "Parola is running. 2 of 2 apps up.");
  assert.equal(downMessage("X", "timeout", null, "2026-12-27T02:35:00Z"), "Parola: DOWN: X. timeout. Since 10:35 AM.");
  assert.equal(formatDuration(125 * 60000), "2 h 5 min");
});
