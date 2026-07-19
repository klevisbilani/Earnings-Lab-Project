import type { DataStatus, DisplayMarketSeries, MarketSeries } from "@/lib/domain/types";
import type { EventWindowSeries } from "@/lib/earnings/types";
import type { ChartRange } from "@/lib/chart-ranges";
import type { DynamicMarketProvider } from "@/lib/providers/types";

type FetchLike = typeof fetch;

export type YahooChartResponse = {
  chart?: {
    error?: { code?: string; description?: string } | null;
    result?: Array<{
      meta?: {
        currency?: string;
        exchangeTimezoneName?: string;
        regularMarketPrice?: number;
        regularMarketTime?: number;
        exchangeDataDelayedBy?: number;
        marketState?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
        adjclose?: Array<{ adjclose?: Array<number | null> }>;
      };
    }>;
  };
};

export const yahooChartUrl = (ticker: string) =>
  `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5y&interval=1d&events=div%2Csplits&includeAdjustedClose=true`;

const intradayParameters: Record<"1D" | "5D" | "1M", { range: string; interval: DisplayMarketSeries["interval"] }> = {
  "1D": { range: "1d", interval: "5m" },
  "5D": { range: "5d", interval: "15m" },
  "1M": { range: "1mo", interval: "1h" },
};

export function isIntradayChartRange(range: ChartRange): range is "1D" | "5D" | "1M" {
  return range in intradayParameters;
}

export const yahooIntradayChartUrl = (ticker: string, range: "1D" | "5D" | "1M") => {
  const query = intradayParameters[range];
  const parameters = new URLSearchParams({ range: query.range, interval: query.interval, includePrePost: "false", events: "div,splits" });
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?${parameters}`;
};

export const yahooEventWindowUrl = (ticker: string, announcementAt: string) => {
  const eventMs = Date.parse(announcementAt);
  if (!Number.isFinite(eventMs)) throw new Error("Invalid earnings announcement timestamp");
  const parameters = new URLSearchParams({
    period1: String(Math.floor((eventMs - 24 * 60 * 60 * 1000) / 1000)),
    period2: String(Math.floor((eventMs + 48 * 60 * 60 * 1000) / 1000)),
    interval: "5m",
    includePrePost: "true",
    events: "div,splits",
  });
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?${parameters}`;
};

export function parseYahooChart(ticker: string, payload: YahooChartResponse, retrievedAt: string): MarketSeries {
  const result = payload.chart?.result?.[0];
  const error = payload.chart?.error;
  if (!result || error) throw new Error(error?.description ?? `No Yahoo chart data for ${ticker}`);

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const adjusted = result.indicators?.adjclose?.[0]?.adjclose ?? [];
  const volumes = result.indicators?.quote?.[0]?.volume ?? [];
  const bars = timestamps.flatMap((timestamp, index) => {
    const close = closes[index];
    const adjustedClose = adjusted[index] ?? close;
    if (!Number.isFinite(close) || !Number.isFinite(adjustedClose)) return [];
    return [{
      date: new Date(timestamp * 1000).toISOString().slice(0, 10),
      asOf: new Date(timestamp * 1000).toISOString(),
      close: Number(close),
      adjustedClose: Number(adjustedClose),
      volume: Number.isFinite(volumes[index]) ? Number(volumes[index]) : 0,
    }];
  });
  if (bars.length < 2) throw new Error(`Insufficient Yahoo chart data for ${ticker}`);

  const meta = result.meta ?? {};
  const latest = bars.at(-1)!;
  const price = Number.isFinite(meta.regularMarketPrice) ? Number(meta.regularMarketPrice) : latest.close;
  const quoteEpoch = Number.isFinite(meta.regularMarketTime) ? Number(meta.regularMarketTime) : timestamps.at(-1)!;
  const status: DataStatus = "DELAYED";
  return {
    ticker: ticker.toUpperCase(),
    currency: meta.currency ?? "USD",
    exchangeTimezone: meta.exchangeTimezoneName ?? null,
    quote: {
      price,
      asOf: new Date(quoteEpoch * 1000).toISOString(),
      delayMinutes: Number.isFinite(meta.exchangeDataDelayedBy) ? Number(meta.exchangeDataDelayedBy) : null,
      marketState: meta.marketState ?? null,
    },
    bars,
    provider: "Yahoo Finance Chart (unofficial fallback)",
    sourceId: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/history`,
    status,
    retrievedAt,
  };
}

export function parseYahooIntradayChart(ticker: string, range: "1D" | "5D" | "1M", payload: YahooChartResponse, retrievedAt: string): DisplayMarketSeries {
  const result = payload.chart?.result?.[0];
  const error = payload.chart?.error;
  if (!result || error) throw new Error(error?.description ?? `No Yahoo intraday chart data for ${ticker}`);

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const volumes = result.indicators?.quote?.[0]?.volume ?? [];
  const bars = timestamps.flatMap((timestamp, index) => {
    const close = closes[index];
    if (!Number.isFinite(close)) return [];
    return [{
      date: new Date(timestamp * 1000).toISOString(),
      close: Number(close),
      volume: Number.isFinite(volumes[index]) ? Number(volumes[index]) : 0,
    }];
  });
  if (bars.length < 2) throw new Error(`Insufficient Yahoo intraday chart data for ${ticker}`);

  return {
    ticker: ticker.toUpperCase(),
    exchangeTimezone: result.meta?.exchangeTimezoneName ?? null,
    interval: intradayParameters[range].interval,
    bars,
    provider: "Yahoo Finance Chart (unofficial fallback)",
    sourceId: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/chart`,
    status: "DELAYED",
    retrievedAt,
  };
}

