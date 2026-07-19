import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import type { MarketSeries } from "@/lib/domain/types";
import type { DynamicMarketProvider } from "@/lib/providers/types";
import { refreshMarketData } from "@/lib/market-data/refresh";
import { ResearchRepository } from "@/lib/repositories/research-repository";
import { seedDatabase } from "@/lib/seed";

const databases: Database.Database[] = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = new Database(":memory:");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
  seedDatabase(db);
  databases.push(db);
  return db;
}

function series(ticker: string): MarketSeries {
  const bars = Array.from({ length: 300 }, (_, index) => {
    const date = new Date(Date.UTC(2025, 0, 1 + index));
    const adjustedClose = ticker === "SPY" ? 400 + index : 100 + index * 0.5;
    return {
      date: date.toISOString().slice(0, 10), asOf: date.toISOString(),
      close: adjustedClose * 10, adjustedClose, volume: 1_000_000 + index,
    };
  });
  return {
    ticker, currency: "USD", exchangeTimezone: "America/New_York",
    quote: { price: bars.at(-1)!.adjustedClose, asOf: bars.at(-1)!.asOf, delayMinutes: 15, marketState: "CLOSED" },
    bars, provider: "fixture-provider", sourceId: `fixture:${ticker}`, status: "DELAYED",
    retrievedAt: "2026-07-19T10:00:00.000Z",
  };
}

describe("dynamic market refresh", () => {
  it("persists provider bars and makes split-adjusted history drive calculations", async () => {
    const db = setup();
    const provider: DynamicMarketProvider = { id: "fixture", getSeries: async (ticker) => series(ticker) };
    const result = await refreshMarketData({ db, provider, tickers: ["NFLX"], force: true });
    const repository = new ResearchRepository(db);
    const prices = repository.getPrices("NFLX");

    expect(result.refreshed.sort()).toEqual(["NFLX", "SPY"]);
    expect(prices).toHaveLength(300);
    expect(prices.at(-1)?.close).toBe(249.5);
    expect(prices.at(-1)?.status).toBe("DELAYED");
    expect(prices.at(-1)?.benchmarkClose).toBe(699);
    expect(repository.buildSnapshot("NFLX", "2026-07-23T19:00:00.000Z").momentum.return5d)
      .toBeCloseTo(249.5 / 247 - 1, 4);
  });

  it("does not replace honest demo history when a provider returns too few bars", async () => {
    const db = setup();
    const provider: DynamicMarketProvider = { id: "short", getSeries: async (ticker) => ({ ...series(ticker), bars: series(ticker).bars.slice(-20) }) };
    await refreshMarketData({ db, provider, tickers: ["NFLX"], force: true });
    expect(new ResearchRepository(db).getPrices("NFLX").at(-1)?.status).toBe("DEMO");
  });
});
