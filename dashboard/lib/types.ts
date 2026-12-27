export interface OverviewRow {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  open_incident_started_at: string | null;
  last_checked_at: string | null;
  last_ok: boolean | null;
  last_response_ms: number | null;
  last_error: string | null;
  uptime_24h: number | string | null;
}

export interface SeriesPoint {
  bucket_start: string;
  avg_ms: number | null;
  total: number;
  failed: number;
  top_error: string | null;
}

export interface Incident {
  id: string;
  started_at: string;
  resolved_at: string | null;
}

export type Range = "24h" | "7d" | "30d";

export const RANGES: Record<Range, { label: string; spanMs: number; bucketMs: number }> = {
  "24h": { label: "24 hours", spanMs: 24 * 3600e3, bucketMs: 5 * 60e3 },
  "7d": { label: "7 days", spanMs: 7 * 24 * 3600e3, bucketMs: 3600e3 },
  "30d": { label: "30 days", spanMs: 30 * 24 * 3600e3, bucketMs: 6 * 3600e3 },
};

export function parseRange(v: string | string[] | undefined): Range {
  return v === "7d" || v === "30d" ? v : "24h";
}
