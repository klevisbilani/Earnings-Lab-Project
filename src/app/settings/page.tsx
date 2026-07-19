import { StatusBadge } from "@/components/status-badge";
import { researchRepository } from "@/lib/repositories/research-repository";

export const metadata = { title: "Provider settings" };
export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const sources = researchRepository.listSourceStatus();
  return <>
    <header className="page-header"><div><span className="eyebrow">Local provider configuration</span><h1>Settings</h1><p>Credentials stay in your local environment. This page never displays, persists, or transmits secret values.</p></div><StatusBadge status="DEMO" /></header>
    <div className="callout"><strong>Configure locally.</strong> Copy <span className="mono">.env.example</span> to <span className="mono">.env.local</span>, add only the providers you are licensed to use, then restart the development server.</div>
    <section className="section"><div className="section-heading"><h2>Provider variables</h2><p>Presence status only</p></div><div className="form-grid">{sources.map((source) => <div className="field panel" key={source.id}><div className="panel-header" style={{ marginBottom: 5 }}><label>{source.provider}</label><StatusBadge status={source.status} /></div><input className="control mono" value={source.envVar ?? "No credential required"} readOnly aria-label={`${source.provider} environment variable`} /><span className="cell-sub">{source.description}</span></div>)}</div></section>
    <section className="section"><div className="section-heading"><h2>Collection rules</h2></div><article className="method-copy"><ul><li>Never scrape social or news sites in violation of their terms.</li><li>Store social engagement as observed at collection time, never refreshed after the event.</li><li>Retain raw and normalized values with timestamps and content hashes where permitted.</li><li>Keep unavailable values null and visibly MISSING.</li><li>Run ingestion before the declared cutoff, then lock the forecast snapshot.</li></ul></article></section>
  </>;
}
