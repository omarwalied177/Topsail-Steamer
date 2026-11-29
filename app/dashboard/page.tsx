import Link from "next/link";
import { getLeads, getInvoiceLog, getReviewReplies, supabaseFetch } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Reads the daily row written by the n8n "A6 Business Dashboard snapshot" workflow.
type Snapshot = {
  snapshot_date: string;
  payload: {
    net_sales?: { year: number; month: number; value: number } | null;
    food_cost?: { latest?: { month: string; food_cost_pct: number | null; goal_pct: number | null; status?: string | null } | null };
    labor?: { month: string; labor_cost_pct: number; target_pct: number; band_low: number; band_high: number } | null;
    royalty?: { week_of: string; total_due: number | null; gross_revenue?: number | null } | null;
    reviews?: { count: number; avg_rating: number | null; avg_turnaround_hours: number | null; drafts_awaiting: number };
    vendor_invoices?: { lines: number; total_spend: number; to_review: number; by_vendor: { vendor: string; total: number }[] };
    alerts?: string[];
  };
};

const money = (v: unknown) =>
  Number.isFinite(Number(v)) && v !== null
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(v))
    : "—";
const pctNum = (v: unknown) => (Number.isFinite(Number(v)) && v !== null ? `${Number(v).toFixed(1)}%` : "—");

export default async function DashboardHome() {
  const [snapResult, leadsResult, invoicesResult, reviewsResult] = await Promise.allSettled([
    supabaseFetch<Snapshot[]>("dashboard_snapshot?select=snapshot_date,payload&order=snapshot_date.desc&limit=1"),
    getLeads(), getInvoiceLog(), getReviewReplies(),
  ]);
  const snap = snapResult.status === "fulfilled" ? snapResult.value[0] : undefined;
  const p = snap?.payload;
  const leads = leadsResult.status === "fulfilled" ? leadsResult.value : [];
  const invoices = invoicesResult.status === "fulfilled" ? invoicesResult.value : [];
  const reviews = reviewsResult.status === "fulfilled" ? reviewsResult.value : [];
  const dataErrors = [leadsResult, invoicesResult, reviewsResult, snapResult].filter(x => x.status === "rejected").length;

  const toReview = p?.vendor_invoices?.to_review ?? invoices.filter(x => x.match_status === "needs_review" || x.match_status === "no_match").length;
  const fc = p?.food_cost?.latest;
  const cards = [
    { href: "/dashboard/leads", n: "01", title: "Chamber Leads", metric: String(leads.length), label: "Visitor referrals", detail: `${leads.filter(x => !x.welcome_sent).length} welcome emails pending`, icon: "✉" },
    { href: "/dashboard/invoices", n: "02", title: "Vendor Invoices", metric: money(p?.vendor_invoices?.total_spend), label: `${p?.vendor_invoices?.lines ?? invoices.length} lines logged`, detail: `${toReview} lines need review`, icon: "$" },
    { href: "/dashboard/inventory", n: "03", title: "Inventory & Food Cost", metric: fc?.food_cost_pct != null ? pctNum(fc.food_cost_pct) : "Open", label: fc?.food_cost_pct != null ? `Goal ${pctNum(fc.goal_pct)}` : "Needs ending inventory", detail: "View counts and monthly close", icon: "◫" },
    { href: "/dashboard/labor", n: "04", title: "Labor Cost & Growth", metric: pctNum(p?.labor?.labor_cost_pct), label: p?.labor ? `Target ${pctNum(p.labor.target_pct)} · band ${p.labor.band_low}-${p.labor.band_high}%` : "No payroll close found", detail: p?.labor?.month ? `Period ${p.labor.month}` : "", icon: "◒" },
    { href: "/dashboard/reviews", n: "05", title: "Review Replies", metric: p?.reviews?.avg_rating != null ? `${p.reviews.avg_rating} ★` : String(reviews.length), label: "Avg. rating", detail: `${p?.reviews?.drafts_awaiting ?? 0} drafts awaiting approval`, icon: "★" },
    { href: "/dashboard/compliance", n: "06", title: "Royalty & Delivery", metric: money(p?.royalty?.total_due), label: p?.royalty ? `Week of ${p.royalty.week_of}` : "Compliance workspace", detail: "Weekly royalty + monthly credits", icon: "▣" },
  ];

  return <div className="overview-page">
    <div className="overview-header">
      <div><p className="overview-eyebrow">TOPSAIL STEAMER · ANNA MARIA ISLAND</p><h1>Business Dashboard</h1><p className="overview-sub">Daily rollup of the automations</p></div>
      <div className="overview-date"><span className="live-dot"/>{snap ? `Snapshot ${snap.snapshot_date}` : "No snapshot yet"}</div>
    </div>
    {dataErrors > 0 && <div className="overview-notice">Some live data could not be loaded. Open the related section to check its connection.</div>}
    {(p?.alerts?.length ?? 0) > 0 && <div className="overview-notice">{p!.alerts!.join(" · ")}</div>}
    <section className="overview-kpis">
      <div className="overview-kpi"><span>NET SALES</span><strong>{money(p?.net_sales?.value)}</strong><small>{p?.net_sales ? `${p.net_sales.month}/${p.net_sales.year} close` : "No monthly close"}</small></div>
      <div className="overview-kpi"><span>FOOD COST %</span><strong>{pctNum(fc?.food_cost_pct)}</strong><small>{fc ? (fc.food_cost_pct == null ? "Awaiting ending inventory" : `Goal ${pctNum(fc.goal_pct)}`) : "—"}</small></div>
      <div className="overview-kpi"><span>LABOR COST %</span><strong>{pctNum(p?.labor?.labor_cost_pct)}</strong><small>{p?.labor ? `Internal target ${pctNum(p.labor.target_pct)}` : "—"}</small></div>
      <div className="overview-kpi"><span>ROYALTY DUE (WK)</span><strong>{money(p?.royalty?.total_due)}</strong><small>{p?.royalty?.week_of ? `Week of ${p.royalty.week_of}` : "—"}</small></div>
      <div className="overview-kpi"><span>REVIEW TURNAROUND</span><strong>{p?.reviews?.avg_turnaround_hours != null ? `${p.reviews.avg_turnaround_hours} hrs` : "—"}</strong><small>Avg. time to posted reply</small></div>
    </section>
    <div className="overview-section-title"><h2>Automations at a glance</h2><span>Each card opens its workspace</span></div>
    <section className="overview-cards">
      {cards.map(card => <Link href={card.href} className="overview-card" key={card.href}>
        <div className="overview-card-top"><span className="overview-card-icon">{card.icon}</span><span className="overview-card-number">{card.n}</span></div>
        <h3>{card.title}</h3><strong className="overview-card-metric">{card.metric}</strong><span className="overview-card-label">{card.label}</span>
        <div className="overview-card-bottom"><span>{card.detail}</span><b>Open <span aria-hidden>→</span></b></div>
      </Link>)}
    </section>
  </div>;
}
