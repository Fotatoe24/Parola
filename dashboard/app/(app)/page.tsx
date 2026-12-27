import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusBadge } from "@/components/StatusBadge";
import { host, manilaDateTime, manilaTime, relative, uptime } from "@/lib/format";
import { appStatus, STATUS_RANK } from "@/lib/status";
import { requireUser } from "@/lib/supabase";
import type { OverviewRow } from "@/lib/types";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("app_overview");
  const now = Date.now();

  if (error) {
    return (
      <div className="card empty-state">
        <h1>Couldn&apos;t load apps</h1>
        <p className="muted">Supabase returned an error. Try again in a minute.</p>
      </div>
    );
  }

  const apps = ((data ?? []) as OverviewRow[])
    .map((a) => ({ ...a, status: appStatus(a, now) }))
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.name.localeCompare(b.name));

  const active = apps.filter((a) => a.status !== "paused");
  const up = active.filter((a) => a.status === "up").length;

  return (
    <>
      <AutoRefresh seconds={60} />
      <div className="page-head">
        <h1>Overview</h1>
        {apps.length > 0 && (
          <span className="muted">
            {up} of {active.length} apps up
          </span>
        )}
      </div>

      {apps.length === 0 ? (
        <div className="card empty-state">
          <h2>No apps yet</h2>
          <p className="muted">Add the first app to monitor in Settings.</p>
          <Link href="/settings" className="btn btn-primary" style={{ display: "inline-block", textDecoration: "none" }}>
            Add an app
          </Link>
        </div>
      ) : (
        <div className="grid">
          {apps.map((a) => (
            <Link key={a.id} href={`/apps/${a.id}`} className={`card status-${a.status}`}>
              <div className="card-head">
                <div>
                  <div className="card-title">{a.name}</div>
                  <div className="card-sub">{host(a.url)}</div>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <div className="stats">
                <div>
                  <div className="stat-label">Last check</div>
                  <div className="stat-value" title={a.last_checked_at ? manilaDateTime(a.last_checked_at) : undefined}>
                    {a.last_checked_at ? relative(a.last_checked_at, now) : "Never"}
                  </div>
                </div>
                <div>
                  <div className="stat-label">Response</div>
                  <div className="stat-value num">
                    {a.last_response_ms != null ? `${a.last_response_ms} ms` : "—"}
                  </div>
                </div>
                <div>
                  <div className="stat-label">Uptime 24h</div>
                  <div className={`stat-value ${a.uptime_24h == null ? "faint" : "num"}`}>{uptime(a.uptime_24h)}</div>
                </div>
              </div>
              <StatusNote app={a} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function StatusNote({ app }: { app: OverviewRow & { status: string } }) {
  if (app.status === "down" && app.open_incident_started_at) {
    return <div className="card-note">Down since {manilaTime(app.open_incident_started_at)}</div>;
  }
  if (app.status === "degraded" && app.last_error) {
    return <div className="card-note">Last check failed: {app.last_error}</div>;
  }
  if (app.status === "unknown") {
    return (
      <div className="card-note">
        {app.last_checked_at ? "No check in the last 15 minutes. Is the monitor running?" : "Waiting for the first check (every 5 minutes)."}
      </div>
    );
  }
  return null;
}
