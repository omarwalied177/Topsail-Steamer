import Link from "next/link";
import { supabaseFetch } from "@/lib/supabase";
import "./dashboard-home.css";

export const dynamic = "force-dynamic";

type SalesRow = { year: number; month: number; net_sales: number };
type FoodMonth = { month: string; sales: number | null; food_cost: number | null; food_cost_pct: number | null; goal_pct: number | null; status?: string | null };
type Payload = {
  net_sales?: { year: number; month: number; value: number } | null;
  net_sales_by_year?: Record<string, SalesRow[]>;
  food_cost?: { latest?: FoodMonth | null; by_month?: FoodMonth[] };
  labor?: { month: string; labor_cost_pct: number; target_pct: number; band_low: number; band_high: number } | null;
  royalty?: { week_of: string; total_due: number | null; gross_revenue?: number | null } | null;
  reviews?: { count: number; avg_rating: number | null; avg_turnaround_hours: number | null; drafts_awaiting: number };
  vendor_invoices?: { lines: number; total_spend: number; to_review: number; by_vendor: { vendor: string; total: number }[] };
  alerts?: string[];
};
type Snapshot = { snapshot_date: string; payload: Payload };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const usd = (v: unknown) => {
  const n = num(v);
  return n === null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
};
const pct = (v: unknown, d = 1) => {
  const n = num(v);
  return n === null ? "—" : `${n.toFixed(d)}%`;
};
const monthLabel = (iso: string) => {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
const niceMax = (v: number) => {
  const steps = [10000, 25000, 50000, 100000, 150000, 200000, 500000];
  return steps.find((s) => v <= s) ?? Math.ceil(v / 100000) * 100000;
};
const kfmt = (v: number) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`);

const YEAR_COLORS: Record<string, string> = { "2024": "var(--series-2024)", "2025": "var(--series-2025)", "2026": "var(--series-2026)" };

function YoyChart({ byYear }: { byYear: Record<string, SalesRow[]> }) {
  const W = 760, H = 210, L = 50, R = 744, T = 18, B = 176;
  const years = Object.keys(byYear).sort();
  const all = years.flatMap((y) => byYear[y].map((r) => Number(r.net_sales)));
  const max = niceMax(Math.max(1, ...all));
  const x = (m: number) => L + ((m - 1) * (R - L)) / 11;
  const y = (v: number) => B - (v / max) * (B - T);
  const ticks = [0, max / 2, max];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Monthly net sales by year">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={R} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : "3 4"} />
          <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--ink-400)">{t === 0 ? "$0" : kfmt(t)}</text>
        </g>
      ))}
      {MONTHS.map((m, i) => (
        <text key={m} x={x(i + 1)} y={B + 18} textAnchor="middle" fontSize="10.5" fill="var(--ink-400)">{m}</text>
      ))}
      {years.map((yr) => {
        const rows = [...byYear[yr]].sort((a, b) => a.month - b.month);
        const color = YEAR_COLORS[yr] ?? "var(--teal)";
        const pts = rows.map((r) => `${x(r.month)},${y(Number(r.net_sales))}`).join(" ");
        return (
          <g key={yr}>
            {rows.length > 1 && <polyline points={pts} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />}
            {rows.map((r) => (
              <circle key={r.month} cx={x(r.month)} cy={y(Number(r.net_sales))} r="4" fill={color} stroke="var(--surface)" strokeWidth="1.5">
                <title>{`${FULL[r.month - 1]} ${yr}: ${usd(r.net_sales)}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function Spark({ points, goal, label }: { points: { label: string; v: number }[]; goal?: number | null; label: string }) {
  const W = 300, H = 64;
  const vals = points.map((p) => p.v).concat(goal ? [goal] : []);
  const lo = Math.min(...vals) * 0.9, hi = Math.max(...vals) * 1.05;
  const x = (i: number) => (points.length === 1 ? W / 2 : 8 + (i * (W - 16)) / (points.length - 1));
  const y = (v: number) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
      {goal ? (<><line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--ink-400)" strokeDasharray="3 4" /><text x={W - 4} y={y(goal) - 4} textAnchor="end" fontSize="9" fill="var(--ink-400)">{goal}% goal</text></>) : null}
      <polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} fill="none" stroke="var(--teal)" strokeWidth="2.2" strokeLinejoin="round" />
      {points.map((p, i) => (<circle key={p.label} cx={x(i)} cy={y(p.v)} r="3.2" fill="var(--teal)" />))}
    </svg>
  );
}

