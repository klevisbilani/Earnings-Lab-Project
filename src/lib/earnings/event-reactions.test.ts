import { describe, expect, it } from "vitest";
import type { MomentumFeatures, PricePoint } from "@/lib/domain/types";
import type { VerifiedEarningsEvent } from "@/lib/earnings/types";
import { calculateVerifiedEventReaction, summarizeEarningsSetup } from "@/lib/earnings/event-reactions";

const momentum: MomentumFeatures = {
  return5d: 0.01, return20d: 0.04, return60d: 0.08, return120d: 0.1,
  return200d: 0.12, return252d: 0.15, relative60d: 0.03,
  distanceMa20: 0.02, distanceMa50: 0.03, distanceMa200: 0.08, regime5y: "EXPANSION",
};

function prices(): PricePoint[] {
  return [100, 105, 110, 108, 112, 115, 120].map((close, index) => ({
    ticker: "MU",
    date: `2026-07-${String(13 + index).padStart(2, "0")}`,
    close,
    volume: 1_000,
    benchmarkClose: 600,
    status: "DELAYED",
    asOf: `2026-07-${String(13 + index).padStart(2, "0")}T20:00:00.000Z`,
    retrievedAt: "2026-07-20T22:00:00.000Z",
    provider: "fixture-prices",
    sourceId: "fixture:prices",
  }));
}

function verifiedEvent(overrides: Partial<VerifiedEarningsEvent> = {}): VerifiedEarningsEvent {
  const sourceUrl = "https://ir.example.test/release";
  return {
    id: "event-1",
    ticker: "MU",
    accessionNumber: "0000723125-26-000001",
    form: "8-K",
    fiscalPeriod: "2026-Q3",
    filingAcceptedAt: "2026-07-17T20:30:00.000Z",
    announcementAt: "2026-07-14T20:05:00.000Z",
    releaseTiming: "AMC",
    timingBasis: "COMPANY_IR",
    reactionEligible: true,
    sourceUrl,
    provenance: {
      provider: "Company investor relations",
      sourceId: sourceUrl,
      publishedAt: "2026-07-14T20:05:00.000Z",
      firstObservedAt: "2026-07-14T20:06:00.000Z",
      retrievedAt: "2026-07-14T20:06:00.000Z",
      dataCutoff: "2026-07-14T20:06:00.000Z",
      rawValue: null,
      normalizedValue: { announcementAt: "2026-07-14T20:05:00.000Z" },
      confidence: 0.98,
      contentHash: "event-hash",
      status: "LIVE",
    },
    ...overrides,
  };
}

describe("verified earnings reactions", () => {
  it("aligns an after-market event to that session close and the following close", () => {
    const reaction = calculateVerifiedEventReaction(verifiedEvent(), prices());
    expect(reaction.previousClose).toBe(105);
    expect(reaction.nextCloseReturn).toBeCloseTo(110 / 105 - 1);
    expect(reaction.fiveSessionReturn).toBeCloseTo(120 / 105 - 1);
    expect(reaction.status).toBe("DELAYED");
  });

  it("aligns a before-market event to the prior and announcement-session closes", () => {
    const event = verifiedEvent({ announcementAt: "2026-07-15T11:00:00.000Z", releaseTiming: "BMO" });
    const reaction = calculateVerifiedEventReaction(event, prices());
    expect(reaction.previousClose).toBe(105);
    expect(reaction.nextCloseReturn).toBeCloseTo(110 / 105 - 1);
  });

  it("refuses to infer a reaction from an SEC filing timestamp", () => {
    const event = verifiedEvent({
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
    });
    expect(calculateVerifiedEventReaction(event, prices())).toMatchObject({
      previousClose: null,
      nextCloseReturn: null,
      fiveSessionReturn: null,
      status: "MISSING",
    });
  });

  it("rejects demonstration prices and incomplete five-session paths", () => {
    const demo = prices().map((point) => ({ ...point, status: "DEMO" as const }));
    expect(calculateVerifiedEventReaction(verifiedEvent(), demo).status).toBe("MISSING");
    expect(calculateVerifiedEventReaction(verifiedEvent(), prices().slice(0, 4)).fiveSessionReturn).toBeNull();
  });

  it("summarizes medians, hit rates, reversals and readiness", () => {
    const events = Array.from({ length: 8 }, (_, index) => verifiedEvent({ id: `event-${index}` }));
    const reactions = events.map((event, index) => ({
      eventId: event.id,
      previousClose: 100,
      nextCloseReturn: index < 6 ? 0.04 + index / 100 : -0.02,
      fiveSessionReturn: index === 0 ? -0.01 : 0.05,
      initialReactionReversed: index === 0,
      priceProvider: "fixture-prices",
      status: "DELAYED" as const,
    }));
    const summary = summarizeEarningsSetup(events, reactions, momentum);
    expect(summary.readiness).toBe("READY");
    expect(summary.usableReactionCount).toBe(8);
    expect(summary.positiveNextCloseRate).toBe(0.75);
    expect(summary.reversalRate).toBe(0.125);
    expect(summary.currentReturn20d).toBe(0.04);
  });

  it("keeps filing-only evidence visible while readiness remains insufficient", () => {
    const events = [verifiedEvent({ reactionEligible: false, timingBasis: "SEC_FILING_ONLY", announcementAt: null, releaseTiming: null })];
    const reactions = events.map((event) => calculateVerifiedEventReaction(event, prices()));
    const summary = summarizeEarningsSetup(events, reactions, momentum);
    expect(summary.verifiedEventCount).toBe(1);
    expect(summary.usableReactionCount).toBe(0);
    expect(summary.readiness).toBe("INSUFFICIENT_DATA");
    expect(summary.evidenceNote).toMatch(/release timing/i);
  });
});
