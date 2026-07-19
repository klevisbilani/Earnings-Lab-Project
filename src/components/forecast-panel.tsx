import { StatusBadge } from "@/components/status-badge";
import { ConfidenceBreakdown } from "@/components/confidence-breakdown";
import type { ForecastOutput } from "@/lib/domain/types";
import { pct, probability } from "@/lib/format";

const position = (value: number, min: number, max: number) => `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`;

export function ForecastPanel({ forecast }: { forecast: ForecastOutput }) {
  const { q10, q25, q50, q75, q90 } = forecast.quantiles;
  const min = q10 * 1.12;
  const max = q90 * 1.12;
  return (
    <div className="panel">
      <div className="panel-header"><div><span className="eyebrow">Direction and magnitude</span><h2>Baseline forecast</h2></div><StatusBadge status="BASELINE" /></div>
      <div className="forecast-direction"><strong className={forecast.directionalCall === "UP" ? "tone-positive" : "tone-negative"}>{forecast.directionalCall}</strong><span className="mono">{forecast.confidenceLabel} evidence confidence · {probability(forecast.confidence)}</span></div>
      <div className="probability-bar" aria-label={`Uncalibrated baseline directional score: up ${probability(forecast.probabilityUp)}, down ${probability(forecast.probabilityDown)}`}>
        <div className="probability-down" style={{ width: `${forecast.probabilityDown * 100}%` }} />
        <div className="probability-up" style={{ width: `${forecast.probabilityUp * 100}%` }} />
      </div>
      <div className="bar-legend"><span>DOWN {probability(forecast.probabilityDown)}</span><span>UP {probability(forecast.probabilityUp)}</span></div>
      <p className="forecast-score-note">Uncalibrated baseline directional score, not validated odds.</p>

      <div className="section-heading" style={{ marginTop: 22 }}><h2>Return distribution</h2><p>Illustrative baseline quantiles</p></div>
      <div className="quantile">
        <div className="quantile-line" />
        <div className="quantile-band" style={{ left: position(q25, min, max), width: `calc(${position(q75, min, max)} - ${position(q25, min, max)})` }} />
        {[q10, q25, q50, q75, q90].map((value, index) => <div key={index} className="quantile-marker" style={{ left: position(value, min, max) }}><span className="quantile-label">Q{[10, 25, 50, 75, 90][index]}<br />{pct(value)}</span></div>)}
      </div>
      <div className="metric-grid" style={{ marginTop: 24 }}>
        <div className="metric"><div className="metric-label">Implied move</div><div className="metric-value">{pct(forecast.impliedAbsoluteMove)}</div></div>
        <div className="metric"><div className="metric-label">Inside band</div><div className="metric-value">{probability(forecast.probabilityInsideBand)}</div></div>
        <div className="metric"><div className="metric-label">Outside band</div><div className="metric-value">{probability(forecast.probabilityOutsideBand)}</div></div>
        <div className="metric"><div className="metric-label">Reaction path</div><StatusBadge status="NOT AVAILABLE" /></div>
      </div>
      <div className="contributions">
        {forecast.featureContributions.map((item) => {
          const magnitude = Math.min(50, Math.abs(item.contribution) * 500);
          return <div className="contribution-row" key={item.feature} title={item.note}><span>{item.feature}</span><div className="contribution-scale"><i style={item.contribution >= 0 ? { left: "50%", width: `${magnitude}%` } : { right: "50%", width: `${magnitude}%`, background: "var(--negative)" }} /></div></div>;
        })}
      </div>
      <ConfidenceBreakdown breakdown={forecast.confidenceBreakdown} confidence={forecast.confidence} />
      <p className="cell-sub" style={{ marginTop: 12 }}>Transparent, deterministic, untrained baseline. Narrative and social contributions are fixed at zero.</p>
    </div>
  );
}
