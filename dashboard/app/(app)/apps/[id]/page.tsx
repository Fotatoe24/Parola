import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ResponseChart } from "@/components/ResponseChart";
import { StatusBadge } from "@/components/StatusBadge";
import { duration, host, manilaDateTime, relative, uptime } from "@/lib/format";
import { appStatus } from "@/lib/status";
import { requireUser } from "@/lib/supabase";
import { type Incident, type OverviewRow, parseRange, RANGES, type SeriesPoint } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AppDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const range = parseRange((await searchParams).range);

  const { supabase } = await requireUser();
  const [overview, up, series, incidents] = await Promise.all([
    supabase.rpc("app_overview"),
    supabase.rpc("app_uptime", { p_app_id: id }),
    supabase.rpc("response_series", { p_app_id: id, p_range: range }),
    supabase
      .from("incidents")
      .select("id, started_at, resolved_at")
      .eq("app_id", id)
      .order("started_at", { ascending: false })
      .limit(50),
  ]);

  const app = ((overview.data ?? []) as OverviewRow[]).find((a) => a.id === id);
  if (!app) notFound();

  const now = Date.now();
  const status = appStatus(app, now);
  const u = (up.data as { uptime_24h: number | null; uptime_7d: number | null; uptime_30d: number | null }[] | null)?.[0];
  const points = (series.data ?? []) as SeriesPoint[];
  const incidentRows = (incidents.data ?? []) as Incident[];
  const cfg = RANGES[range];

  return (
    <>
      <AutoRefresh seconds={60} />
      <p style={{ margin: "0 0 12px" }}>
        <Link href="/" className="muted" style={{ fontSize: 13 }}>
          ← Overview
        </Link>
      </p>
      <div className="page-head">
        <div>
          <h1>{app.name}</h1>
          <a href={app.url} className="faint" style={{ fontSize: 13 }} target="_blank" rel="noreferrer noopener">
            {host(app.url)}
          </a>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {app.last_checked_at && (
            <span className="faint" style={{ fontSize: 13 }} title={manilaDateTime(app.last_checked_at)}>
              Checked {relative(app.last_checked_at, now)}
            </span>
          )}
          <StatusBadge status={status} />
        </div>
      </div>

      <section className="tiles" aria-label="Uptime">
        {(
          [
            ["Uptime 24 hours", u?.uptime_24h ?? null],
            ["Uptime 7 days", u?.uptime_7d ?? null],
            ["Uptime 30 days", u?.uptime_30d ?? null],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="card">
            <div className="stat-label">{label}</div>
            <div className={`tile-value ${value == null ? "empty" : "num"}`}>{uptime(value)}</div>
          </div>
        ))}
      </section>

      <section className="section card">
        <div className="page-head" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Response time</h2>
          <nav className="segmented" aria-label="Range">
            {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => (
              <Link key={r} href={`?range=${r}`} aria-current={r === range ? "true" : undefined} scroll={false}>
                {r}
              </Link>
            ))}
          </nav>
        </div>
        {points.length === 0 ? (
          <p className="muted empty-state">No data for the last {cfg.label}.</p>
        ) : (
          <ResponseChart
            points={points}
            spanMs={cfg.spanMs}
            bucketMs={cfg.bucketMs}
            endIso={new Date(now).toISOString()}
            rangeLabel={cfg.label}
          />
        )}
      </section>

      <section className="section card">
        <h2>Incidents</h2>
        {incidentRows.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No incidents recorded.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Ended</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {incidentRows.map((i) => (
                  <tr key={i.id}>
                    <td>{manilaDateTime(i.started_at)}</td>
                    <td>{i.resolved_at ? manilaDateTime(i.resolved_at) : <strong>Ongoing</strong>}</td>
                    <td className="num">
                      {duration((i.resolved_at ? Date.parse(i.resolved_at) : now) - Date.parse(i.started_at))}
                      {!i.resolved_at && " so far"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
