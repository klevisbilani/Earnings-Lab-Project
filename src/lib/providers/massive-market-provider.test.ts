import { describe, expect, it } from "vitest";
import { MassiveMarketProvider } from "@/lib/providers/massive-market-provider";

describe("Massive market provider", () => {
  it("requests adjusted aggregates and labels LIVE only with explicit entitlement", async () => {
    const fetcher: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/aggs/")) {
        return new Response(JSON.stringify({ status: "OK", adjusted: true, results: [
          { c: 67.5, t: 1_768_327_200_000, v: 2_000_000 },
          { c: 68.95, t: 1_768_413_600_000, v: 3_000_000 },
        ] }), { status: 200 });
      }
      return new Response(JSON.stringify({ status: "OK", results: { p: 69.1, t: 1_768_500_000_000_000_000 } }), { status: 200 });
    };
    const provider = new MassiveMarketProvider("secret", true, fetcher, () => new Date("2026-01-16T10:00:00.000Z"));
    const result = await provider.getSeries("NFLX");

    expect(result.bars.map((bar) => bar.adjustedClose)).toEqual([67.5, 68.95]);
    expect(result.quote.price).toBe(69.1);
    expect(result.status).toBe("LIVE");
    expect(result.sourceId).not.toContain("secret");
  });

  it("keeps non-entitled plans DELAYED", async () => {
    const fetcher: typeof fetch = async (input) => new Response(JSON.stringify(String(input).includes("/aggs/")
      ? { status: "OK", adjusted: true, results: [{ c: 1, t: 1_768_327_200_000, v: 1 }] }
      : { status: "OK", results: { p: 1, t: 1_768_327_200_000_000_000 } }), { status: 200 });
    const result = await new MassiveMarketProvider("secret", false, fetcher, () => new Date("2026-01-16T10:00:00.000Z")).getSeries("AAPL");
    expect(result.status).toBe("DELAYED");
  });

  it("retrieves split-adjusted five-minute event-window bars", async () => {
    const fetcher: typeof fetch = async (input) => {
      expect(String(input)).toContain("/range/5/minute/");
      return new Response(JSON.stringify({ status: "OK", adjusted: true, results: [
        { o: 100, h: 102, l: 99, c: 101, v: 1000, vw: 100.5, n: 30, t: 1_768_327_200_000 },
        { o: 106, h: 109, l: 105, c: 108, v: 500, vw: 107.5, n: 20, t: 1_768_327_500_000 },
      ] }), { status: 200 });
    };
    const provider = new MassiveMarketProvider("secret", true, fetcher, () => new Date("2026-07-19T10:00:00.000Z"));
    const result = await provider.getEventWindow("NFLX", "2026-07-16T20:01:00.000Z");
    expect(result.bars[1]).toMatchObject({ open: 106, high: 109, low: 105, close: 108, vwap: 107.5, transactions: 20 });
    expect(result.status).toBe("LIVE");
  });
});
