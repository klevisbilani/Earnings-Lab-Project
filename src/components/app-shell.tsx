"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const nav = [
  ["Overview", "/"],
  ["Earnings", "/earnings"],
  ["Forecasts", "/forecasts"],
  ["Methodology", "/model"],
  ["Sources", "/sources"],
  ["Settings", "/settings"],
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="app-frame">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Earnings Lab home">
          <span className="brand-mark">EL</span>
          <span><strong>Earnings Lab</strong><small>Point-in-time research</small></span>
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {nav.map(([label, href]) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return <Link key={href} href={href} className={active ? "active" : ""}>{label}</Link>;
          })}
        </nav>
        <div className="sidebar-note">
          <span className="eyebrow">Local research mode</span>
          <p>Demonstration observations are isolated from live integrations.</p>
        </div>
      </aside>
      <main className="main-content">
        <div className="demo-banner"><strong>DELAYED PRICES + DEMO FEATURES</strong><span>Prices are sourced July 17 closes. Momentum, options, forecasts, earnings dates, news, and social records remain demonstrations.</span></div>
        {children}
        <footer>This tool supports personal research and is not financial advice. Baseline outputs are untrained and have no demonstrated predictive power.</footer>
      </main>
    </div>
  );
}
