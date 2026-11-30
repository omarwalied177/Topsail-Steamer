"use client";

import { useEffect, useRef, useState } from "react";

export type KpiMonth = { month: string; revenue: number | null; laborCost: number | null; laborPct: number | null; foodPct: number | null };
type Metric = "revenue" | "laborCost" | "laborPct" | "foodPct";
type View = "yoy" | "mom";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const METRICS: { key: Metric; label: string; kind: "usd" | "pct" }[] = [
  { key: "revenue", label: "Revenue", kind: "usd" },
  { key: "laborCost", label: "Labor $", kind: "usd" },
  { key: "laborPct", label: "Labor %", kind: "pct" },
  { key: "foodPct", label: "Food cost %", kind: "pct" },
];
const usd0 = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmt = (v: number, kind: "usd" | "pct") => (kind === "usd" ? usd0(v) : `${v.toFixed(1)}%`);
const axisFmt = (v: number, kind: "usd" | "pct") => (kind === "usd" ? (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`) : `${Math.round(v)}%`);
const niceMax = (v: number, kind: "usd" | "pct") => {
  const steps = kind === "usd" ? [5000, 10000, 20000, 25000, 40000, 50000, 80000, 100000, 150000, 200000, 400000] : [5, 10, 20, 25, 40, 50, 100];
  return steps.find((s) => v <= s) ?? Math.ceil(v / 100000) * 100000;
};
const YEAR_COLORS: Record<string, string> = { "2023": "#C3CCD5", "2024": "#8DA0B3", "2025": "#4C6A86" };
const CURRENT = "#E2692C";

type Pt = { year: number; m: number; v: number };

export default function KpiChart({ rows, laborTarget, foodGoalLow, foodGoalHigh, currentYear }: { rows: KpiMonth[]; laborTarget: number; foodGoalLow: number; foodGoalHigh: number; currentYear: number }) {
  const [metric, setMetric] = useState<Metric>("revenue");
  const [view, setView] = useState<View>("yoy");
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<Pt | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const set = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const meta = METRICS.find((m) => m.key === metric)!;
  const phone = width < 520;
  const byKey = new Map<string, number>();
  const pts: Pt[] = [];
  for (const r of rows) {
    const v = r[metric];
    const [y, mm] = r.month.slice(0, 7).split("-").map(Number);
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    pts.push({ year: y, m: mm, v });
    byKey.set(`${y}-${mm}`, v);
  }
  const years = Array.from(new Set(pts.map((p) => p.year))).sort();
  const shownYears = view === "yoy" ? Array.from(new Set([...years, currentYear])).filter((y) => y >= currentYear - 2).sort() : [currentYear];
  const vis = pts.filter((p) => shownYears.includes(p.year));
  const maxData = Math.max(0, ...vis.map((p) => p.v));
  const extra = metric === "laborPct" ? laborTarget : metric === "foodPct" ? foodGoalHigh : 0;
  const max = niceMax(Math.max(maxData, extra) * 1.05 || 1, meta.kind);

  const H = phone ? 260 : 300;
  const L = phone ? 46 : 58, R = width - (phone ? 12 : 20), T = 16, B = H - 34;
  const x = (m: number) => L + ((m - 1) * (R - L)) / 11;
  const y = (v: number) => B - (v / max) * (B - T);
  const ticks = [0, max / 4, max / 2, (max * 3) / 4, max];
  const fs = phone ? 12 : 12.5;

  const prevOf = (p: Pt): { label: string; pct: number | null; base: number | null } => {
    if (view === "yoy") {
      const b = byKey.get(`${p.year - 1}-${p.m}`);
      return { label: `vs ${FULL[p.m - 1]} ${p.year - 1}`, base: b ?? null, pct: b ? ((p.v - b) / b) * 100 : null };
    }
    const py = p.m === 1 ? p.year - 1 : p.year;
    const pm = p.m === 1 ? 12 : p.m - 1;
    const b = byKey.get(`${py}-${pm}`);
    return { label: `vs ${FULL[pm - 1]}`, base: b ?? null, pct: b ? ((p.v - b) / b) * 100 : null };
  };
  const goodUp = metric === "revenue";
  const changeText = (p: Pt) => {
    const pv = prevOf(p);
    if (pv.pct === null || pv.base === null) return "No prior value to compare";
    const diff = meta.kind === "pct" ? `${(p.v - pv.base) >= 0 ? "+" : ""}${(p.v - pv.base).toFixed(1)} pts` : `${pv.pct >= 0 ? "+" : ""}${pv.pct.toFixed(1)}%`;
    return `${diff} ${pv.label}`;
  };
  const changeColor = (p: Pt) => {
    const pv = prevOf(p);
    if (pv.pct === null) return "#5b6b7a";
    const up = pv.pct >= 0;
    return up === goodUp ? "#1f8a4c" : "#c0392b";
  };

  const series = shownYears.map((yr) => {
    const rowsY = vis.filter((p) => p.year === yr).sort((a, b) => a.m - b.m);
    const segs: Pt[][] = [];
    let cur: Pt[] = [];
    for (const p of rowsY) {
      if (cur.length && p.m !== cur[cur.length - 1].m + 1) { segs.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) segs.push(cur);
    return { yr, rowsY, segs, color: yr === currentYear ? CURRENT : YEAR_COLORS[String(yr)] ?? "#8DA0B3" };
  });

  const mom = view === "mom" ? vis.filter((p) => p.year === currentYear).sort((a, b) => a.m - b.m) : [];
  const nearest = (clientX: number, rect: DOMRect) => {
    const px = clientX - rect.left;
    let best: Pt | null = null, bd = 1e9;
    for (const p of vis) {
      const d = Math.abs(x(p.m) - px);
      if (d < bd) { bd = d; best = p; }
    }
    setActive(bd < 40 ? best : null);
  };
  const noData = vis.length === 0;
  const missingYears = [currentYear - 2, currentYear - 1].filter((yr) => !pts.some((p) => p.year === yr));

  return (
    <div className="kc">
      <div className="kc-controls">
        <div className="kc-group" role="group" aria-label="Metric">
          <span className="kc-glabel">Metric</span>
          <div className="kc-seg">
            {METRICS.map((m) => (
              <button key={m.key} type="button" className={metric === m.key ? "on" : ""} aria-pressed={metric === m.key} onClick={() => { setMetric(m.key); setActive(null); }}>{m.label}</button>
            ))}
          </div>
        </div>
        <div className="kc-group" role="group" aria-label="View">
          <span className="kc-glabel">View</span>
          <div className="kc-seg">
            <button type="button" className={view === "yoy" ? "on" : ""} aria-pressed={view === "yoy"} onClick={() => { setView("yoy"); setActive(null); }}>Year over year</button>
            <button type="button" className={view === "mom" ? "on" : ""} aria-pressed={view === "mom"} onClick={() => { setView("mom"); setActive(null); }}>Month over month</button>
          </div>
        </div>
      </div>

      <div className="kc-legend">
        {series.map((s) => (
          <span key={s.yr} className="kc-leg"><i style={{ background: s.color }} />{s.yr}{s.rowsY.length === 0 ? " · no data" : ""}</span>
        ))}
        {metric === "laborPct" && <span className="kc-leg"><i className="dash" />{laborTarget}% target</span>}
        {metric === "foodPct" && <span className="kc-leg"><i className="band" />{foodGoalLow}–{foodGoalHigh}% goal</span>}
      </div>

      <div className="kc-wrap" ref={wrap}>
        {noData ? (
          <div className="kc-empty">{metric === "foodPct" ? "Food cost % appears once a month is closed with ending inventory." : metric === "laborPct" || metric === "laborCost" ? "No payroll close with labor cost is loaded for these months." : "No monthly net sales are loaded."}</div>
        ) : (
          <svg width={width} height={H} role="img" aria-label={`${meta.label}, ${view === "yoy" ? "year over year" : "month over month"}`}
            onPointerMove={(e) => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}
            style={{ touchAction: "pan-y", display: "block" }}>
            {metric === "foodPct" && <rect x={L} width={R - L} y={y(foodGoalHigh)} height={Math.max(0, y(foodGoalLow) - y(foodGoalHigh))} fill="#1f8a4c" opacity="0.12" />}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={R} y1={y(t)} y2={y(t)} stroke="#dde3e8" strokeDasharray={t === 0 ? undefined : "3 4"} />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={fs} fill="#5b6b7a" fontFamily="IBM Plex Mono, ui-monospace, monospace">{axisFmt(t, meta.kind)}</text>
              </g>
            ))}
            {metric === "laborPct" && (<g><line x1={L} x2={R} y1={y(laborTarget)} y2={y(laborTarget)} stroke="#0E2233" strokeDasharray="6 5" strokeWidth="1.5" /><text x={R} y={y(laborTarget) - 6} textAnchor="end" fontSize={fs} fill="#0E2233" fontFamily="IBM Plex Mono, ui-monospace, monospace">{laborTarget}% target</text></g>)}
            {MONTHS.map((m, i) => (
              <text key={m} x={x(i + 1)} y={B + 22} textAnchor="middle" fontSize={fs} fill="#5b6b7a" fontFamily="IBM Plex Sans, system-ui, sans-serif">{phone ? m[0] : m}</text>
            ))}
            {series.map((s) => (
              <g key={s.yr}>
                {s.segs.filter((sg) => sg.length > 1).map((sg, i) => (
                  <polyline key={i} points={sg.map((p) => `${x(p.m)},${y(p.v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={s.yr === currentYear ? 3 : 2.2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {s.rowsY.map((p) => (
                  <circle key={p.m} cx={x(p.m)} cy={y(p.v)} r={active && active.year === p.year && active.m === p.m ? 7 : s.yr === currentYear ? 5 : 4} fill={s.color} stroke="#fff" strokeWidth="2" />
                ))}
              </g>
            ))}
            {active && (() => {
              const bw = phone ? 190 : 220, bh = 72;
              let bx = x(active.m) - bw / 2; bx = Math.max(L, Math.min(bx, R - bw));
              let by = y(active.v) - bh - 12; if (by < 2) by = y(active.v) + 14;
              return (
                <g pointerEvents="none">
                  <line x1={x(active.m)} x2={x(active.m)} y1={T} y2={B} stroke="#0E2233" opacity="0.2" />
                  <rect x={bx} y={by} width={bw} height={bh} rx="8" fill="#0E2233" />
                  <text x={bx + 12} y={by + 21} fontSize="12" fill="#c9d3dc" fontFamily="IBM Plex Sans, system-ui, sans-serif">{FULL[active.m - 1]} {active.year}</text>
                  <text x={bx + 12} y={by + 43} fontSize="17" fontWeight="700" fill="#fff" fontFamily="IBM Plex Mono, ui-monospace, monospace">{fmt(active.v, meta.kind)}</text>
                  <text x={bx + 12} y={by + 62} fontSize="12" fill={changeColor(active) === "#1f8a4c" ? "#7be0a3" : changeColor(active) === "#c0392b" ? "#ff9d90" : "#c9d3dc"} fontFamily="IBM Plex Sans, system-ui, sans-serif">{changeText(active)}</text>
                </g>
              );
            })()}
          </svg>
        )}
      </div>

      {view === "mom" && mom.length > 0 && (
        <div className="kc-mom" aria-label="Month-over-month change">
          {mom.map((p) => {
            const pv = prevOf(p);
            const col = changeColor(p);
            return (
              <div key={p.m} className="kc-mom-chip">
                <span>{MONTHS[p.m - 1]}</span>
                <b style={{ color: col }}>{pv.pct === null ? "—" : meta.kind === "pct" ? `${p.v - (pv.base as number) >= 0 ? "+" : ""}${(p.v - (pv.base as number)).toFixed(1)} pts` : `${pv.pct >= 0 ? "+" : ""}${pv.pct.toFixed(1)}%`}</b>
              </div>
            );
          })}
        </div>
      )}

      <p className="kc-foot">
        Tap or hover a point for the value and its change. Months without data are gaps, never zero.
        {view === "yoy" && missingYears.length > 0 ? ` No ${missingYears.join(" or ")} ${meta.label.toLowerCase()} is loaded yet.` : ""}
      </p>
    </div>
  );
}
