import { describe, expect, it } from "vitest";
import type { ForecastInputSnapshot, PricePoint } from "@/lib/domain/types";
import { assessForecastConfidence, calculateDataConfidence, calculateMomentum } from "@/lib/forecast/calculations";

function points(count: number): PricePoint[] {
  return Array.from({ length: count }, (_, index) => ({ ticker: "TEST", date: `2026-${String(Math.floor(index / 28) + 1).padStart(2, "0")}-${String(index % 28 + 1).padStart(2, "0")}`, close: 100 + index, volume: 1000, benchmarkClose: 200 + index * .5, status: "DEMO", asOf: "2026-07-01T00:00:00.000Z" }));
}

function confidenceSnapshot(historyStatus: "DELAYED" | "DEMO" = "DEMO"): ForecastInputSnapshot {
  const timestamp = "2026-07-20T19:00:00.000Z";
  return {
    ticker: "TEST",
    cutoffAt: "2026-07-20T20:00:00.000Z",
    createdAt: timestamp,
    stock: {
      ticker: "TEST", companyName: "Test", sector: "Test", price: 10, priceStatus: historyStatus,
      priceAsOf: timestamp, priceRetrievedAt: timestamp, priceProvider: "fixture", priceSourceId: "fixture:price",
      nextEarningsAt: "2026-07-20T21:00:00.000Z", nextEarningsStatus: "DEMO", releaseTiming: "AMC", status: "DEMO", impliedMove: null,
      analystEps: null, analystRevenue: null, analystRevision: null, predictionUpProbability: null,
      predictionQuestion: null, narrativeScore: null, socialScore: null, socialZScore: null, dataQuality: 0.8,
    },
    momentum: {
      return5d: 0.01, return20d: 0.02, return60d: 0.03, return120d: 0.04, return200d: 0.05,
      return252d: 0.06, relative60d: 0.01, distanceMa20: 0.01, distanceMa50: 0.02,
      distanceMa200: 0.03, regime5y: "EXPANSION",
    },
    observations: [
      { provider: "fixture", sourceId: "fixture:quote", publishedAt: timestamp, firstObservedAt: timestamp, retrievedAt: timestamp, dataCutoff: timestamp, rawValue: null, normalizedValue: 10, confidence: 0.8, status: historyStatus },
      { provider: "fixture", sourceId: "fixture:history", publishedAt: timestamp, firstObservedAt: timestamp, retrievedAt: timestamp, dataCutoff: timestamp, rawValue: null, normalizedValue: 10, confidence: 0.8, status: historyStatus },
    ],
    narrativeWeight: 0,
    socialWeight: 0,
  };
}

describe("feature calculations", () => {
  it("calculates exact trailing returns and moving-average distances", () => {
    const result = calculateMomentum(points(260));
    expect(result.return5d).toBeCloseTo(359 / 354 - 1, 4);
    expect(result.return20d).toBeCloseTo(359 / 339 - 1, 4);
    expect(result.return252d).toBeCloseTo(359 / 107 - 1, 4);
    expect(result.distanceMa20).toBeCloseTo(359 / 349.5 - 1, 4);
    expect(result.distanceMa200).toBeCloseTo(359 / 259.5 - 1, 4);
  });

  it("returns null when a trailing window is unavailable", () => {
    const result = calculateMomentum(points(15));
    expect(result.return5d).not.toBeNull();
    expect(result.return20d).toBeNull();
    expect(result.distanceMa20).toBeNull();
    expect(result.regime5y).toBe("MISSING");
  });

  it("bounds confidence and penalizes missing values", () => {
    expect(calculateDataConfidence([1, 2, 3, 4], .9)).toBeGreaterThan(calculateDataConfidence([1, null, null, null], .9));
    expect(calculateDataConfidence([], 0)).toBe(.15);
  });

  it("identifies missing and delayed evidence without treating shadow features as active coverage", () => {
    const missing = assessForecastConfidence(confidenceSnapshot("DEMO"));
    const delayed = assessForecastConfidence(confidenceSnapshot("DELAYED"));

    expect(missing.items.find((item) => item.id === "market_history")?.status).toBe("MISSING");
    expect(delayed.items.find((item) => item.id === "market_history")?.status).toBe("PARTIAL");
    expect(delayed.items.find((item) => item.id === "options_event_risk")?.status).toBe("MISSING");
    expect(delayed.items.find((item) => item.id === "narrative_social")?.status).toBe("SHADOW");
    expect(delayed.evidenceCoverage).toBeGreaterThan(missing.evidenceCoverage);
  });

  it("keeps an explicit untrained model-maturity ceiling", () => {
    const assessment = assessForecastConfidence(confidenceSnapshot("DELAYED"));
    expect(assessment.modelMaturity.status).toBe("UNTRAINED");
    expect(assessment.modelMaturity.ceiling).toBe(0.55);
    expect(assessment.items.every((item) => item.nextStep.length > 0)).toBe(true);
  });
});
