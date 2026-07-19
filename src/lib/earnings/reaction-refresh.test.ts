import { describe, expect, it } from "vitest";
import type { EarningsReactionObservation, EventWindowSeries } from "./types";
import { refreshEarningsReactions, type ReactionEventInput, type ReactionObservationRepository } from "./reaction-refresh";

class MemoryRepository implements ReactionObservationRepository {
  rows: EarningsReactionObservation[] = [];
  saveEarningsReaction(observation: EarningsReactionObservation) {
    if (this.rows.some((row) => row.eventId === observation.eventId && row.provider === observation.provider && row.contentHash === observation.contentHash)) return false;
    this.rows.push(observation);
    return true;
  }
}

const event: ReactionEventInput = { id: "NFLX-Q2-2026", ticker: "NFLX", announcementAt: "2026-07-16T20:01:00.000Z", releaseTiming: "AMC", sourceUrl: "https://ir.netflix.net/q2" };
const series: EventWindowSeries = {
  ticker: "NFLX", interval: "5m", provider: "fixture", sourceId: "fixture:NFLX", retrievedAt: "2026-07-19T12:00:00.000Z", status: "DELAYED",
  bars: [
    { timestamp: "2026-07-16T19:55:00.000Z", open: 99, high: 101, low: 98, close: 100, volume: 1000, vwap: 100, transactions: 10 },
    { timestamp: "2026-07-16T20:00:00.000Z", open: 105, high: 108, low: 104, close: 107, volume: 500, vwap: 106.5, transactions: 8 },
    { timestamp: "2026-07-16T23:55:00.000Z", open: 104, high: 105, low: 102, close: 103, volume: 200, vwap: 103.5, transactions: 5 },
    { timestamp: "2026-07-17T13:30:00.000Z", open: 104, high: 106, low: 102, close: 105, volume: 3000, vwap: 104, transactions: 50 },
    { timestamp: "2026-07-17T19:55:00.000Z", open: 103, high: 104, low: 101, close: 102, volume: 2000, vwap: 102.5, transactions: 40 },
  ],
};

describe("earnings reaction refresh", () => {
  it("stores deterministic versioned observations and is idempotent", async () => {
    const repository = new MemoryRepository();
    const provider = { id: "fixture", getEventWindow: async () => series };
    const first = await refreshEarningsReactions(repository, provider, [event]);
    const second = await refreshEarningsReactions(repository, provider, [event]);
    expect(first).toMatchObject({ inserted: 1, duplicates: 0, failed: [] });
    expect(second).toMatchObject({ inserted: 0, duplicates: 1, failed: [] });
    expect(repository.rows[0].metrics.firstFiveMinuteReturn).toBeCloseTo(0.07);
    expect(repository.rows[0].rawBars).toHaveLength(5);
    expect(repository.rows[0].contentHash).toHaveLength(64);
  });

  it("isolates provider failures by event", async () => {
    const repository = new MemoryRepository();
    const provider = { id: "fixture", getEventWindow: async (ticker: string) => ticker === "FAIL" ? Promise.reject(new Error("unavailable")) : series };
    const result = await refreshEarningsReactions(repository, provider, [event, { ...event, id: "bad", ticker: "FAIL" }]);
    expect(result.inserted).toBe(1);
    expect(result.failed).toEqual([{ eventId: "bad", error: "unavailable" }]);
  });
});
