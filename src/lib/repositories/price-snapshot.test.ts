import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { ResearchRepository } from "@/lib/repositories/research-repository";
import { seedDatabase } from "@/lib/seed";

const databases: Database.Database[] = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = new Database(":memory:");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
  seedDatabase(db);
  databases.push(db);
  return { db, repository: new ResearchRepository(db) };
}

describe("verified delayed price snapshots", () => {
  it("uses a split-adjusted sourced snapshot instead of the synthetic stock anchor", () => {
    const { repository } = setup();
    const nflx = repository.getStock("NFLX");
    expect(nflx?.price).toBe(68.95);
    expect(nflx?.priceStatus).toBe("DELAYED");
    expect(nflx?.priceAsOf).toBe("2026-07-17T20:00:00.000Z");
    expect(nflx?.priceProvider).toBe("Macrotrends delayed close snapshot");
    expect(nflx?.priceSourceId).toContain("macrotrends.net/stocks/charts/NFLX");
  });

  it("seeds the verified July 17 close for all ten watchlist stocks", () => {
    const { repository } = setup();
    const expected = new Map([
      ["NFLX", 68.95], ["NVDA", 202.81], ["AMD", 495.76], ["MU", 848.95], ["TSLA", 380.84],
      ["META", 646.01], ["AMZN", 247.23], ["GOOGL", 346.77], ["MSFT", 393.82], ["AAPL", 333.74],
    ]);
    repository.listStocks().forEach((stock) => {
      expect(stock.price, stock.ticker).toBe(expected.get(stock.ticker));
      expect(stock.priceStatus, stock.ticker).toBe("DELAYED");
    });
  });

  it("anchors the synthetic chart scale to the sourced latest close without changing its demo status", () => {
    const { repository } = setup();
    const prices = repository.getPrices("NFLX");
    expect(prices.at(-1)?.close).toBeCloseTo(68.95, 6);
    expect(prices.at(-1)?.status).toBe("DEMO");
  });
});
