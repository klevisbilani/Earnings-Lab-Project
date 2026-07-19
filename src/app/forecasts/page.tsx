import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { dateTime, probability } from "@/lib/format";
import { researchRepository } from "@/lib/repositories/research-repository";

export const metadata = { title: "Locked forecasts" };
export const dynamic = "force-dynamic";

export default function ForecastsPage() {
  const forecasts = researchRepository.listForecasts();
  return <>
    <header className="page-header"><div><span className="eyebrow">Immutable research ledger</span><h1>Locked forecasts</h1><p>Forecast inputs and outputs are hashed and locked before actual outcomes are attached through the separate scoring repository.</p></div><StatusBadge status="LOCKED" /></header>
    <div className="callout"><strong>Point-in-time contract.</strong> A locked record cannot be edited or deleted. Narrative and social features are preserved in the snapshot but carry zero weight.</div>
    <section className="section">
      {forecasts.length ? <div className="table-wrap"><table><thead><tr><th>ID</th><th>Ticker</th><th>Cutoff</th><th>Created</th><th>Call</th><th>UP</th><th>DOWN</th><th>Confidence</th><th>Model</th><th>Status</th></tr></thead><tbody>{forecasts.map((forecast) => <tr key={forecast.id}><td className="mono"><Link className="table-link" href={`/forecasts/${forecast.id}`}>{forecast.id}</Link></td><td className="ticker-cell"><strong>{forecast.ticker}</strong></td><td>{dateTime(forecast.cutoffAt)}</td><td>{dateTime(forecast.createdAt)}</td><td className={forecast.directionalCall === "UP" ? "tone-positive mono" : "tone-negative mono"}>{forecast.directionalCall}</td><td className="numeric">{probability(forecast.probabilityUp)}</td><td className="numeric">{probability(forecast.probabilityDown)}</td><td className="numeric">{probability(forecast.confidence)}</td><td className="mono">{forecast.modelVersion}</td><td><StatusBadge status="LOCKED" /></td></tr>)}</tbody></table></div> : <div className="empty-state"><strong>No forecasts locked yet</strong><p>Open a stock research page and lock the baseline snapshot before its demonstration cutoff.</p><Link href="/stocks/NFLX" className="button button-secondary">Open NFLX research</Link></div>}
    </section>
  </>;
}
