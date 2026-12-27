import { test } from "node:test";
import assert from "node:assert/strict";
import { appStatus, STATUS_RANK } from "./status.ts";

const now = Date.parse("2026-12-27T03:00:00Z");
const minsAgo = (m: number) => new Date(now - m * 60000).toISOString();
const base = { enabled: true, open_incident_started_at: null, last_checked_at: minsAgo(2), last_ok: true };

test("up when the latest check succeeded", () => {
  assert.equal(appStatus(base, now), "up");
});

test("degraded when the latest check failed with no incident", () => {
  assert.equal(appStatus({ ...base, last_ok: false }, now), "degraded");
});

test("down when an incident is open", () => {
  assert.equal(appStatus({ ...base, last_ok: false, open_incident_started_at: minsAgo(10) }, now), "down");
});

test("unknown when no check in 15 minutes, even with an open incident", () => {
  assert.equal(appStatus({ ...base, last_checked_at: minsAgo(16) }, now), "unknown");
  assert.equal(appStatus({ ...base, last_checked_at: minsAgo(16), open_incident_started_at: minsAgo(30) }, now), "unknown");
  assert.equal(appStatus({ ...base, last_checked_at: null, last_ok: null }, now), "unknown");
});

test("paused wins over everything", () => {
  assert.equal(appStatus({ ...base, enabled: false, open_incident_started_at: minsAgo(5) }, now), "paused");
});

test("down apps sort first", () => {
  const sorted = (["up", "paused", "down", "unknown", "degraded"] as const)
    .slice()
    .sort((a, b) => STATUS_RANK[a] - STATUS_RANK[b]);
  assert.deepEqual(sorted, ["down", "degraded", "unknown", "up", "paused"]);
});
