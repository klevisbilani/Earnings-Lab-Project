import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForecastPanel } from "@/components/forecast-panel";
import { LockForecastButton } from "@/components/lock-forecast-button";
import { Metric } from "@/components/metric";
import { NarrativePanel } from "@/components/narrative-panel";
import { PriceChart, type ChartPoint } from "@/components/price-chart";
import { StatusBadge } from "@/components/status-badge";
import { RefreshMarketDataButton } from "@/components/refresh-market-data-button";
import { ManagementProgressionPanel } from "@/components/management-progression-panel";
import { EarningsSetupPanel } from "@/components/earnings-setup-panel";
import { EarningsReactionPanel } from "@/components/earnings-reaction-panel";
import { generateBaseline } from "@/lib/forecast/generator";
import { compact, dateTime, money, pct, probability, shortDate } from "@/lib/format";
import { researchRepository } from "@/lib/repositories/research-repository";
import { refreshMarketDataOnce } from "@/lib/market-data/refresh";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return ["NFLX", "NVDA", "AMD", "MU", "TSLA", "META", "AMZN", "GOOGL", "MSFT", "AAPL"].map((ticker) => ({ ticker }));
}

export async function generateMetadata({ params }: { params: Promise<{ ticker: string }> }): Promise<Metadata> {
  const { ticker } = await params;
  return { title: `${ticker.toUpperCase()} research` };
}

function movingAverage(values: number[], index: number, days: number) {
  if (index < days - 1) return null;
  return values.slice(index - days + 1, index + 1).reduce((sum, value) => sum + value, 0) / days;
}

