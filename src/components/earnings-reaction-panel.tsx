import { StatusBadge } from "@/components/status-badge";
import type { EarningsReactionObservation } from "@/lib/earnings/types";
import { compact, dateTime, money, pct } from "@/lib/format";

function ReactionValue({ label, price, value }: { label: string; price: number | null; value: number | null }) {
  return <div className="reaction-step"><span>{label}</span><strong>{money(price)}</strong><small className={value === null ? "missing" : value >= 0 ? "tone-positive" : "tone-negative"}>{pct(value)}</small></div>;
}

function RangeValue({ label, low, lowReturn, high, highReturn }: { label: string; low: number | null; lowReturn: number | null; high: number | null; highReturn: number | null }) {
  return <div className="reaction-range"><span>{label}</span><div><strong>{money(low)} <small className={lowReturn === null ? "missing" : lowReturn >= 0 ? "tone-positive" : "tone-negative"}>{pct(lowReturn)}</small></strong><i>to</i><strong>{money(high)} <small className={highReturn === null ? "missing" : highReturn >= 0 ? "tone-positive" : "tone-negative"}>{pct(highReturn)}</small></strong></div></div>;
}

export function EarningsReactionPanel({ observations }: { observations: EarningsReactionObservation[] }) {
  const latest = observations[0];
  if (!latest) return <div className="panel"><div className="panel-header"><div><span className="eyebrow">Outcome evidence</span><h2>Earnings reaction path</h2></div><StatusBadge status="MISSING" /></div><div className="empty-state"><strong>No legitimate intraday reaction collected</strong><p>Run <span className="mono">npm run refresh:reactions</span>. Recent events use the delayed Yahoo fallback; historical backfill requires <span className="mono">MASSIVE_API_KEY</span>.</p></div></div>;

  const m = latest.metrics;
  const sessionLabel = m.reactionSession === "AFTER_HOURS" ? "After hours" : "Pre-market";
  return <div className="panel reaction-panel">
    <div className="panel-header"><div><span className="eyebrow">Outcome evidence · {sessionLabel}</span><h2>Earnings reaction path</h2></div><StatusBadge status={latest.status} /></div>
    <div className="reaction-event-meta"><div><span>Earnings results</span><strong>{dateTime(latest.announcementAt)}</strong></div><div><span>Reference</span><strong>Previous regular close {money(m.previousClose)}</strong></div></div>
    <div className="reaction-path" aria-label={`${sessionLabel} and next-session price reaction`}>
      <ReactionValue label="Previous close" price={m.previousClose} value={0} />
      <ReactionValue label="First 5 min" price={m.firstFiveMinutePrice} value={m.firstFiveMinuteReturn} />
      <ReactionValue label="First 30 min" price={m.thirtyMinuteVwap} value={m.thirtyMinuteReturn} />
      <ReactionValue label={`${sessionLabel} close`} price={m.extendedHoursClose} value={m.extendedHoursReturn} />
      <ReactionValue label="Next open" price={m.nextOpen} value={m.nextOpenReturn} />
      <ReactionValue label="Next close" price={m.nextClose} value={m.nextCloseReturn} />
    </div>
    <div className="reaction-ranges">
      <RangeValue label={`${sessionLabel} low to high`} low={m.extendedHoursLow} lowReturn={m.extendedHoursLowReturn} high={m.extendedHoursHigh} highReturn={m.extendedHoursHighReturn} />
      <RangeValue label="Next-session low to high" low={m.nextSessionLow} lowReturn={m.nextSessionLowReturn} high={m.nextSessionHigh} highReturn={m.nextSessionHighReturn} />
      <div className="reaction-volume"><span>{sessionLabel} volume</span><strong>{compact(m.extendedHoursVolume)}</strong></div>
    </div>
    <p className="reaction-method">First 30 minutes is volume-weighted across the first six five-minute bars. All returns use the previous regular-session close. Thin extended-hours trading may be noisy.</p>
    <div className="reaction-provenance"><span>{latest.provider} · retrieved {dateTime(latest.retrievedAt)} · {latest.rawBars.length} five-minute bars</span><div><a href={latest.eventSourceUrl} target="_blank" rel="noreferrer">Earnings source</a><a href={latest.sourceId} target="_blank" rel="noreferrer">Market-data source</a></div></div>
    {observations.length > 1 ? <details className="reaction-history"><summary>Earlier collected reactions · {observations.length - 1}</summary><div>{observations.slice(1).map((observation) => <a href={observation.eventSourceUrl} target="_blank" rel="noreferrer" key={observation.id}><span>{dateTime(observation.announcementAt)}</span><strong className={(observation.metrics.nextCloseReturn ?? 0) >= 0 ? "tone-positive" : "tone-negative"}>{pct(observation.metrics.nextCloseReturn)}</strong></a>)}</div></details> : null}
  </div>;
}
