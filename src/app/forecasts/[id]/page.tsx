import { notFound } from "next/navigation";
import { ForecastPanel } from "@/components/forecast-panel";
import { StatusBadge } from "@/components/status-badge";
import { dateTime, pct, probability } from "@/lib/format";
import { OutcomeRepository } from "@/lib/repositories/outcome-repository";
import { researchRepository } from "@/lib/repositories/research-repository";

export const dynamic = "force-dynamic";

export default async function ForecastDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const forecast = researchRepository.getForecast(id);
  if (!forecast) notFound();
  const outcome = new OutcomeRepository().get(id);
  return <>
    <header className="page-header"><div><span className="eyebrow">Forecast audit record · {forecast.ticker}</span><h1>{forecast.id}</h1><p>Locked {dateTime(forecast.createdAt)} from observations available no later than {dateTime(forecast.cutoffAt)}.</p></div><StatusBadge status="LOCKED" /></header>
    <section className="detail-grid">
      <ForecastPanel forecast={forecast} />
      <div className="panel"><div className="panel-header"><div><span className="eyebrow">Audit metadata</span><h2>Immutable record</h2></div><StatusBadge status="LOCKED" /></div><dl className="detail-list"><div className="detail-row"><dt>Model version</dt><dd className="mono">{forecast.modelVersion}</dd></div><div className="detail-row"><dt>Forecast cutoff</dt><dd className="mono">{dateTime(forecast.cutoffAt)}</dd></div><div className="detail-row"><dt>Created</dt><dd className="mono">{dateTime(forecast.createdAt)}</dd></div><div className="detail-row"><dt>Data quality</dt><dd className="mono">{probability(forecast.inputSnapshot.stock.dataQuality)}</dd></div><div className="detail-row"><dt>Hash</dt><dd className="mono">{forecast.deterministicHash}</dd></div><div className="detail-row"><dt>Narrative weight</dt><dd className="mono">0</dd></div><div className="detail-row"><dt>Social weight</dt><dd className="mono">0</dd></div></dl></div>
    </section>
    <section className="section"><div className="section-heading"><h2>Actual outcome and scoring</h2><p>Separate storage boundary</p></div>{outcome ? <div className="panel"><dl className="detail-list"><div className="detail-row"><dt>Next-close return</dt><dd className="mono">{pct(outcome.nextCloseReturn)}</dd></div><div className="detail-row"><dt>Observed</dt><dd>{dateTime(outcome.observedAt)}</dd></div><div className="detail-row"><dt>Provenance</dt><dd>{outcome.provenance}</dd></div></dl></div> : <div className="empty-state"><strong>Outcome not attached</strong>Scoring remains unavailable until a legitimate post-event observation is stored through the separate outcome process.</div>}</section>
  </>;
}
