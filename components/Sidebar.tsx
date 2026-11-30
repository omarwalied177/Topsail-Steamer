"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/dashboard", label: "Overview", icon: "⌂" },
  { href: "/dashboard/leads", label: "Chamber Leads", icon: "✉" },
  { href: "/dashboard/invoices", label: "Vendor Invoices", icon: "$" },
  { href: "/dashboard/inventory", label: "Inventory & Forecast", icon: "◫" },
  { href: "/dashboard/labor", label: "Labor Cost & Growth", icon: "◒" },
  { href: "/dashboard/reviews", label: "Review Replies", icon: "★" },
  { href: "/dashboard/compliance", label: "Royalty & Delivery", icon: "▣" },
];
const PRIMARY = ["/dashboard", "/dashboard/invoices", "/dashboard/reviews"];

// On phones every table becomes a stack of cards. The cards need each cell's column name,
// so copy the header text onto the cells (also when a table re-renders after a filter or edit).
function useTableLabels() {
  useEffect(() => {
    const label = () => {
      document.querySelectorAll<HTMLTableElement>(".dashboard-main table").forEach((t) => {
        const heads = Array.from(t.querySelectorAll("thead th")).map((h) => (h.textContent || "").trim());
        if (!heads.length) return;
        t.querySelectorAll("tbody tr").forEach((tr) => {
          Array.from(tr.children).forEach((td, i) => {
            const want = heads[i] ?? "";
            if (td.getAttribute("data-label") !== want) td.setAttribute("data-label", want);
          });
        });
      });
    };
    label();
    const mo = new MutationObserver(() => label());
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
}

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useTableLabels();
  useEffect(() => { setOpen(false); }, [pathname]);
  const isActive = (href: string) => (href === "/dashboard" ? pathname === href : !!pathname?.startsWith(href));
  const morePrimary = !PRIMARY.some((h) => isActive(h));
  return (
    <>
      <aside className="sidebar"><nav>{LINKS.map((link) => (
        <Link key={link.href} href={link.href} className={`nav-link ${isActive(link.href) ? "active" : ""}`}>
          <span className="nav-icon">{link.icon}</span><span>{link.label}</span>
        </Link>
      ))}</nav><div className="sidebar-wave" aria-hidden="true" /></aside>

      <nav className="mnav" aria-label="Main">
        {LINKS.filter((l) => PRIMARY.includes(l.href)).map((link) => (
          <Link key={link.href} href={link.href} className={`mnav-item ${isActive(link.href) ? "active" : ""}`}>
            <span className="mnav-icon">{link.icon}</span><span className="mnav-label">{link.label === "Vendor Invoices" ? "Invoices" : link.label === "Review Replies" ? "Reviews" : link.label}</span>
          </Link>
        ))}
        <button type="button" className={`mnav-item ${open || morePrimary ? "active" : ""}`} aria-expanded={open} aria-controls="mnav-sheet" onClick={() => setOpen((o) => !o)}>
          <span className="mnav-icon">☰</span><span className="mnav-label">Menu</span>
        </button>
      </nav>
      {open && <div className="mnav-scrim" onClick={() => setOpen(false)} />}
      <div id="mnav-sheet" className={`mnav-sheet ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="mnav-sheet-title">Menu</div>
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className={`mnav-row ${isActive(link.href) ? "active" : ""}`} onClick={() => setOpen(false)}>
            <span className="mnav-icon">{link.icon}</span><span>{link.label}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
