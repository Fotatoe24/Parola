// Spec 8 status rules (same as dashboard/lib/status.ts) and the Discord /status reply.
import { manilaTime } from "./format.ts";

export type Status = "paused" | "unknown" | "down" | "degraded" | "up";

const UNKNOWN_AFTER_MS = 15 * 60 * 1000;

export interface OverviewRow {
  name: string;
  enabled: boolean;
  open_incident_started_at: string | null;
  last_checked_at: string | null;
  last_ok: boolean | null;
  last_response_ms: number | null;
  last_error: string | null;
  uptime_24h: number | string | null;
}

/** Evaluated in order Paused, Unknown, Down, Degraded, Up. */
export function appStatus(a: OverviewRow, now: number): Status {
  if (!a.enabled) return "paused";
  if (!a.last_checked_at || now - Date.parse(a.last_checked_at) > UNKNOWN_AFTER_MS) return "unknown";
  if (a.open_incident_started_at) return "down";
  if (a.last_ok === false) return "degraded";
  return "up";
}

const RANK: Record<Status, number> = { down: 0, degraded: 1, unknown: 2, up: 3, paused: 4 };

function uptime(v: number | string | null): string {
  if (v == null) return "no data";
  const n = Number(v);
  return `${n === 100 ? "100" : n.toFixed(2)}%`;
}

/** Discord markdown would otherwise style names like *this*. Pings are blocked by allowed_mentions. */
function escapeName(name: string): string {
  return name.replace(/([\\*_~`|>])/g, "\\$1");
}

function line(a: OverviewRow, s: Status): string {
  const name = `**${escapeName(a.name)}**`;
  const up24 = `24h uptime ${uptime(a.uptime_24h)}`;
  switch (s) {
    case "up":
      return `✅ ${name}: Up, ${a.last_response_ms ?? "?"} ms. ${up24}.`;
    case "degraded":
      return `⚠️ ${name}: Degraded, last check failed (${a.last_error ?? "unknown"}). ${up24}.`;
    case "down":
      return `🔴 ${name}: Down since ${manilaTime(a.open_incident_started_at!)} (${a.last_error ?? "unknown"}). ${up24}.`;
    case "unknown":
      return `❔ ${name}: Unknown, no check in the last 15 minutes.`;
    case "paused":
      return `⏸️ ${name}: Paused.`;
  }
}

export function statusReply(rows: OverviewRow[], now: number): string {
  if (rows.length === 0) return "**Parola status**\nNo apps are registered yet. Add one in the dashboard's Settings.";
  const withStatus = rows
    .map((a) => ({ a, s: appStatus(a, now) }))
    .sort((x, y) => RANK[x.s] - RANK[y.s] || x.a.name.localeCompare(y.a.name));
  const active = withStatus.filter((x) => x.s !== "paused");
  const up = active.filter((x) => x.s === "up").length;
  return [
    `**Parola status**, checked ${manilaTime(new Date(now).toISOString())}`,
    ...withStatus.map((x) => line(x.a, x.s)),
    `${up} of ${active.length} apps up.`,
  ].join("\n");
}
