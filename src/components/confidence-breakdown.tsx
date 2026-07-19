import type { ForecastConfidenceBreakdown } from "@/lib/domain/types";
import { probability } from "@/lib/format";

export function ConfidenceBreakdown({ breakdown, confidence }: { breakdown?: ForecastConfidenceBreakdown; confidence: number }) {
  if (!breakdown) {
    return <div className="confidence-legacy"><strong>Confidence breakdown unavailable</strong><span>This locked forecast predates the evidence-assessment schema.</span></div>;
  }

  const activeItems = breakdown.items.filter((item) => item.weight > 0);
  const readyItems = activeItems.filter((item) => item.status === "READY" || item.status === "PARTIAL");

  return (
    <section className="confidence-breakdown" aria-labelledby="confidence-breakdown-title">
      <div className="confidence-breakdown-heading">
        <div><span className="eyebrow">Confidence diagnostics</span><h3 id="confidence-breakdown-title">Why confidence is {probability(confidence)}</h3></div>
        <span className="evidence-status evidence-status-untrained">{breakdown.modelMaturity.status}</span>
      </div>
      <div className="confidence-factors">
        <div>
          <span>Evidence coverage</span>
          <strong>{probability(breakdown.evidenceCoverage)}</strong>
          <progress max={1} value={breakdown.evidenceCoverage} aria-label={`Evidence coverage ${probability(breakdown.evidenceCoverage)}`} />
        </div>
        <div>
          <span>Source integrity</span>
          <strong>{probability(breakdown.sourceIntegrity)}</strong>
          <progress max={1} value={breakdown.sourceIntegrity} aria-label={`Source integrity ${probability(breakdown.sourceIntegrity)}`} />
        </div>
        <div>
          <span>Model ceiling</span>
          <strong>{probability(breakdown.modelMaturity.ceiling)}</strong>
          <small>Until held-out validation</small>
        </div>
      </div>
      <p className="confidence-limit">{breakdown.modelMaturity.reason}</p>
      <details className="confidence-evidence">
        <summary><span>Evidence checklist</span><strong>{readyItems.length} of {activeItems.length} active categories usable</strong></summary>
        <div className="confidence-evidence-list">
          {breakdown.items.map((item) => (
            <div className="confidence-evidence-row" key={item.id}>
              <div className="confidence-evidence-title"><strong>{item.label}</strong><span className={`evidence-status evidence-status-${item.status.toLowerCase()}`}>{item.status}</span></div>
              <p>{item.reason}</p>
              <small>Next: {item.nextStep}</small>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