export default async function DashboardHome() {
  let snap: Snapshot | undefined;
  let loadError = false;
  try {
    const rows = await supabaseFetch<Snapshot[]>("dashboard_snapshot?select=snapshot_date,payload&order=snapshot_date.desc&limit=1");
    snap = rows[0];
  } catch {
    loadError = true;
  }
  const p: Payload = snap?.payload ?? {};
  const fc = p.food_cost?.latest ?? null;
  const fcPoints = (p.food_cost?.by_month ?? []).filter((m) => num(m.food_cost_pct) !== null).map((m) => ({ label: monthLabel(m.month), v: Number(m.food_cost_pct) }));
  const vi = p.vendor_invoices;
  const vendors = (vi?.by_vendor ?? []).slice(0, 4);
  const vmax = Math.max(1, ...vendors.map((v) => Number(v.total)));
  const toReview = vi?.to_review ?? 0;
  const labor = p.labor;
  const laborState = labor ? (labor.labor_cost_pct > labor.band_high || labor.labor_cost_pct < labor.band_low ? "ts-crit" : labor.labor_cost_pct > labor.target_pct ? "ts-warn" : "ts-good") : "ts-warn";
  const laborText = labor ? (labor.labor_cost_pct > labor.target_pct ? "Above the" : "At or under the") : "";
  const rv = p.reviews;
  const byYear = p.net_sales_by_year ?? {};
  const yearList = Object.keys(byYear).sort();
  const hasSales = yearList.some((y) => byYear[y].length > 0);
  const alerts = p.alerts ?? [];
  const snapDate = snap ? new Date(snap.snapshot_date + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : null;
  const ns = p.net_sales;

  return (
    <div className="tsd">
      <div className="ts-topbar">
        <div>
          <p className="brand-eyebrow">Topsail Steamer · Anna Maria Island</p>
          <h1>Business Dashboard</h1>
          <p className="sub">Daily rollup of the automations. One screen, nothing to dig for.</p>
        </div>
        <div className="meta">
          <span>{snapDate ? `Snapshot date, ${snapDate}` : "No snapshot yet"}</span>
        </div>
      </div>

      {loadError && (
        <div className="alert"><div className="ts-icon">!</div><div className="text"><strong>Snapshot could not be loaded.</strong> The daily rollup table did not answer. Try again in a minute.</div></div>
      )}
      {alerts.length > 0 && (
        <div className="alert">
          <div className="ts-icon">!</div>
          <div className="text"><strong>{alerts.length === 1 ? "1 thing needs a look:" : `${alerts.length} things need a look:`}</strong> {alerts.join(" · ")}</div>
          <div className="actions"><Link href="/dashboard/invoices">Review lines</Link></div>
        </div>
      )}

      <div className="kpi-row">
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Net Sales</span><span className={`tag ${ns ? "actual" : "sample"}`}>{ns ? `${MONTHS[ns.month - 1]} ${ns.year} actual` : "No data"}</span></div>
          <div className="kpi-value">{usd(ns?.value)}</div>
          <div className="kpi-sub"><span className={`dot ${ns ? "ts-good" : "ts-warn"}`}></span>{ns ? "Last full monthly close" : "No monthly close loaded"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Food Cost %</span><span className={`tag ${fc?.food_cost_pct != null ? "actual" : "sample"}`}>{fc?.food_cost_pct != null ? `${monthLabel(fc.month)} actual` : "Waiting"}</span></div>
          <div className="kpi-value">{pct(fc?.food_cost_pct)}</div>
          <div className="kpi-sub"><span className={`dot ${fc?.food_cost_pct == null ? "ts-warn" : Number(fc.food_cost_pct) <= Number(fc.goal_pct ?? 32) ? "ts-good" : "ts-crit"}`}></span>{fc?.food_cost_pct == null ? "Needs ending inventory to close" : `Goal ${pct(fc.goal_pct, 0)} franchise`}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Labor Cost %</span><span className={`tag ${labor ? "actual" : "sample"}`}>{labor ? `${monthLabel(labor.month)}` : "No data"}</span></div>
          <div className="kpi-value">{pct(labor?.labor_cost_pct)}</div>
          <div className="kpi-sub"><span className={`dot ${laborState}`}></span>{labor ? `${laborText} ${pct(labor.target_pct, 0)} internal target` : "No payroll close loaded"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Royalty Due (wk)</span><span className={`tag ${p.royalty ? "actual" : "sample"}`}>{p.royalty ? "Live" : "No data"}</span></div>
          <div className="kpi-value">{usd(p.royalty?.total_due)}</div>
          <div className="kpi-sub"><span className={`dot ${p.royalty ? "ts-good" : "ts-warn"}`}></span>{p.royalty ? `Week of ${p.royalty.week_of} · ${usd(p.royalty.gross_revenue)} gross` : "No weekly report yet"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Review Turnaround</span><span className={`tag ${rv?.avg_turnaround_hours != null ? "actual" : "sample"}`}>{rv?.avg_turnaround_hours != null ? "Live" : "No data"}</span></div>
          <div className="kpi-value">{rv?.avg_turnaround_hours != null ? `${rv.avg_turnaround_hours} hrs` : "—"}</div>
          <div className="kpi-sub"><span className={`dot ${rv?.avg_turnaround_hours != null && rv.avg_turnaround_hours <= 24 ? "ts-good" : "ts-warn"}`}></span>Avg. time to posted reply</div>
        </div>
      </div>

      <div className="ts-section-head">
        <h2>Revenue, Year over Year</h2>
        <span className="note">Net sales by month from the monthly close table.</span>
      </div>
      <div className="ts-card ts-wide" style={{ marginBottom: 30 }}>
        {hasSales ? (
          <>
            <div className="yoy-legend">
              {yearList.map((y) => {
                const rows = byYear[y];
                const total = rows.reduce((s, r) => s + Number(r.net_sales), 0);
                return <span className="legend-item" key={y}><i style={{ background: YEAR_COLORS[y] ?? "var(--teal)" }}></i>{y} · {usd(total)} ({rows.length} {rows.length === 1 ? "month" : "months"})</span>;
              })}
            </div>
            <div className="yoy-chart-wrap"><YoyChart byYear={byYear} /></div>
            <details className="yoy-table-toggle">
              <summary>View monthly net sales as a table</summary>
              <div className="overflow-x">
                <table>
                  <thead><tr><th>Month</th>{yearList.map((y) => <th key={y}>{y}</th>)}</tr></thead>
                  <tbody>
                    {FULL.map((m, i) => (
                      <tr key={m}><td>{m}</td>{yearList.map((y) => { const r = byYear[y].find((q) => q.month === i + 1); return <td key={y}>{r ? usd(r.net_sales) : "—"}</td>; })}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <div className="ts-empty">No monthly net sales are loaded yet.</div>
        )}
        <div className="card-foot">{yearList.length < 2 ? "Only the months already closed are shown. The 2024 and 2025 history is not loaded yet, so there is no year-over-year comparison to draw." : "Months without a close show as gaps."}</div>
      </div>

      <div className="ts-section-head">
        <h2>Automations at a glance</h2>
        <span className="note">Each card opens that automation&apos;s own screen. The dashboard never recomputes a number independently.</span>
      </div>
      <div className="card-grid">
        <div className="ts-card" id="invoicelog">
          <div className="card-head">
            <div className="name"><span className="num">2</span><h3><Link className="cardlink" href="/dashboard/invoices">Vendor Invoice Filing &amp; Log</Link></h3></div>
            <span className={`ts-status-pill ${toReview > 0 ? "ts-warn" : "ts-good"}`}>● {toReview > 0 ? `${toReview} to review` : "All matched"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{usd(vi?.total_spend)}</span><span className="l">Total vendor spend logged</span></div>
            <div className="stat-block"><span className="v">{vi?.lines ?? "—"}</span><span className="l">Invoice lines logged</span></div>
            {vendors.length > 0 ? (
              <div className="bar-list">
                {vendors.map((v) => (
                  <div className="bar-row" key={v.vendor}><span className="lab">{v.vendor}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, Math.round((Number(v.total) / vmax) * 100))}%` }}></div></div><span className="amt">{usd(v.total)}</span></div>
                ))}
              </div>
            ) : (<div className="ts-empty">No vendor spend logged yet.</div>)}
          </div>
          <div className="card-foot">Vendor spend, line count and review queue, live from <span className="mono">vendor_invoice_log</span>.</div>
        </div>

        <div className="ts-card">
          <div className="card-head">
            <div className="name"><span className="num">3</span><h3><Link className="cardlink" href="/dashboard/inventory">Inventory &amp; Food Cost</Link></h3></div>
            <span className={`ts-status-pill ${fc?.food_cost_pct == null ? "ts-warn" : Number(fc.food_cost_pct) <= Number(fc.goal_pct ?? 32) ? "ts-good" : "ts-crit"}`}>● {fc?.food_cost_pct == null ? "Needs inventory" : Number(fc.food_cost_pct) <= Number(fc.goal_pct ?? 32) ? "Under goal" : "Over goal"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{fc?.food_cost != null ? usd(fc.food_cost) : "—"}</span><span className="l">{fc ? `${monthLabel(fc.month)} food cost` : "Food cost"}</span></div>
            {fcPoints.length >= 2 ? (
              <div className="spark-wrap">
                <Spark points={fcPoints} goal={fc?.goal_pct ?? 32} label="Food cost percent by month" />
                <div className="spark-caption">{fcPoints.map((q) => <span key={q.label}>{q.label} {q.v.toFixed(1)}%</span>)}</div>
              </div>
            ) : (<div className="ts-empty">Food cost % needs the month&apos;s ending inventory count. No closed month to chart yet.</div>)}
          </div>
          <div className="card-foot">Food cost % by month against the franchise goal. Months close once ending inventory is entered.</div>
        </div>

        <div className="ts-card">
          <div className="card-head">
            <div className="name"><span className="num">4</span><h3><Link className="cardlink" href="/dashboard/labor">Labor Cost &amp; Growth</Link></h3></div>
            <span className={`ts-status-pill ${laborState}`}>● {labor ? (labor.labor_cost_pct > labor.target_pct ? "Above target" : "On target") : "No data"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{pct(labor?.labor_cost_pct)}</span><span className="l">{labor ? `Controllable labor, ${monthLabel(labor.month)}` : "Controllable labor"}</span></div>
            <div className="stat-block"><span className="v">{pct(labor?.target_pct)}</span><span className="l">Internal target</span></div>
            <div className="stat-block"><span className="v">{labor ? `${labor.band_low}–${labor.band_high}%` : "—"}</span><span className="l">Franchise band</span></div>
          </div>
          <div className="card-foot">Live from <span className="mono">payroll_monthly</span>, updated when a Homebase CSV is uploaded.</div>
        </div>

        <div className="ts-card" id="doordash">
          <div className="card-head">
            <div className="name"><span className="num">5</span><h3><Link className="cardlink" href="/dashboard/compliance">DoorDash &amp; Third-Party Delivery Sales</Link></h3></div>
            <span className="ts-status-pill ts-warn">● Not connected</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">—</span><span className="l">Monthly DoorDash gross</span></div>
            <div className="ts-empty">Delivery statement totals are not in the dashboard feed yet, so no chart is drawn. Royalty this week: <b>{usd(p.royalty?.total_due)}</b>.</div>
          </div>
          <div className="card-foot">Fills in once the processed delivery statements are added to the daily rollup.</div>
        </div>

        <div className="ts-card ts-wide">
          <div className="card-head">
            <div className="name"><span className="num">1</span><h3><Link className="cardlink" href="/dashboard/reviews">Google &amp; BentoBox Review Replies</Link></h3></div>
            <span className={`ts-status-pill ${(rv?.drafts_awaiting ?? 0) > 0 ? "ts-warn" : "ts-good"}`}>● {(rv?.drafts_awaiting ?? 0) > 0 ? `${rv?.drafts_awaiting} to approve` : "Nothing waiting"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{rv?.avg_rating != null ? `${rv.avg_rating} ★` : "—"}</span><span className="l">Avg. rating</span></div>
            <div className="stat-block"><span className="v">{rv?.avg_turnaround_hours != null ? `${rv.avg_turnaround_hours} hrs` : "—"}</span><span className="l">Avg. reply turnaround</span></div>
            <div className="stat-block"><span className="v">{rv?.drafts_awaiting ?? "—"}</span><span className="l">Drafts awaiting approval</span></div>
            <div className="stat-block"><span className="v">{rv?.count ?? "—"}</span><span className="l">Review replies on file</span></div>
          </div>
          <div className="card-foot">Live from <span className="mono">review_replies</span>. Turnaround is measured on replies that were posted.</div>
        </div>
      </div>

      <footer>
        <span><strong>Data basis:</strong> Every number comes from the daily snapshot written by the Business Dashboard workflow at 6:00 AM. Net sales shows only closed months on file. QuickBooks and delivery-statement data are not connected yet, and blank spots mean no data, not zero.</span>
        <span>Built to be read in one glance: alerts first, KPIs second, detail on request.</span>
      </footer>
    </div>
  );
}
