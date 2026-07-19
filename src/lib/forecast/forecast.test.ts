import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import type { ForecastInputSnapshot } from "@/lib/domain/types";
import { generateBaseline, validateSnapshot, createLockedForecast } from "@/lib/forecast/generator";
import { directionProbabilityFromContract, DIRECTION_RESOLUTION } from "@/lib/forecast/prediction-market";
import { ResearchRepository } from "@/lib/repositories/research-repository";
import { seedDatabase } from "@/lib/seed";

const databases: Database.Database[] = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function testRepository() {
  const db = new Database(":memory:");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
  seedDatabase(db);
  databases.push(db);
  return { db, repository: new ResearchRepository(db) };
}

function snapshotWithMissing(): ForecastInputSnapshot {
  return {
    ticker: "TEST", cutoffAt: "2026-07-20T20:00:00.000Z", createdAt: "2026-07-20T19:00:00.000Z",
    stock: { ticker: "TEST", companyName: "Test", sector: "Test", price: 10, priceStatus: "DEMO", priceAsOf: "2026-07-20T19:00:00.000Z", priceRetrievedAt: "2026-07-20T19:00:00.000Z", priceProvider: "test", priceSourceId: "test:price", nextEarningsAt: "2026-07-20T21:00:00.000Z", nextEarningsStatus: "DEMO", releaseTiming: "AMC", status: "DEMO", impliedMove: null, analystEps: null, analystRevenue: null, analystRevision: null, predictionUpProbability: null, predictionQuestion: null, narrativeScore: null, socialScore: null, socialZScore: null, dataQuality: 0.3 },
    momentum: { return5d: null, return20d: null, return60d: null, return120d: null, return200d: null, return252d: null, relative60d: null, distanceMa20: null, distanceMa50: null, distanceMa200: null, regime5y: "MISSING" },
    observations: [], narrativeWeight: 0, socialWeight: 0,
  };
}

describe("point-in-time forecast integrity", () => {
  it("rejects any observation first seen after the cutoff", () => {
    const snapshot = snapshotWithMissing();
    snapshot.observations.push({ provider: "test", sourceId: null, publishedAt: "2026-07-20T18:00:00.000Z", firstObservedAt: "2026-07-20T20:01:00.000Z", retrievedAt: "2026-07-20T20:01:00.000Z", dataCutoff: "2026-07-20T20:00:00.000Z", rawValue: 1, normalizedValue: 1, confidence: 1, status: "DEMO" });
    expect(() => validateSnapshot(snapshot)).toThrow(/Post-cutoff/);
  });

  it("keeps probabilities normalized and quantiles ordered", () => {
    const output = generateBaseline(snapshotWithMissing());
    expect(output.probabilityUp + output.probabilityDown).toBeCloseTo(1, 8);
    expect(output.scenarios.reduce((sum, scenario) => sum + scenario.probability, 0)).toBeCloseTo(1, 8);
    expect([output.quantiles.q10, output.quantiles.q25, output.quantiles.q50, output.quantiles.q75, output.quantiles.q90]).toEqual([...[output.quantiles.q10, output.quantiles.q25, output.quantiles.q50, output.quantiles.q75, output.quantiles.q90]].sort((a, b) => a - b));
  });

  it("reduces confidence when data is missing", () => {
    const missing = generateBaseline(snapshotWithMissing());
    const completeSnapshot = snapshotWithMissing();
    completeSnapshot.stock.dataQuality = 0.9;
    completeSnapshot.stock.analystRevision = 0.04;
    completeSnapshot.momentum = { return5d: 0.01, return20d: 0.03, return60d: 0.06, return120d: 0.08, return200d: 0.1, return252d: 0.15, relative60d: 0.02, distanceMa20: 0.01, distanceMa50: 0.02, distanceMa200: 0.05, regime5y: "EXPANSION" };
    const providerObservation = { provider: "fixture", sourceId: "fixture:prices", publishedAt: "2026-07-20T18:00:00.000Z", firstObservedAt: "2026-07-20T19:00:00.000Z", retrievedAt: "2026-07-20T19:00:00.000Z", dataCutoff: "2026-07-20T20:00:00.000Z", rawValue: null, normalizedValue: 1, confidence: 0.8, status: "DELAYED" as const };
    completeSnapshot.observations = [providerObservation, providerObservation];
    expect(generateBaseline(completeSnapshot).confidence).toBeGreaterThan(missing.confidence);
  });

  it("stores an actionable untrained confidence breakdown", () => {
    const output = generateBaseline(snapshotWithMissing());
    expect(output.confidenceBreakdown?.modelMaturity.status).toBe("UNTRAINED");
    expect(output.confidenceBreakdown?.modelMaturity.ceiling).toBe(0.55);
    expect(output.confidence).toBeLessThanOrEqual(0.55);
    expect(output.confidenceBreakdown?.items.some((item) => item.nextStep.length > 0)).toBe(true);
  });

  it("uses prediction contracts only when the actual resolution question matches direction", () => {
    expect(directionProbabilityFromContract({ question: "Revenue beat?", probability: 0.8, resolvesTo: "reported revenue exceeds consensus" })).toBeNull();
    expect(directionProbabilityFromContract({ question: "First-session direction?", probability: 0.58, resolvesTo: DIRECTION_RESOLUTION })).toBe(0.58);
  });

  it("makes locked forecasts immutable in SQLite", () => {
    const { db, repository } = testRepository();
    const forecast = createLockedForecast(repository, "NFLX", "2026-07-23T19:00:00.000Z");
    expect(() => db.prepare("UPDATE forecasts SET model_version = 'changed' WHERE id = ?").run(forecast.id)).toThrow(/immutable/);
    expect(repository.getForecast(forecast.id)?.status).toBe("LOCKED");
  });

  it("keeps outcome storage outside the forecast generator import graph", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/lib/forecast/generator.ts"), "utf8");
    expect(source).not.toContain("outcome-repository");
    expect(source).not.toContain("actual_outcomes");
    expect(source).not.toContain("earnings_reaction_observations");
    expect(source).not.toContain("reaction-refresh");
  });
});
