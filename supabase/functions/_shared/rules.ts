// Pure logic: no I/O, so it can be unit tested (see tests/).

export type CheckError = "timeout" | "network" | "bad_status";

export interface CheckResult {
  ok: boolean;
  status_code: number | null;
  response_ms: number;
  error: CheckError | null;
}

export interface RecentCheck {
  ok: boolean;
  checked_at: string;
}

export type IncidentAction =
  | { kind: "none" }
  | { kind: "open"; started_at: string }
  | { kind: "resolve"; resolved_at: string };

/**
 * Spec 5, incident rules. `recent` is newest first (at most 2 needed).
 * - 2 failures in a row, no open incident -> open, starting at the first failure
 * - 2 successes in a row, incident open   -> resolve, ending at the first success
 */
export function decideIncident(
  recent: RecentCheck[],
  hasOpenIncident: boolean,
): IncidentAction {
  if (recent.length < 2) return { kind: "none" };
  const [latest, previous] = recent;
  if (!hasOpenIncident && !latest.ok && !previous.ok) {
    return { kind: "open", started_at: previous.checked_at };
  }
  if (hasOpenIncident && latest.ok && previous.ok) {
    return { kind: "resolve", resolved_at: previous.checked_at };
  }
  return { kind: "none" };
}

/** Spec 5, check rules: classify the outcome of one fetch. */
export function classifyResponse(status: number, elapsedMs: number): CheckResult {
  const ok = status === 200;
  return {
    ok,
    status_code: status,
    response_ms: Math.round(elapsedMs),
    error: ok ? null : "bad_status",
  };
}

export function classifyError(err: unknown, elapsedMs: number): CheckResult {
  const name = err instanceof Error ? err.name : "";
  return {
    ok: false,
    status_code: null,
    response_ms: Math.round(elapsedMs),
    error: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network",
  };
}
