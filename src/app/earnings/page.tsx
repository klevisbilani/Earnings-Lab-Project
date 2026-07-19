import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { dateTime, money, pct, shortDate } from "@/lib/format";
import { researchRepository } from "@/lib/repositories/research-repository";

export const metadata = { title: "Earnings calendar" };
export const dynamic = "force-dynamic";

export default function EarningsPage() {
  const stocks = researchRepository.listStocks();
  const events = researchRepository.getEarningsEvents();
  const verifiedEvents = researchRepository.getVerifiedEvents();
  return <>
    <header className="page-header"><div><span className="eyebrow">Calendar and event archive</span><h1>Earnings events</h1><p>Verified SEC filing evidence is separated from demonstration schedules and reaction paths. Historical estimates and options remain missing without legitimate providers.</p></div><StatusBadge status={verifiedEvents.length > 0 ? "LIVE" : "DEMO"} /></header>
    <section className="section">
      <div className="section-heading"><h2>Upcoming earnings</h2><p>{stocks.length} watchlist companies · event type shown explicitly</p></div>
      <div className="table-wrap"><table><thead><tr><th>Ticker</th><th>Company</th><th>Event type</th><th>Announcement</th><th>Session</th><th>Calendar status</th><th>Delayed close</th><th>Demo implied move</th></tr></thead><tbody>{stocks.map((stock) => <tr key={stock.ticker}><td className="ticker-cell"><Link className="table-link" href={`/stocks/${stock.ticker}`}><strong>{stock.ticker}</strong></Link></td><td>{stock.companyName}</td><td>Earnings results</td><td>{stock.nextEarningsStatus === "MISSING" ? <span className="missing">MISSING</span> : dateTime(stock.nextEarningsAt)}</td><td>{stock.nextEarningsStatus === "MISSING" ? <span className="missing">MISSING</span> : stock.releaseTiming === "AMC" ? "After market" : "Before market"}</td><td><StatusBadge status={stock.nextEarningsStatus} /></td><td><div className="cell-stack"><span className="numeric">{money(stock.price)}</span><span className="cell-sub">{dateTime(stock.priceAsOf)}</span></div></td><td className="numeric">{stock.nextEarningsStatus === "MISSING" ? "MISSING" : pct(stock.impliedMove)}</td></tr>)}</tbody></table></div>
    </section>
    <section className="section">
      <div className="section-heading"><h2>Verified filing events</h2><p>{verifiedEvents.length} immutable observations</p></div>
      {verifiedEvents.length > 0 ? <div className="table-wrap"><table><thead><tr><th>Company</th><th>Fiscal period</th><th>SEC accepted</th><th>Announcement</th><th>Timing basis</th><th>Reaction eligible</th><th>Provider</th><th>Source</th></tr></thead><tbody>{verifiedEvents.map((event) => <tr key={event.id}><td className="ticker-cell"><Link className="table-link" href={`/stocks/${event.ticker}`}><strong>{event.ticker}</strong></Link></td><td className="mono">{event.fiscalPeriod ?? "MISSING"}</td><td>{dateTime(event.filingAcceptedAt)}</td><td className="missing">{event.announcementAt ? dateTime(event.announcementAt) : "MISSING"}</td><td className="mono">{event.timingBasis.replaceAll("_", " ")}</td><td>{event.reactionEligible ? "YES" : "NO"}</td><td><StatusBadge status={event.provenance.status} /></td><td><a href={event.sourceUrl} target="_blank" rel="noreferrer">SEC filing</a></td></tr>)}</tbody></table></div> : <div className="empty-state"><strong>No verified filing events collected</strong>Configure a real SEC user agent and run <span className="mono">npm run refresh:earnings</span>. Demonstration rows remain separate below.</div>}
    </section>
    <section className="section">
      <details className="demo-archive">
        <summary>Demonstration event rows · {events.length} records · not a performance backtest</summary>
        <div className="table-wrap"><table><thead><tr><th>Company</th><th>Fiscal period</th><th>Announcement</th><th>Forecast cutoff</th><th>Previous close</th><th>EPS surprise</th><th>Revenue surprise</th><th>After hours</th><th>Next open</th><th>Next close</th><th>Five sessions</th><th>Reversal</th><th>Provenance</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td className="ticker-cell"><Link className="table-link" href={`/stocks/${event.ticker}`}><strong>{event.ticker}</strong></Link></td><td className="mono">{event.fiscalQuarter}</td><td>{shortDate(event.announcementAt)}</td><td>{dateTime(event.forecastCutoffAt)}</td><td className="numeric">{money(event.previousClose)}</td><td className="missing">{event.epsSurprise === null ? "MISSING" : pct(event.epsSurprise)}</td><td className="missing">{event.revenueSurprise === null ? "MISSING" : pct(event.revenueSurprise)}</td><td className="numeric">{pct(event.afterHoursReturn)}</td><td className="numeric">{pct(event.nextOpenReturn)}</td><td className="numeric">{pct(event.nextCloseReturn)}</td><td className="numeric">{pct(event.fiveSessionReturn)}</td><td>{event.initialReactionReversed ? "YES" : "NO"}</td><td><StatusBadge status={event.provenance.status} /></td></tr>)}</tbody></table></div>
      </details>
    </section>
  </>;
}