export function parseYahooEventWindow(ticker: string, payload: YahooChartResponse, retrievedAt: string): EventWindowSeries {
  const result = payload.chart?.result?.[0];
  const error = payload.chart?.error;
  if (!result || error) throw new Error(error?.description ?? `No Yahoo event-window data for ${ticker}`);
  const quote = result.indicators?.quote?.[0];
  const bars = (result.timestamp ?? []).flatMap((timestamp, index) => {
    const open = quote?.open?.[index];
    const high = quote?.high?.[index];
    const low = quote?.low?.[index];
    const close = quote?.close?.[index];
    if (![open, high, low, close].every((value) => Number.isFinite(value))) return [];
    return [{
      timestamp: new Date(timestamp * 1000).toISOString(),
      open: Number(open), high: Number(high), low: Number(low), close: Number(close),
      volume: Number.isFinite(quote?.volume?.[index]) ? Number(quote?.volume?.[index]) : 0,
      vwap: null,
      transactions: null,
    }];
  });
  if (bars.length < 2) throw new Error(`Insufficient Yahoo event-window data for ${ticker}`);
  return {
    ticker: ticker.toUpperCase(), interval: "5m", bars,
    provider: "Yahoo Finance Chart extended hours (unofficial fallback)",
    sourceId: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/chart`,
    retrievedAt, status: "DELAYED",
  };
}

export class YahooChartProvider implements DynamicMarketProvider {
  readonly id = "yahoo-chart";

  constructor(
    private readonly fetcher: FetchLike = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getSeries(ticker: string): Promise<MarketSeries> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6_000);
    try {
      const response = await this.fetcher(yahooChartUrl(ticker), {
        headers: { Accept: "application/json", "User-Agent": "EarningsLab/0.1 local-research" },
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Yahoo request failed (${response.status})`);
      const payload = JSON.parse(await response.text()) as YahooChartResponse;
      return parseYahooChart(ticker, payload, this.now().toISOString());
    } finally {
      clearTimeout(timeout);
    }
  }

  async getIntradaySeries(ticker: string, range: "1D" | "5D" | "1M"): Promise<DisplayMarketSeries> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6_000);
    try {
      const response = await this.fetcher(yahooIntradayChartUrl(ticker, range), {
        headers: { Accept: "application/json", "User-Agent": "EarningsLab/0.1 local-research" },
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Yahoo intraday request failed (${response.status})`);
      const payload = JSON.parse(await response.text()) as YahooChartResponse;
      return parseYahooIntradayChart(ticker, range, payload, this.now().toISOString());
    } finally {
      clearTimeout(timeout);
    }
  }

  async getEventWindow(ticker: string, announcementAt: string): Promise<EventWindowSeries> {
    const response = await this.fetcher(yahooEventWindowUrl(ticker, announcementAt), {
      headers: { Accept: "application/json", "User-Agent": "EarningsLab/0.1 local-research" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Yahoo event-window request failed (${response.status})`);
    return parseYahooEventWindow(ticker, JSON.parse(await response.text()) as YahooChartResponse, this.now().toISOString());
  }
}
