import type { DataStatus, MarketSeries } from "@/lib/domain/types";
import type { EventWindowSeries } from "@/lib/earnings/types";
import type { DynamicMarketProvider } from "@/lib/providers/types";

type AggregateResponse = {
  status?: string;
  adjusted?: boolean;
  results?: Array<{ o?: number; h?: number; l?: number; c: number; t: number; v: number; vw?: number; n?: number }>;
  error?: string;
};
type LastTradeResponse = { status?: string; results?: { p: number; t: number }; error?: string };

export class MassiveMarketProvider implements DynamicMarketProvider {
  readonly id = "massive-rest";

  constructor(
    private readonly apiKey: string,
    private readonly realtimeEntitled = false,
    private readonly fetcher: typeof fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getSeries(ticker: string): Promise<MarketSeries> {
    if (!this.apiKey) throw new Error("MASSIVE_API_KEY is not configured");
    const now = this.now();
    const to = now.toISOString().slice(0, 10);
    const fromDate = new Date(now);
    fromDate.setUTCFullYear(fromDate.getUTCFullYear() - 5);
    fromDate.setUTCDate(fromDate.getUTCDate() - 10);
    const from = fromDate.toISOString().slice(0, 10);
    const aggregatesUrl = `https://api.massive.com/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=50000`;
    const tradeUrl = `https://api.massive.com/v2/last/trade/${encodeURIComponent(ticker)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const headers = { Accept: "application/json", Authorization: `Bearer ${this.apiKey}` };
      const [aggregatesResponse, tradeResponse] = await Promise.all([
        this.fetcher(aggregatesUrl, { headers, cache: "no-store", signal: controller.signal }),
        this.fetcher(tradeUrl, { headers, cache: "no-store", signal: controller.signal }),
      ]);
      if (!aggregatesResponse.ok || !tradeResponse.ok) {
        throw new Error(`Massive request failed (${aggregatesResponse.status}/${tradeResponse.status})`);
      }
      const aggregates = await aggregatesResponse.json() as AggregateResponse;
      const trade = await tradeResponse.json() as LastTradeResponse;
      if (aggregates.status !== "OK" || aggregates.adjusted !== true || !aggregates.results?.length) {
        throw new Error(aggregates.error ?? `No split-adjusted Massive history for ${ticker}`);
      }
      if (trade.status !== "OK" || !Number.isFinite(trade.results?.p) || !Number.isFinite(trade.results?.t)) {
        throw new Error(trade.error ?? `No Massive last trade for ${ticker}`);
      }
      const status: DataStatus = this.realtimeEntitled ? "LIVE" : "DELAYED";
      const bars = aggregates.results.map((bar) => ({
        date: new Date(bar.t).toISOString().slice(0, 10), asOf: new Date(bar.t).toISOString(),
        close: bar.c, adjustedClose: bar.c, volume: bar.v,
      }));
      return {
        ticker: ticker.toUpperCase(), currency: "USD", exchangeTimezone: "America/New_York",
        quote: {
          price: trade.results!.p,
          asOf: new Date(trade.results!.t / 1_000_000).toISOString(),
          delayMinutes: this.realtimeEntitled ? 0 : null,
          marketState: null,
        },
        bars,
        provider: "Massive Stocks REST",
        sourceId: `https://massive.com/docs/rest/stocks/aggregates/custom-bars`,
        status,
        retrievedAt: now.toISOString(),
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async getEventWindow(ticker: string, announcementAt: string): Promise<EventWindowSeries> {
    if (!this.apiKey) throw new Error("MASSIVE_API_KEY is not configured");
    const eventMs = Date.parse(announcementAt);
    if (!Number.isFinite(eventMs)) throw new Error("Invalid earnings announcement timestamp");
    const from = new Date(eventMs - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to = new Date(eventMs + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const url = `https://api.massive.com/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/5/minute/${from}/${to}?adjusted=true&sort=asc&limit=50000`;
    const response = await this.fetcher(url, { headers: { Accept: "application/json", Authorization: `Bearer ${this.apiKey}` }, cache: "no-store" });
    if (!response.ok) throw new Error(`Massive event-window request failed (${response.status})`);
    const payload = await response.json() as AggregateResponse;
    if (payload.status !== "OK" || payload.adjusted !== true || !payload.results?.length) throw new Error(payload.error ?? `No Massive event-window data for ${ticker}`);
    const bars = payload.results.flatMap((bar) => {
      if (![bar.o, bar.h, bar.l, bar.c].every((value) => Number.isFinite(value))) return [];
      return [{
        timestamp: new Date(bar.t).toISOString(),
        open: Number(bar.o), high: Number(bar.h), low: Number(bar.l), close: bar.c,
        volume: bar.v, vwap: Number.isFinite(bar.vw) ? Number(bar.vw) : null,
        transactions: Number.isFinite(bar.n) ? Number(bar.n) : null,
      }];
    });
    if (bars.length < 2) throw new Error(`Insufficient Massive event-window data for ${ticker}`);
    return {
      ticker: ticker.toUpperCase(), interval: "5m", bars,
      provider: "Massive Stocks REST extended hours", sourceId: "https://massive.com/docs/rest/stocks/aggregates/custom-bars",
      retrievedAt: this.now().toISOString(), status: this.realtimeEntitled ? "LIVE" : "DELAYED",
    };
  }
}
