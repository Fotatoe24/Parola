// Alert text (spec section 7). Times are stored in UTC and shown in Asia/Manila.

const TZ = "Asia/Manila";

export function manilaTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })
    .replace(/\u202f/g, " "); // newer ICU puts a narrow space before AM/PM
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} d`);
  if (hours) parts.push(`${hours} h`);
  if (mins || parts.length === 0) parts.push(`${mins} min`);
  return parts.join(" ");
}

export function downMessage(
  appName: string,
  error: string | null,
  statusCode: number | null,
  startedAt: string,
): string {
  const reason = error === "bad_status" && statusCode != null
    ? `bad_status (${statusCode})`
    : (error ?? "unknown");
  return `Parola: DOWN: ${appName}. ${reason}. Since ${manilaTime(startedAt)}.`;
}

export function recoveredMessage(appName: string, startedAt: string, resolvedAt: string): string {
  const ms = new Date(resolvedAt).getTime() - new Date(startedAt).getTime();
  return `Parola: RECOVERED: ${appName}. Down for ${formatDuration(ms)}.`;
}

export function summaryMessage(up: number, total: number): string {
  return `Parola is running. ${up} of ${total} apps up.`;
}
