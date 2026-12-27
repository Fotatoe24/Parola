// Spec 8: app status, evaluated in order Paused, Unknown, Down, Degraded, Up.

export type Status = "paused" | "unknown" | "down" | "degraded" | "up";

export const UNKNOWN_AFTER_MS = 15 * 60 * 1000;

export interface StatusInput {
  enabled: boolean;
  open_incident_started_at: string | null;
  last_checked_at: string | null;
  last_ok: boolean | null;
}

export function appStatus(a: StatusInput, now: number): Status {
  if (!a.enabled) return "paused";
  if (!a.last_checked_at || now - Date.parse(a.last_checked_at) > UNKNOWN_AFTER_MS) return "unknown";
  if (a.open_incident_started_at) return "down";
  if (a.last_ok === false) return "degraded";
  return "up";
}

/** Display order on the overview: problems first. */
export const STATUS_RANK: Record<Status, number> = {
  down: 0,
  degraded: 1,
  unknown: 2,
  up: 3,
  paused: 4,
};

export const STATUS_LABEL: Record<Status, string> = {
  down: "Down",
  degraded: "Degraded",
  unknown: "Unknown",
  up: "Up",
  paused: "Paused",
};
