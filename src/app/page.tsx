import Link from "next/link";
import { Metric } from "@/components/metric";
import { RefreshMarketDataButton } from "@/components/refresh-market-data-button";
import { StatusBadge } from "@/components/status-badge";
import { WatchlistTable, type WatchlistRow } from "@/components/watchlist-table";
import { generateBaseline } from "@/lib/forecast/generator";
import { dateTime, pct, probability } from "@/lib/format";
import { researchRepository } from "@/lib/repositories/research-repository";
import { refreshMarketDataOnce } from "@/lib/market-data/refresh";
import { DEMO_AS_OF } from "@/lib/seed";
import type { MomentumFeatures } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

const missingMomentum: MomentumFeatures = {
  return5d: null, return20d: null, return60d: null, return120d: null, return200d: null,
  return252d: null, relative60d: null, distanceMa20: null, distanceMa50: null,
  distanceMa200: null, regime5y: "MISSING",
};

export default async function OverviewPage() {
  const refresh = await refreshMarketDataOnce();
  const rows: WatchlistRow[] = researchRepository.listStocks().map((stock) => {
    const forecastAvailable = stock.nextEarningsStatus !== "MISSING";
    const cutoff = forecastAvailable
      ? new Date(Date.parse(stock.nextEarningsAt) - 60 * 60 * 1000).toISOString()
      : stock.priceRetrievedAt;
    const snapshot = researchRepository.buildSnapshot(stock.ticker, cutoff);
    const forecast = generateBaseline(snapshot);
    const historyStatus = snapshot.observations[1]?.status ?? "MISSING";
    const dataQuality = historyStatus === "LIVE" ? 0.65 : historyStatus === "DELAYED" ? 0.55 : 0.2;
    const momentum = historyStatus === "LIVE" || historyStatus === "DELAYED" ? snapshot.momentum : missingMomentum;
    return { ...stock, dataQuality, historyStatus, momentum, probabilityUp: forecast.probabilityUp, confidence: forecast.confidence, forecastAvailable };
  });
  const upcoming = rows.filter((row) => row.nextEarningsStatus !== "MISSING").sort((a, b) => Date.parse(a.nextEarningsAt) - Date.parse(b.nextEarningsAt))[0];
  const conviction = rows.filter((row) => row.forecastAvailable).sort((a, b) => Math.abs(b.probabilityUp - .5) - Math.abs(a.probabilityUp - .5))[0];
  const attention = [...rows].sort((a, b) => (b.socialZScore ?? -99) - (a.socialZScore ?? -99))[0];
  const averageQuality = rows.reduce((sum, row) => sum + row.dataQuality, 0) / rows.length;
  const demoResearchTime = Date.parse(DEMO_AS_OF);

  return (
    <>
      <header className="page-header">
        <div><span className="eyebrow">Pre-earnings watchlist · 10 names</span><h1>Research overview</h1><p>Market-derived columns use split-adjusted provider history when available. Earnings, options, narrative, social, and forecasts remain demonstrations.</p></div>
        <div className="toolbar"><RefreshMarketDataButton /><StatusBadge status="BASELINE" /></div>
      </header>

      <div className="callout"><strong>Market data status.</strong> {refresh.refreshed.length > 0 || refresh.skipped.length > 0
        ? `${refresh.refreshed.length} symbols refreshed, ${refresh.skipped.length} cached. Yahoo fallback data is DELAYED/unofficial, not guaranteed real-time.`
        : `Dynamic refresh is unavailable (${refresh.failed[0]?.error ?? "provider disabled"}). Market-derived rows remain visibly DEMO; they must not be treated as current market facts.`}</div>

      <section className="summary-grid" aria-label="Priority research summary">
        <div className="summary-block">
          <span className="eyebrow">Next report</span>
          {upcoming ? <><div className="headline-row"><h2><Link href={`/stocks/${upcoming.ticker}`}>{upcoming.ticker}</Link></h2><StatusBadge status={upcoming.nextEarningsStatus} /></div>
          <div className="headline-number">{dateTime(upcoming.nextEarningsAt)}</div>
          <p>{upcoming.companyName}, earnings {upcoming.releaseTiming === "AMC" ? "after market close" : "before market open"}. Options imply {pct(upcoming.impliedMove)}.</p></> : <div className="empty-state"><strong>No upcoming earnings verified</strong>Calendar provider required.</div>}
        </div>
        <div className="summary-block">
          <span className="eyebrow">Highest baseline conviction</span>
          <div className="headline-row"><h2>{conviction.ticker}</h2><span className={conviction.probabilityUp >= .5 ? "tone-positive mono" : "tone-negative mono"}>{conviction.probabilityUp >= .5 ? "UP" : "DOWN"}</span></div>
          <div className="headline-number">{probability(Math.max(conviction.probabilityUp, 1 - conviction.probabilityUp))}</div>
          <p>Untrained directional probability, confidence {probability(conviction.confidence)}. No claim of predictive edge.</p>
        </div>
        <div className="summary-block">
          <span className="eyebrow">Attention acceleration</span>
          <div className="headline-row"><h2>{attention.ticker}</h2><StatusBadge status="EXPERIMENTAL" /></div>
          <div className="headline-number">{attention.socialZScore?.toFixed(1)}σ</div>
          <p>Demo mention volume versus a synthetic 30-day baseline. Social weight in forecast: 0.</p>
        </div>
      </section>

      <div className="metric-grid" aria-label="Watchlist summary metrics">
        <Metric label="Names reporting within 14 days" value={rows.filter((row) => row.nextEarningsStatus !== "MISSING" && Date.parse(row.nextEarningsAt) < demoResearchTime + 14 * 86_400_000).length} detail="Based on explicitly labelled demo calendar" />
        <Metric label="Largest implied move" value={pct(Math.max(...rows.map((row) => row.impliedMove ?? 0)))} detail="TSLA demo options snapshot" tone="warning" />
        <Metric label="Average data quality" value={probability(averageQuality)} detail="Demo completeness, not truth accuracy" />
        <Metric label="Live integrations" value="0 / 7" detail="Provider contracts ready" />
      </div>

      <section className="section">
        <div className="section-heading"><h2>Watchlist matrix</h2><p>Sort, filter, and open a ticker for the full research record.</p></div>
        <WatchlistTable rows={rows} />
      </section>
    </>
  );
}
