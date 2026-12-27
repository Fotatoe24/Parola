// Times are stored in UTC and shown in Asia/Manila (spec 7).
export const TZ = "Asia/Manila";

const clean = (s: string) => s.replace(/\u202f/g, " ");

export function manilaTime(iso: string): string {
  return clean(new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }));
}

export function manilaDateTime(iso: string): string {
  return clean(
    new Date(iso).toLocaleString("en-US", {
      timeZone: TZ,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
  );
}

export function relative(iso: string, now: number): string {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export function duration(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d} d`);
  if (h) parts.push(`${h} h`);
  if (m || parts.length === 0) parts.push(`${m} min`);
  return parts.join(" ");
}

export function uptime(value: number | string | null): string {
  if (value == null) return "No data";
  const n = Number(value);
  return `${n === 100 ? "100" : n.toFixed(2)}%`;
}

export function host(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
