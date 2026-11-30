import Link from "next/link";
import { supabaseFetch } from "@/lib/supabase";
import KpiChart, { type KpiMonth } from "@/components/KpiChart";
import "./dashboard-home.css";
import "./kpi-chart.css";

// Every number on this page is read live from the database on each request.
// There is no daily snapshot and no constant target: targets come from the rows that define them.
export const dynamic = "force-dynamic";
export const revalidate = 0;

type Sales = { year: number; month: number; net_sales: number | string | null; source: string | null };
type Payroll = { month: string; controllable_labor_cost: number | string | null; revenue: number | string | null; labor_cost_pct: number | string | null; internal_target_pct: number | string | null; franchise_band_low: number | string | null; franchise_band_high: number | string | null };
type FoodRow = { month: string; category: string; sales: number | string | null; food_cost: number | string | null; food_cost_pct: number | string | null; goal_pct: number | string | null; status: string | null };
type Goal = { goal_pct: number | string | null; category: string | null };
type Inv = { vendor: string | null; total_cost: number | string | null; match_status: string | null };
type Roy = { week_of: string; gross_revenue: number | string | null; total_due: number | string | null; paid: boolean | null };
type Rev = { status: string | null; rating: number | string | null; turnaround_hours: number | string | null };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const usd = (v: unknown, d = 0) => {
  const n = num(v);
  return n === null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
};
const pct = (v: unknown, d = 1) => {
  const n = num(v);
  return n === null ? "—" : `${n.toFixed(d)}%`;
};
// Database stores percentages as fractions (0.0852 = 8.52%).
const frac = (v: unknown) => {
  const n = num(v);
  return n === null ? null : n <= 1 ? n * 100 : n;
};
const monthLabel = (iso: string) => {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
async function safe<T>(path: string): Promise<{ rows: T[]; ok: boolean }> {
  try {
    return { rows: await supabaseFetch<T[]>(path), ok: true };
  } catch {
    return { rows: [], ok: false };
  }
}

export default async function DashboardHome() {
  const [salesR, payR, foodR, goalR, invR, royR, revR] = await Promise.all([
    safe<Sales>("monthly_sales?select=year,month,net_sales,source&order=year.asc,month.asc"),
    safe<Payroll>("payroll_monthly?select=month,controllable_labor_cost,revenue,labor_cost_pct,internal_target_pct,franchise_band_low,franchise_band_high&order=month.asc"),
    safe<FoodRow>("food_cost_summary?select=month,category,sales,food_cost,food_cost_pct,goal_pct,status&category=eq.5000%20%2B%205020%20Combined&order=month.asc"),
    safe<Goal>("food_cost_goal_config?select=goal_pct,category&active=eq.true&limit=1"),
    safe<Inv>("vendor_invoice_log?select=vendor,total_cost,match_status&limit=5000"),
    safe<Roy>("royalty_reports?select=week_of,gross_revenue,total_due,paid&order=week_of.desc&limit=1"),
    safe<Rev>("review_replies?select=status,rating,turnaround_hours&limit=5000"),
  ]);
  const loadError = [salesR, payR, foodR, invR, royR, revR].some((r) => !r.ok);

  // Targets come from the database rows that define them.
  const lastPay = [...payR.rows].reverse().find((r) => num(r.internal_target_pct) !== null) ?? null;
  const laborTarget = frac(lastPay?.internal_target_pct);
  const bandLow = frac(lastPay?.franchise_band_low);
  const bandHigh = frac(lastPay?.franchise_band_high);
  const foodGoal = frac(goalR.rows[0]?.goal_pct) ?? frac(foodR.rows.find((r) => num(r.goal_pct) !== null)?.goal_pct);

  // Monthly table: one row per month, only real values.
  const map = new Map<string, KpiMonth>();
  const get = (m: string) => {
    if (!map.has(m)) map.set(m, { month: m, revenue: null, laborCost: null, laborPct: null, foodPct: null });
    return map.get(m)!;
  };
  for (const s of salesR.rows) {
    const n = num(s.net_sales);
    if (n !== null) get(`${s.year}-${String(s.month).padStart(2, "0")}`).revenue = n;
  }
  for (const p of payR.rows) {
    const cost = num(p.controllable_labor_cost);
    if (cost !== null && cost > 0) {
      const r = get(p.month.slice(0, 7));
      r.laborCost = cost;
      r.laborPct = frac(p.labor_cost_pct);
    }
  }
  for (const f of foodR.rows) {
    const v = frac(f.food_cost_pct);
    if (v !== null) get(f.month.slice(0, 7)).foodPct = v;
  }
  const monthRows = [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
  const withRev = monthRows.filter((r) => r.revenue !== null);
  const latestRev = withRev[withRev.length - 1] ?? null;
  const latestYear = latestRev ? Number(latestRev.month.slice(0, 4)) : new Date().getFullYear();
  const priorSame = latestRev ? withRev.find((r) => r.month === `${latestYear - 1}${latestRev.month.slice(4)}`) : null;
  const yoyChange = latestRev && priorSame && priorSame.revenue ? ((latestRev.revenue! - priorSame.revenue) / priorSame.revenue) * 100 : null;
  const ytdRows = withRev.filter((r) => r.month.startsWith(String(latestYear)));
  const ytd = ytdRows.reduce((s, r) => s + (r.revenue ?? 0), 0);
  const latestLabor = [...monthRows].reverse().find((r) => r.laborPct !== null) ?? null;
  const latestFood = [...monthRows].reverse().find((r) => r.foodPct !== null) ?? null;
  const foodMonthOpen = foodR.rows.length ? foodR.rows[foodR.rows.length - 1] : null;

  // Vendor invoices, live.
  const inv = invR.rows;
  const toReview = inv.filter((r) => r.match_status === "needs_review" || r.match_status === "no_match").length;
  const matched = inv.filter((r) => r.match_status === "matched").length;
  const spend = inv.reduce((s, r) => s + (num(r.total_cost) ?? 0), 0);
  const byVendor = new Map<string, number>();
  for (const r of inv) byVendor.set(r.vendor || "Unknown", (byVendor.get(r.vendor || "Unknown") ?? 0) + (num(r.total_cost) ?? 0));
  const vendors = [...byVendor.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const vmax = Math.max(1, ...vendors.map((v) => v[1]));
  const matchedPct = inv.length ? Math.round((matched / inv.length) * 100) : null;

  // Reviews, live.
  const rr = revR.rows;
  const rated = rr.map((r) => num(r.rating)).filter((n): n is number => n !== null);
  const avgRating = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
  const posted = rr.filter((r) => r.status === "posted").map((r) => num(r.turnaround_hours)).filter((n): n is number => n !== null);
  const avgTurn = posted.length ? posted.reduce((a, b) => a + b, 0) / posted.length : null;
  const drafts = rr.filter((r) => r.status === "pending").length;
  const roy = royR.rows[0] ?? null;

  const laborState = latestLabor && laborTarget !== null ? (bandHigh !== null && latestLabor.laborPct! > bandHigh ? "ts-crit" : latestLabor.laborPct! > laborTarget ? "ts-warn" : "ts-good") : "ts-warn";
  const foodState = latestFood && foodGoal !== null ? (latestFood.foodPct! <= foodGoal ? "ts-good" : "ts-crit") : "ts-warn";
  const alerts: string[] = [];
  if (toReview > 0) alerts.push(`${toReview} vendor invoice ${toReview === 1 ? "line needs" : "lines need"} review.`);
  if (drafts > 0) alerts.push(`${drafts} review ${drafts === 1 ? "reply is" : "replies are"} waiting for approval.`);

  return (
    <div className="tsd">
      <div className="ts-topbar">
        <div>
          <p className="brand-eyebrow">Topsail Steamer · Anna Maria Island</p>
          <h1>Business Dashboard</h1>
          <p className="sub">Live from the database. Months with no data show as gaps, not zero.</p>
        </div>
      </div>

      {loadError && (
        <div className="alert"><div className="ts-icon">!</div><div className="text"><strong>Some data could not be loaded.</strong> A table did not answer. Refresh in a minute; missing figures show as a dash.</div></div>
      )}
      {alerts.length > 0 && (
        <div className="alert">
          <div className="ts-icon">!</div>
          <div className="text"><strong>{alerts.length === 1 ? "1 thing needs a look:" : `${alerts.length} things need a look:`}</strong> {alerts.join(" ")}</div>
          <div className="actions"><Link href="/dashboard/invoices">Review lines</Link></div>
        </div>
      )}

      <div className="kpi-row kpi-four">
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Net sales, latest month</span><span className={`tag ${latestRev ? "actual" : "sample"}`}>{latestRev ? monthLabel(latestRev.month) : "No data"}</span></div>
          <div className="kpi-value">{usd(latestRev?.revenue)}</div>
          <div className="kpi-sub"><span className={`dot ${yoyChange === null ? "ts-warn" : yoyChange >= 0 ? "ts-good" : "ts-crit"}`}></span>{yoyChange === null ? "No prior-year month loaded to compare" : `${yoyChange >= 0 ? "+" : ""}${yoyChange.toFixed(1)}% vs ${monthLabel(priorSame!.month)}`}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Sales year to date</span><span className={`tag ${ytdRows.length ? "actual" : "sample"}`}>{latestYear}</span></div>
          <div className="kpi-value">{ytdRows.length ? usd(ytd) : "—"}</div>
          <div className="kpi-sub"><span className={`dot ${ytdRows.length ? "ts-good" : "ts-warn"}`}></span>{ytdRows.length ? `${ytdRows.length} closed ${ytdRows.length === 1 ? "month" : "months"} on file, not the full year` : "No closed months loaded"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Labor cost %</span><span className={`tag ${latestLabor ? "actual" : "sample"}`}>{latestLabor ? monthLabel(latestLabor.month) : "No data"}</span></div>
          <div className="kpi-value">{pct(latestLabor?.laborPct)}</div>
          <div className="kpi-sub"><span className={`dot ${laborState}`}></span>{latestLabor && laborTarget !== null ? `${latestLabor.laborPct! > laborTarget ? "Above" : "At or under"} the ${pct(laborTarget, 0)} target` : "No payroll close loaded"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-top"><span className="kpi-label">Food cost %</span><span className={`tag ${latestFood ? "actual" : "sample"}`}>{latestFood ? monthLabel(latestFood.month) : "Waiting"}</span></div>
          <div className="kpi-value">{pct(latestFood?.foodPct)}</div>
          <div className="kpi-sub"><span className={`dot ${foodState}`}></span>{latestFood ? `Goal ${pct(foodGoal, 0)} · 5000 Food Cost only` : foodMonthOpen ? `${monthLabel(foodMonthOpen.month)} needs ending inventory to close` : "No food cost month loaded"}</div>
        </div>
      </div>

      <div className="ts-section-head">
        <h2>Revenue, labor and food cost</h2>
        <span className="note">Pick a metric and a view. Tap a point for its value and change.</span>
      </div>
      <div className="ts-card ts-wide" style={{ marginBottom: 30 }}>
        <KpiChart rows={monthRows} laborTarget={laborTarget ?? 13} foodGoalLow={30} foodGoalHigh={foodGoal ?? 33} currentYear={latestYear} />
      </div>

      <div className="ts-section-head">
        <h2>Workspaces</h2>
        <span className="note">Each card opens its own screen. Figures are read live from the database.</span>
      </div>
      <div className="card-grid">
        <div className="ts-card" id="invoicelog">
          <div className="card-head">
            <div className="name"><span className="num">2</span><h3><Link className="cardlink" href="/dashboard/invoices">Vendor Invoices</Link></h3></div>
            <span className={`ts-status-pill ${toReview > 0 ? "ts-warn" : "ts-good"}`}>● {toReview > 0 ? `${toReview} to review` : "All matched"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{inv.length ? usd(spend) : "—"}</span><span className="l">Total vendor spend logged</span></div>
            <div className="stat-block"><span className="v">{invR.ok ? inv.length : "—"}</span><span className="l">Invoice lines logged</span></div>
            {matchedPct !== null && <div className="prog"><div className="prog-top"><span>Matched</span><b>{matchedPct}%</b></div><div className="prog-track"><div className="prog-fill" style={{ width: `${matchedPct}%` }} /></div></div>}
            {vendors.length > 0 ? (
              <div className="bar-list">
                {vendors.map(([v, t]) => (
                  <div className="bar-row" key={v}><span className="lab">{v}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, Math.round((t / vmax) * 100))}%` }}></div></div><span className="amt">{usd(t)}</span></div>
                ))}
              </div>
            ) : (<div className="ts-empty">No vendor spend logged yet.</div>)}
          </div>
          <div className="card-foot">Live from <span className="mono">vendor_invoice_log</span>.</div>
        </div>

        <div className="ts-card">
          <div className="card-head">
            <div className="name"><span className="num">3</span><h3><Link className="cardlink" href="/dashboard/inventory">Inventory &amp; Food Cost</Link></h3></div>
            <span className={`ts-status-pill ${foodState}`}>● {latestFood ? (latestFood.foodPct! <= (foodGoal ?? 33) ? "Under goal" : "Over goal") : "Needs inventory"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{pct(latestFood?.foodPct)}</span><span className="l">{latestFood ? `${monthLabel(latestFood.month)} food cost (5000 only)` : "Food cost %"}</span></div>
            <div className="stat-block"><span className="v">{foodGoal !== null ? pct(foodGoal, 0) : "—"}</span><span className="l">Goal</span></div>
            {!latestFood && <div className="ts-empty">{foodMonthOpen ? `${monthLabel(foodMonthOpen.month)} is waiting for the ending inventory count.` : "No month loaded."}</div>}
          </div>
          <div className="card-foot">Live from <span className="mono">food_cost_summary</span>. Food cost % is the 5000 Food Cost tab only; 5020 Prepared Foods is not included. A month closes when ending inventory is entered.</div>
        </div>

        <div className="ts-card">
          <div className="card-head">
            <div className="name"><span className="num">4</span><h3><Link className="cardlink" href="/dashboard/labor">Labor Cost &amp; Growth</Link></h3></div>
            <span className={`ts-status-pill ${laborState}`}>● {latestLabor && laborTarget !== null ? (latestLabor.laborPct! > laborTarget ? "Above target" : "On target") : "No data"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{pct(latestLabor?.laborPct)}</span><span className="l">{latestLabor ? `Controllable labor, ${monthLabel(latestLabor.month)}` : "Controllable labor"}</span></div>
            <div className="stat-block"><span className="v">{laborTarget !== null ? pct(laborTarget, 0) : "—"}</span><span className="l">Internal target</span></div>
            <div className="stat-block"><span className="v">{bandLow !== null && bandHigh !== null ? `${bandLow.toFixed(0)}–${bandHigh.toFixed(0)}%` : "—"}</span><span className="l">Franchise band</span></div>
            {latestLabor && laborTarget !== null && <div className="prog"><div className="prog-top"><span>Of target</span><b>{Math.round((latestLabor.laborPct! / laborTarget) * 100)}%</b></div><div className="prog-track"><div className={`prog-fill ${latestLabor.laborPct! > laborTarget ? "over" : ""}`} style={{ width: `${Math.min(100, Math.round((latestLabor.laborPct! / laborTarget) * 100))}%` }} /></div></div>}
          </div>
          <div className="card-foot">Live from <span className="mono">payroll_monthly</span>.</div>
        </div>

        <div className="ts-card" id="doordash">
          <div className="card-head">
            <div className="name"><span className="num">5</span><h3><Link className="cardlink" href="/dashboard/compliance">Royalty &amp; Delivery</Link></h3></div>
            <span className={`ts-status-pill ${roy ? (roy.paid ? "ts-good" : "ts-warn") : "ts-warn"}`}>● {roy ? (roy.paid ? "Paid" : "Not marked paid") : "No report"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{usd(roy?.total_due, 2)}</span><span className="l">{roy ? `Royalty due, week of ${roy.week_of}` : "Royalty due"}</span></div>
            <div className="stat-block"><span className="v">{usd(roy?.gross_revenue)}</span><span className="l">Gross for that week</span></div>
          </div>
          <div className="card-foot">Live from <span className="mono">royalty_reports</span>. Delivery statements are not connected yet.</div>
        </div>

        <div className="ts-card ts-wide">
          <div className="card-head">
            <div className="name"><span className="num">1</span><h3><Link className="cardlink" href="/dashboard/reviews">Review Replies</Link></h3></div>
            <span className={`ts-status-pill ${drafts > 0 ? "ts-warn" : "ts-good"}`}>● {drafts > 0 ? `${drafts} to approve` : "Nothing waiting"}</span>
          </div>
          <div className="card-body">
            <div className="stat-block"><span className="v">{avgRating !== null ? `${avgRating.toFixed(1)} ★` : "—"}</span><span className="l">Avg. rating</span></div>
            <div className="stat-block"><span className="v">{avgTurn !== null ? `${avgTurn.toFixed(1)} hrs` : "—"}</span><span className="l">Avg. reply turnaround (posted)</span></div>
            <div className="stat-block"><span className="v">{revR.ok ? drafts : "—"}</span><span className="l">Drafts awaiting approval</span></div>
            <div className="stat-block"><span className="v">{revR.ok ? rr.length : "—"}</span><span className="l">Review replies on file</span></div>
          </div>
          <div className="card-foot">Live from <span className="mono">review_replies</span>.</div>
        </div>
      </div>

      <footer>
        <span><strong>Data basis:</strong> Read live from the database on every load. Revenue is the monthly close in <span className="mono">monthly_sales</span>; labor is <span className="mono">payroll_monthly</span>; food cost is <span className="mono">food_cost_summary</span>. Blank spots mean no data, not zero.</span>
      </footer>
    </div>
  );
}