export default async function StockPage({ params }: { params: Promise<{ ticker: string }> }) {
  const ticker = (await params).ticker.toUpperCase();
  const refresh = await refreshMarketDataOnce({ tickers: [ticker] });
  const stock = researchRepository.getStock(ticker);
  if (!stock) notFound();
  const prices = researchRepository.getPrices(ticker);
  const closeValues = prices.map((point) => point.close);
  const dailyChart: ChartPoint[] = prices.map((point, index) => ({ date: point.date, close: Number(point.close.toFixed(2)), volume: point.volume, ma50: movingAverage(closeValues, index, 50), ma200: movingAverage(closeValues, index, 200) }));
  const hasUpcomingEarnings = stock.nextEarningsStatus !== "MISSING";
  const cutoffAt = hasUpcomingEarnings
    ? new Date(Date.parse(stock.nextEarningsAt) - 60 * 60 * 1000).toISOString()
    : stock.priceRetrievedAt;
  const snapshot = researchRepository.buildSnapshot(ticker, cutoffAt);
  const forecast = generateBaseline(snapshot);
  const events = researchRepository.getEarningsEvents(ticker);
  const topics = researchRepository.getNarratives(ticker);
  const social = researchRepository.getSocial(ticker);
  const managementStatements = researchRepository.getManagementStatements(ticker);
  const latestVerifiedStatement = managementStatements[0] ?? null;
  const earningsSetup = researchRepository.getEarningsSetupSummary(ticker);
  const earningsReactions = researchRepository.getEarningsReactions(ticker);
  const m = snapshot.momentum;
  const demoObservation = snapshot.observations.find((observation) => observation.status === "DEMO")!;
  const historyObservation = snapshot.observations[1];
  const historyIsProviderData = historyObservation?.status === "DELAYED" || historyObservation?.status === "LIVE";
  const displayMomentum = historyIsProviderData ? m : {
    return5d: null, return20d: null, return60d: null, return120d: null, return200d: null,
    return252d: null, relative60d: null, distanceMa20: null, distanceMa50: null,
    distanceMa200: null, regime5y: "MISSING" as const,
  };

  return (
    <>
      <header className="page-header">
        <div><span className="eyebrow">{stock.sector} · {stock.ticker}</span><h1>{stock.companyName}</h1><p>{money(stock.price)} {stock.priceStatus.toLowerCase()} quote as of {dateTime(stock.priceAsOf)}. Price-derived metrics are {historyIsProviderData ? "calculated from split-adjusted provider bars" : "still demonstration-only because refresh failed"}.</p></div>
        <div className="toolbar"><RefreshMarketDataButton /><StatusBadge status={historyObservation?.status ?? "MISSING"} /><StatusBadge status="BASELINE" />{hasUpcomingEarnings ? <LockForecastButton ticker={ticker} cutoffAt={cutoffAt} /> : null}</div>
      </header>
      {refresh.failed.some((item) => item.ticker === ticker) ? <div className="callout"><strong>Dynamic market refresh unavailable.</strong> {refresh.failed.find((item) => item.ticker === ticker)?.error}. The chart and derived metrics are labelled DEMO and are not current market facts.</div> : null}
      <div className="metric-grid">
        <Metric label="Next earnings" value={hasUpcomingEarnings ? shortDate(stock.nextEarningsAt) : "MISSING"} detail={hasUpcomingEarnings ? `Earnings results · ${stock.releaseTiming === "AMC" ? "after market" : "before market"} · ${stock.nextEarningsStatus}` : latestVerifiedStatement ? `Not announced · latest verified earnings ${shortDate(latestVerifiedStatement.publishedAt)}` : "Not announced by a verified source"} />
        <Metric label="Directional call" value={hasUpcomingEarnings ? `${forecast.directionalCall} ${probability(Math.max(forecast.probabilityUp, forecast.probabilityDown))}` : "NOT AVAILABLE"} detail={hasUpcomingEarnings ? `Confidence ${probability(forecast.confidence)}` : "No upcoming earnings cutoff"} tone={hasUpcomingEarnings ? forecast.directionalCall === "UP" ? "positive" : "negative" : undefined} />
        <Metric label="Options-implied move" value={hasUpcomingEarnings ? pct(stock.impliedMove) : "MISSING"} detail={hasUpcomingEarnings ? "Demonstration snapshot" : "No upcoming earnings event"} tone={hasUpcomingEarnings ? "warning" : undefined} />
        <Metric label="Five-year regime" value={displayMomentum.regime5y} detail={`1Y ${pct(displayMomentum.return252d)}`} />
      </div>

      <section className="section">
        <div className="panel">
          <div className="panel-header"><div><span className="eyebrow">{historyIsProviderData ? "Proportionate price and volume history" : "Synthetic daily price and volume"}</span><h2>Price, volume and trend context</h2></div><StatusBadge status={historyObservation?.status ?? "MISSING"} /></div>
          {historyIsProviderData ? <PriceChart data={dailyChart} ticker={ticker} /> : <div className="empty-state"><strong>Verified price history unavailable</strong>The synthetic path has been hidden. Refresh with network access or configure Massive to populate this chart.</div>}
          <div className="metric-grid">
            <Metric label="5D momentum" value={pct(displayMomentum.return5d)} tone={(displayMomentum.return5d ?? 0) >= 0 ? "positive" : "negative"} />
            <Metric label="20D / 60D" value={`${pct(displayMomentum.return20d)} / ${pct(displayMomentum.return60d)}`} />
            <Metric label="120D / 200D" value={`${pct(displayMomentum.return120d)} / ${pct(displayMomentum.return200d)}`} />
            <Metric label="Relative 60D" value={pct(displayMomentum.relative60d)} detail={historyIsProviderData ? "Versus split-adjusted SPY" : "Awaiting verified history"} />
          </div>
        </div>
      </section>

      <section className="section"><EarningsReactionPanel observations={earningsReactions} /></section>

      <section className="section"><EarningsSetupPanel summary={earningsSetup} /></section>

      <section className="detail-grid">
        {hasUpcomingEarnings ? <ForecastPanel forecast={forecast} /> : <div className="panel"><div className="panel-header"><div><span className="eyebrow">Direction and magnitude</span><h2>Pre-earnings forecast unavailable</h2></div><StatusBadge status="NOT AVAILABLE" /></div><div className="empty-state"><strong>No upcoming earnings event is verified</strong>A new forecast cannot be locked until an announcement date and release session are available before the cutoff.</div></div>}
        <div className="panel">
          <div className="panel-header"><div><span className="eyebrow">Upcoming event</span><h2>Expectations and positioning</h2></div><StatusBadge status="DEMO" /></div>
          <dl className="detail-list">
            <div className="detail-row"><dt>Event type</dt><dd>{hasUpcomingEarnings ? "Earnings results" : "MISSING"}</dd></div>
            <div className="detail-row"><dt>Announcement</dt><dd>{hasUpcomingEarnings ? dateTime(stock.nextEarningsAt) : "MISSING"}</dd></div>
            <div className="detail-row"><dt>Calendar status</dt><dd><StatusBadge status={stock.nextEarningsStatus} /></dd></div>
            {!hasUpcomingEarnings && latestVerifiedStatement ? <div className="detail-row"><dt>Latest verified earnings</dt><dd><a href={latestVerifiedStatement.sourceUrl} target="_blank" rel="noreferrer">{latestVerifiedStatement.fiscalQuarter} · {dateTime(latestVerifiedStatement.publishedAt)}</a></dd></div> : null}
            <div className="detail-row"><dt>Consensus EPS</dt><dd className="mono">{hasUpcomingEarnings ? money(stock.analystEps) : "MISSING"}</dd></div>
            <div className="detail-row"><dt>Consensus revenue</dt><dd className="mono">{hasUpcomingEarnings && stock.analystRevenue ? `$${compact(stock.analystRevenue * 1_000_000)}` : "MISSING"}</dd></div>
            <div className="detail-row"><dt>Revision trend</dt><dd className="mono">{hasUpcomingEarnings ? pct(stock.analystRevision) : "MISSING"}</dd></div>
            <div className="detail-row"><dt>EPS-beat probability</dt><dd className="mono">{hasUpcomingEarnings ? probability(forecast.epsBeatProbability) : "MISSING"} {hasUpcomingEarnings ? <span className="cell-sub">neutral baseline</span> : null}</dd></div>
            <div className="detail-row"><dt>Revenue-beat probability</dt><dd className="mono">{hasUpcomingEarnings ? probability(forecast.revenueBeatProbability) : "MISSING"} {hasUpcomingEarnings ? <span className="cell-sub">neutral baseline</span> : null}</dd></div>
            <div className="detail-row"><dt>Prediction contract</dt><dd>{stock.predictionQuestion ?? <span className="missing">MISSING</span>}</dd></div>
            <div className="detail-row"><dt>Contract probability</dt><dd className="mono">{probability(stock.predictionUpProbability)}</dd></div>
          </dl>
          {stock.predictionQuestion && !stock.predictionQuestion.toLowerCase().includes("close higher") ? <div className="callout" style={{ marginTop: 12 }}><strong>Excluded from direction.</strong> The contract resolves to a different fundamental question.</div> : null}
        </div>
      </section>

      <section className="section"><NarrativePanel topics={topics} social={social} /></section>

      <ManagementProgressionPanel statements={managementStatements} />

      <section className="section">
        <div className="section-heading"><h2>Historical earnings-event demonstrations</h2><p>Estimates and options are null because no legitimate historical provider is configured.</p></div>
        <div className="table-wrap"><table><thead><tr><th>Fiscal period</th><th>Announcement</th><th>Cutoff</th><th>Prior close</th><th>EPS estimate</th><th>EPS actual</th><th>Revenue estimate</th><th>Implied</th><th>After hours</th><th>Next open</th><th>Next close</th><th>5 sessions</th><th>Reversed</th><th>Mode</th></tr></thead><tbody>
          {events.map((event) => <tr key={event.id}><td className="mono">{event.fiscalQuarter}</td><td>{shortDate(event.announcementAt)}</td><td>{dateTime(event.forecastCutoffAt)}</td><td className="mono">{money(event.previousClose)}</td><td className="missing">{event.consensusEps ?? "MISSING"}</td><td className="missing">{event.reportedEps ?? "MISSING"}</td><td className="missing">{event.consensusRevenue ?? "MISSING"}</td><td className="missing">{event.impliedMove ?? "MISSING"}</td><td className="numeric">{pct(event.afterHoursReturn)}</td><td className="numeric">{pct(event.nextOpenReturn)}</td><td className="numeric">{pct(event.nextCloseReturn)}</td><td className="numeric">{pct(event.fiveSessionReturn)}</td><td>{event.initialReactionReversed ? "YES" : "NO"}</td><td><StatusBadge status={event.provenance.status} /></td></tr>)}
        </tbody></table></div>
      </section>

      <section className="section">
        <div className="section-heading"><h2>Data sources and timestamps</h2><p>Forecast input boundary</p></div>
        <div className="panel"><dl className="detail-list"><div className="detail-row"><dt>Latest quote provider</dt><dd>{stock.priceProvider}</dd></div><div className="detail-row"><dt>Latest quote as of</dt><dd className="mono">{dateTime(stock.priceAsOf)} · <StatusBadge status={stock.priceStatus} /></dd></div><div className="detail-row"><dt>Price source</dt><dd><a href={stock.priceSourceId} target="_blank" rel="noreferrer">Source record</a></dd></div><div className="detail-row"><dt>Price-history provider</dt><dd>{historyObservation?.provider ?? "MISSING"} · <StatusBadge status={historyObservation?.status ?? "MISSING"} /></dd></div><div className="detail-row"><dt>Demo feature provider</dt><dd>Earnings Lab deterministic demo</dd></div><div className="detail-row"><dt>Demo features retrieved</dt><dd className="mono">{dateTime(demoObservation?.retrievedAt ?? null)}</dd></div><div className="detail-row"><dt>Forecast data cutoff</dt><dd className="mono">{dateTime(historyObservation?.dataCutoff ?? null)}</dd></div><div className="detail-row"><dt>Observations</dt><dd className="mono">1 quote · {prices.length} {historyIsProviderData ? "split-adjusted provider" : "demo"} price points · {events.length} event demonstrations</dd></div></dl></div>
      </section>
    </>
  );
}
