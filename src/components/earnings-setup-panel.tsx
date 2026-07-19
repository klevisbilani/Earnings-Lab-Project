import { StatusBadge } from "@/components/status-badge";
import type { EarningsSetupSummary } from "@/lib/earnings/types";
import { pct } from "@/lib/format";

const missing = (value: string) => value === "MISSING" ? <span className="missing">MISSING</span> : value;

export function EarningsSetupPanel({ summary }: { summary: EarningsSetupSummary }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div><span className="eyebrow">Verified historical evidence</span><h2>Earnings setup readiness</h2></div>
        <StatusBadge status={summary.verifiedEventCount > 0 ? "LIVE" : "MISSING"} />
      </div>
      <div className="setup-grid">
        <div className="setup-stat"><span>Research readiness</span><strong>{summary.readiness.replaceAll("_", " ")}</strong></div>
        <div className="setup-stat"><span>Verified / usable events</span><strong>{summary.verifiedEventCount} / {summary.usableReactionCount}</strong></div>
        <div className="setup-stat"><span>Median absolute next close</span><strong>{missing(pct(summary.medianAbsoluteNextCloseMove))}</strong></div>
        <div className="setup-stat"><span>Median absolute five sessions</span><strong>{missing(pct(summary.medianAbsoluteFiveSessionMove))}</strong></div>
        <div className="setup-stat"><span>Positive next-close rate</span><strong>{missing(pct(summary.positiveNextCloseRate))}</strong></div>
        <div className="setup-stat"><span>Initial-reaction reversal rate</span><strong>{missing(pct(summary.reversalRate))}</strong></div>
      </div>
      <p className="setup-note">{summary.evidenceNote}</p>
      <p className="cell-sub">Descriptive verified history only. It has zero forecast weight and is not a trading instruction.</p>
    </div>
  );
}
