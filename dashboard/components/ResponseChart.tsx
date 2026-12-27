"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SeriesPoint } from "@/lib/types";

const TZ = "Asia/Manila";
const MANILA_OFFSET_MS = 8 * 3600e3; // UTC+8, no DST
const HEIGHT = 220;
const M = { top: 12, right: 12, bottom: 40, left: 52 }; // bottom holds the failure lane + x labels
const LANE_H = 8;

interface Props {
  points: SeriesPoint[];
  spanMs: number;
  bucketMs: number;
  endIso: string; // server "now", so server and client render the same domain
  rangeLabel: string;
}

const fmt = (iso: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString("en-US", { timeZone: TZ, ...opts }).replace(/\u202f/g, " ");

function niceMax(v: number): number {
  if (v <= 0) return 100;
  const target = v * 1.1;
  const pow = 10 ** Math.floor(Math.log10(target));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= target) return m * pow;
  return 10 * pow;
}

function xTicks(start: number, end: number, spanMs: number): { t: number; label: string }[] {
  const day = 24 * 3600e3;
  const step = spanMs <= day ? 4 * 3600e3 : spanMs <= 7 * day ? day : 5 * day;
  const first = Math.ceil((start + MANILA_OFFSET_MS) / step) * step - MANILA_OFFSET_MS;
  const ticks = [];
  for (let t = first; t <= end; t += step) {
    ticks.push({ t, label: step < day ? fmt(t, { hour: "numeric" }) : fmt(t, { month: "short", day: "numeric" }) });
  }
  return ticks;
}

