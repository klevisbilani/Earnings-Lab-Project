import { describe, expect, it } from "vitest";
import { parseYahooChart, parseYahooEventWindow, parseYahooIntradayChart, yahooEventWindowUrl, yahooIntradayChartUrl } from "@/lib/providers/yahoo-chart-provider";

describe("Yahoo chart normalization", () => {
  it("uses split-adjusted closes for historical calculations and preserves quote metadata", () => {
    const series = parseYahooChart("NFLX", {
      chart: { result: [{
        meta: { currency: "USD", regularMarketPrice: 68.95, regularMarketTime: 1_768_500_000, exchangeDataDelayedBy: 15, marketState: "CLOSED" },
        timestamp: [1_768_327_200, 1_768_413_600],
        indicators: {
          quote: [{ close: [690.5, 68.95], volume: [2_000_000, 3_000_000] }],
          adjclose: [{ adjclose: [69.05, 68.95] }],
        },
      }], error: null },
    }, "2026-01-16T10:00:00.000Z");

    expect(series.quote.price).toBe(68.95);
    expect(series.quote.delayMinutes).toBe(15);
    expect(series.bars.map((bar) => bar.adjustedClose)).toEqual([69.05, 68.95]);
    expect(series.bars[0].close).toBe(690.5);
    expect(series.status).toBe("DELAYED");
    expect(series.provider).toMatch(/unofficial fallback/);
  });

  it("rejects responses without usable daily bars", () => {
    expect(() => parseYahooChart("MU", { chart: { result: [{ timestamp: [] }] } }, "2026-07-19T10:00:00.000Z"))
      .toThrow(/Insufficient/);
  });

  it("normalizes intraday timestamps and keeps them distinct", () => {
    const series = parseYahooIntradayChart("MU", "1D", {
      chart: { result: [{
        meta: { exchangeTimezoneName: "America/New_York" },
        timestamp: [1_768_327_200, 1_768_328_100],
        indicators: { quote: [{ close: [350.1, 351.2], volume: [100, 200] }] },
      }] },
    }, "2026-01-16T10:00:00.000Z");

    expect(series.interval).toBe("5m");
    expect(series.bars[0].date).not.toBe(series.bars[1].date);
    expect(series.bars.map((bar) => bar.close)).toEqual([350.1, 351.2]);
    expect(series.status).toBe("DELAYED");
  });

  it("maps chart ranges to Yahoo-supported intervals", () => {
    expect(yahooIntradayChartUrl("MU", "1D")).toContain("interval=5m");
    expect(yahooIntradayChartUrl("MU", "5D")).toContain("interval=15m");
    expect(yahooIntradayChartUrl("MU", "1M")).toContain("interval=1h");
  });

  it("requests and normalizes extended-hours OHLC bars around an event", () => {
    const url = yahooEventWindowUrl("NFLX", "2026-07-16T20:01:00.000Z");
    expect(url).toContain("includePrePost=true");
    expect(url).toContain("interval=5m");
    const series = parseYahooEventWindow("NFLX", {
      chart: { result: [{ timestamp: [1_768_327_200, 1_768_327_500], indicators: { quote: [{
        open: [100, 106], high: [102, 109], low: [99, 105], close: [101, 108], volume: [1000, 500],
      }] } }] },
    }, "2026-07-19T10:00:00.000Z");
    expect(series.bars[1]).toMatchObject({ open: 106, high: 109, low: 105, close: 108, volume: 500 });
    expect(series.status).toBe("DELAYED");
  });
});
