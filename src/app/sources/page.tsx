import { StatusBadge } from "@/components/status-badge";
import { dateTime } from "@/lib/format";
import { researchRepository } from "@/lib/repositories/research-repository";

export const metadata = { title: "Data sources" };
export const dynamic = "force-dynamic";

export default function SourcesPage() {
  const sources = researchRepository.listSourceStatus();
  return <>
    <header className="page-header"><div><span className="eyebrow">Provider health and provenance</span><h1>Data sources</h1><p>Configuration status, retrieval timestamps, and honest missing states for every planned integration.</p></div><StatusBadge status="DEMO" /></header>
    <div className="source-grid">{sources.map((source) => <article className="source-row" key={source.id}><div><span className="eyebrow">{source.category}</span><h2 style={{ fontSize: 13, margin: "5px 0 0" }}>{source.provider}</h2></div><StatusBadge status={source.status} /><p>{source.description}</p><code>{source.envVar ? `${source.envVar} · ${source.configured ? "configured" : "not configured"}` : "No credential required"}</code><p>Last retrieved: {dateTime(source.lastRetrievedAt)}</p></article>)}</div>
    <section className="section"><div className="callout"><strong>Observation schema.</strong> Every stored provider value supports provider ID, source URL or identifier, published time, first-observed time, retrieval time, data cutoff, raw and normalized values, confidence, and an optional content hash.</div></section>
    <section className="section"><div className="callout"><strong>SEC timing boundary.</strong> An item 2.02 filing proves that an earnings document was filed, but its acceptance time is not automatically the earnings release time. SEC-only events remain reaction-ineligible until an independent source verifies announcement timing.</div></section>
  </>;
}