function bucketLabel(t: number, bucketMs: number): string {
  if (bucketMs <= 5 * 60e3) return fmt(t, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const end = t + bucketMs;
  return `${fmt(t, { month: "short", day: "numeric", hour: "numeric" })} – ${fmt(end, { hour: "numeric" })}`;
}

export function ResponseChart({ points, spanMs, bucketMs, endIso, rangeLabel }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const end = Date.parse(endIso);
  const start = end - spanMs;
  const data = useMemo(() => points.map((p) => ({ ...p, t: Date.parse(p.bucket_start) })), [points]);

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = HEIGHT - M.top - M.bottom;
  const yMax = niceMax(Math.max(0, ...data.map((p) => p.avg_ms ?? 0)));
  // Each bucket is drawn at its midpoint
  const x = (t: number) => M.left + ((t + bucketMs / 2 - start) / spanMs) * plotW;
  const y = (ms: number) => M.top + plotH - (ms / yMax) * plotH;

  // Line segments break wherever a bucket has no successful check or is missing
  const segments = useMemo(() => {
    const segs: (typeof data)[] = [];
    let cur: typeof data = [];
    data.forEach((p, i) => {
      const prev = data[i - 1];
      const contiguous = prev && p.t - prev.t <= bucketMs * 1.5 && prev.avg_ms != null;
      if (p.avg_ms == null) {
        if (cur.length) segs.push(cur);
        cur = [];
        return;
      }
      if (!contiguous && cur.length) {
        segs.push(cur);
        cur = [];
      }
      cur.push(p);
    });
    if (cur.length) segs.push(cur);
    return segs;
  }, [data, bucketMs]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const laneY = M.top + plotH + 6;
  const barW = Math.max(3, (bucketMs / spanMs) * plotW - 1);

  function nearest(px: number): number | null {
    if (!data.length) return null;
    let best = 0;
    let bestD = Infinity;
    data.forEach((p, i) => {
      const d = Math.abs(x(p.t) - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  function onPointer(e: React.PointerEvent) {
    const rect = wrapRef.current!.getBoundingClientRect();
    setActive(nearest(e.clientX - rect.left));
  }

  function onKey(e: React.KeyboardEvent) {
    if (!data.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const dir = e.key === "ArrowRight" ? 1 : -1;
      setActive((a) => Math.min(data.length - 1, Math.max(0, (a ?? (dir > 0 ? -1 : data.length)) + dir)));
    } else if (e.key === "Escape") {
      setActive(null);
    }
  }

  const ap = active != null ? data[active] : null;
  const tipLeft = ap ? Math.min(Math.max(x(ap.t) + 12, 0), Math.max(0, width - 210)) : 0;
  const flip = ap && x(ap.t) + 220 > width;

  const failedBuckets = data.filter((p) => p.failed > 0).length;

  return (
    <div>
      <div className="legend" aria-hidden="true">
        <span>
          <svg width="18" height="8">
            <line x1="1" y1="4" x2="17" y2="4" stroke="var(--series-1)" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Response time (successful checks)
        </span>
        <span>
          <svg width="8" height="8">
            <rect width="8" height="8" rx="2" fill="var(--critical)" />
          </svg>
          Failed checks
        </span>
      </div>

      <div
        ref={wrapRef}
        className="chart"
        tabIndex={0}
        role="img"
        aria-label={`Response time over the last ${rangeLabel}. ${data.length} data points, ${failedBuckets} with failures. Use arrow keys to step through points; a table follows.`}
        onPointerMove={onPointer}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT}>
            {/* Grid + y labels */}
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="var(--grid)" strokeWidth="1" />
                <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="axis-label">
                  {v >= 1000 ? `${+(v / 1000).toFixed(2)}s` : `${Math.round(v)}ms`}
                </text>
              </g>
            ))}

            {/* X labels */}
            {xTicks(start, end, spanMs).map((tk) => (
              <text
                key={tk.t}
                x={M.left + ((tk.t - start) / spanMs) * plotW}
                y={HEIGHT - 8}
                textAnchor="middle"
                className="axis-label"
              >
                {tk.label}
              </text>
            ))}

            {/* Failure lane */}
            {data
              .filter((p) => p.failed > 0)
              .map((p) => (
                <rect
                  key={`f${p.t}`}
                  x={x(p.t) - barW / 2}
                  y={laneY}
                  width={barW}
                  height={LANE_H}
                  rx={2}
                  fill="var(--critical)"
                  opacity={p.failed === p.total ? 1 : 0.55}
                />
              ))}

            {/* Response line */}
            {segments.map((seg) =>
              seg.length === 1 ? (
                <circle key={seg[0].t} cx={x(seg[0].t)} cy={y(seg[0].avg_ms!)} r={2.5} fill="var(--series-1)" />
              ) : (
                <path
                  key={seg[0].t}
                  d={seg.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.avg_ms!).toFixed(1)}`).join("")}
                  fill="none"
                  stroke="var(--series-1)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ),
            )}

            {/* Crosshair */}
            {ap && (
              <g pointerEvents="none">
                <line x1={x(ap.t)} x2={x(ap.t)} y1={M.top} y2={laneY + LANE_H} stroke="var(--text-3)" strokeWidth="1" />
                {ap.avg_ms != null && (
                  <circle cx={x(ap.t)} cy={y(ap.avg_ms)} r={4.5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth="2" />
                )}
              </g>
            )}
          </svg>
        )}

        {ap && (
          <div className="tooltip" style={flip ? { left: Math.max(0, x(ap.t) - 222) } : { left: tipLeft }}>
            <div className="faint" style={{ fontSize: 12 }}>
              {bucketLabel(ap.t, bucketMs)}
            </div>
            <div className="num">
              {ap.avg_ms != null ? `${ap.avg_ms} ms${ap.total > 1 ? " avg" : ""}` : "No successful checks"}
            </div>
            {ap.failed > 0 && (
              <div>
                {ap.total > 1 ? `${ap.failed} of ${ap.total} checks failed` : "Check failed"}
                {ap.top_error ? ` (${ap.top_error})` : ""}
              </div>
            )}
          </div>
        )}
      </div>

      <details>
        <summary>Show as table</summary>
        <div className="table-wrap" style={{ maxHeight: 320, overflowY: "auto", marginTop: 8 }}>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Response</th>
                <th>Checks</th>
                <th>Failed</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((p) => (
                <tr key={p.t}>
                  <td>{bucketLabel(p.t, bucketMs)}</td>
                  <td className="num">{p.avg_ms != null ? `${p.avg_ms} ms` : "—"}</td>
                  <td className="num">{p.total}</td>
                  <td className="num">
                    {p.failed}
                    {p.top_error ? ` (${p.top_error})` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
