import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { getDatabase } from "@/lib/db/database";
import type { MarketSeries } from "@/lib/domain/types";
import type { DynamicMarketProvider } from "@/lib/providers/types";
import { YahooChartProvider } from "@/lib/providers/yahoo-chart-provider";
import { MassiveMarketProvider } from "@/lib/providers/massive-market-provider";

export const WATCHLIST_TICKERS = ["NFLX", "NVDA", "AMD", "MU", "TSLA", "META", "AMZN", "GOOGL", "MSFT", "AAPL"] as const;
const REFRESH_AGE_MS = 15 * 60 * 1000;
let activeRefresh: Promise<RefreshResult> | null = null;

export interface RefreshResult {
  provider: string;
  refreshed: string[];
  skipped: string[];
  failed: Array<{ ticker: string; error: string }>;
}

function enabled() {
  return process.env.YAHOO_FINANCE_ENABLED !== "false";
}

function persistSeries(db: Database.Database, series: MarketSeries) {
  const digest = createHash("sha256").update(JSON.stringify(series.bars)).digest("hex");
  const insertBar = db.prepare(`
    INSERT INTO market_daily_bars
      (ticker,date,close,adjusted_close,volume,provider,source_id,as_of,retrieved_at,status,content_hash)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(ticker,date,provider) DO UPDATE SET
      close=excluded.close, adjusted_close=excluded.adjusted_close, volume=excluded.volume,
      source_id=excluded.source_id, as_of=excluded.as_of, retrieved_at=excluded.retrieved_at,
      status=excluded.status, content_hash=excluded.content_hash
  `);
  const insertQuote = db.prepare(`
    INSERT INTO market_price_observations
      (ticker,close,currency,as_of,published_at,first_observed_at,retrieved_at,data_cutoff,provider,source_id,raw_value,normalized_value,confidence,content_hash,status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(ticker,as_of,provider) DO UPDATE SET
      close=excluded.close, retrieved_at=excluded.retrieved_at, raw_value=excluded.raw_value,
      normalized_value=excluded.normalized_value, content_hash=excluded.content_hash, status=excluded.status
  `);

  db.transaction(() => {
    for (const bar of series.bars) {
      insertBar.run(
        series.ticker, bar.date, bar.close, bar.adjustedClose, bar.volume, series.provider,
        series.sourceId, bar.asOf, series.retrievedAt, series.status, digest,
      );
    }
    const stockExists = db.prepare("SELECT 1 FROM stocks WHERE ticker = ?").get(series.ticker);
    if (stockExists) {
      const raw = { ...series.quote, currency: series.currency, exchangeTimezone: series.exchangeTimezone };
      insertQuote.run(
        series.ticker, series.quote.price, series.currency, series.quote.asOf, series.quote.asOf,
        series.retrievedAt, series.retrievedAt, series.retrievedAt, series.provider, series.sourceId,
        JSON.stringify(raw), JSON.stringify(series.quote.price), 0.7, digest, series.status,
      );
    }
  })();
}

function isFresh(db: Database.Database, ticker: string, nowMs: number) {
  const row = db.prepare("SELECT MAX(retrieved_at) AS retrieved_at FROM market_daily_bars WHERE ticker = ?").get(ticker) as { retrieved_at: string | null };
  return row.retrieved_at ? nowMs - Date.parse(row.retrieved_at) < REFRESH_AGE_MS : false;
}

function updateSourceStatus(db: Database.Database, result: RefreshResult, retrievedAt: string | null, provider: DynamicMarketProvider) {
  const hasSuccess = result.refreshed.length > 0 || result.skipped.length > 0;
  const isMassive = provider.id === "massive-rest";
  const description = hasSuccess
    ? isMassive
      ? "Dynamic split-adjusted bars and latest trades from Massive. LIVE requires explicit real-time entitlement configuration."
      : "Dynamic split-adjusted daily bars and quote snapshots. Yahoo is an unofficial fallback and is never labelled LIVE."
    : `Dynamic refresh unavailable: ${result.failed[0]?.error ?? "provider disabled"}`;
  db.prepare(`
    INSERT INTO source_status (id,category,provider,status,configured,last_retrieved_at,description,env_var)
    VALUES ('price-dynamic','Market prices',?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET status=excluded.status, configured=excluded.configured,
      provider=excluded.provider, last_retrieved_at=excluded.last_retrieved_at,
      description=excluded.description, env_var=excluded.env_var
  `).run(
    isMassive ? "Massive Stocks REST" : "Yahoo Finance Chart fallback",
    hasSuccess ? (isMassive && process.env.MASSIVE_REALTIME_ENTITLED === "true" ? "LIVE" : "DELAYED") : "MISSING",
    isMassive ? 1 : enabled() ? 1 : 0, retrievedAt, description,
    isMassive ? "MASSIVE_API_KEY" : "YAHOO_FINANCE_ENABLED",
  );
}

function configuredProvider(): DynamicMarketProvider {
  if (process.env.MASSIVE_API_KEY) {
    return new MassiveMarketProvider(process.env.MASSIVE_API_KEY, process.env.MASSIVE_REALTIME_ENTITLED === "true");
  }
  return new YahooChartProvider();
}

export async function refreshMarketData(options: {
  tickers?: string[];
  force?: boolean;
  db?: Database.Database;
  provider?: DynamicMarketProvider;
} = {}): Promise<RefreshResult> {
  const db = options.db ?? getDatabase();
  const provider = options.provider ?? configuredProvider();
  const requested = [...new Set([...(options.tickers ?? WATCHLIST_TICKERS), "SPY"])];
  const result: RefreshResult = { provider: provider.id, refreshed: [], skipped: [], failed: [] };
  if (!enabled() && !options.provider) {
    requested.forEach((ticker) => result.failed.push({ ticker, error: "Yahoo fallback disabled" }));
    updateSourceStatus(db, result, null, provider);
    return result;
  }

  const nowMs = Date.now();
  await Promise.all(requested.map(async (ticker) => {
    if (!options.force && isFresh(db, ticker, nowMs)) {
      result.skipped.push(ticker);
      return;
    }
    try {
      const series = await provider.getSeries(ticker);
      persistSeries(db, series);
      result.refreshed.push(ticker);
    } catch (error) {
      result.failed.push({ ticker, error: error instanceof Error ? error.message : "Unknown provider error" });
    }
  }));
  const retrieved = db.prepare("SELECT MAX(retrieved_at) AS value FROM market_daily_bars").get() as { value: string | null };
  updateSourceStatus(db, result, retrieved.value, provider);
  return result;
}

export function refreshMarketDataOnce(options: Parameters<typeof refreshMarketData>[0] = {}) {
  if (!activeRefresh) activeRefresh = refreshMarketData(options).finally(() => { activeRefresh = null; });
  return activeRefresh;
}
