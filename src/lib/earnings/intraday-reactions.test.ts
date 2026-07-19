import { describe, expect, it } from "vitest";
import type { ExtendedHoursBar } from "./types";
import { calculateIntradayReaction } from "./intraday-reactions";

const bar = (timestamp: string, open: number, high: number, low: number, close: number, volume = 100): ExtendedHoursBar => ({ timestamp, open, high, low, close, volume, vwap: close, transactions: 10 });

describe("intraday earnings reactions", () => {
  it("calculates the AMC after-hours path and next regular session", () => {
    const bars = [
      bar("2026-07-16T19:55:00.000Z", 100, 102, 99, 101, 1000),
      bar("2026-07-16T20:00:00.000Z", 108, 112, 107, 110, 100),
      bar("2026-07-16T20:05:00.000Z", 110, 113, 109, 111, 200),
      bar("2026-07-16T20:10:00.000Z", 111, 114, 108, 109, 100),
      bar("2026-07-16T20:15:00.000Z", 109, 110, 106, 107, 100),
      bar("2026-07-16T20:20:00.000Z", 107, 109, 105, 108, 100),
      bar("2026-07-16T20:25:00.000Z", 108, 110, 106, 109, 100),
      bar("2026-07-16T23:55:00.000Z", 106, 107, 104, 105, 50),
      bar("2026-07-17T13:30:00.000Z", 107, 109, 103, 108, 2000),
      bar("2026-07-17T19:55:00.000Z", 106, 108, 105, 106, 1500),
    ];

    const result = calculateIntradayReaction("2026-07-16T20:01:00.000Z", "AMC", bars);
    expect(result.reactionSession).toBe("AFTER_HOURS");
    expect(result.previousClose).toBe(101);
    expect(result.firstFiveMinutePrice).toBe(110);
    expect(result.thirtyMinuteVwap).toBeCloseTo((11000 + 22200 + 10900 + 10700 + 10800 + 10900) / 700);
    expect(result.extendedHoursClose).toBe(105);
    expect(result.extendedHoursHigh).toBe(114);
    expect(result.extendedHoursLow).toBe(104);
    expect(result.nextOpen).toBe(107);
    expect(result.nextClose).toBe(106);
    expect(result.nextSessionHigh).toBe(109);
    expect(result.nextSessionLow).toBe(103);
    expect(result.nextOpenReturn).toBeCloseTo(107 / 101 - 1);
  });

  it("uses post-announcement premarket bars for BMO events", () => {
    const bars = [
      bar("2026-07-15T19:55:00.000Z", 99, 101, 98, 100),
      bar("2026-07-16T11:55:00.000Z", 100, 101, 99, 100),
      bar("2026-07-16T12:00:00.000Z", 105, 108, 104, 107),
      bar("2026-07-16T12:05:00.000Z", 107, 109, 106, 108),
      bar("2026-07-16T13:25:00.000Z", 106, 107, 105, 106),
      bar("2026-07-16T13:30:00.000Z", 106, 110, 104, 109),
      bar("2026-07-16T19:55:00.000Z", 108, 111, 107, 110),
    ];
    const result = calculateIntradayReaction("2026-07-16T12:00:00.000Z", "BMO", bars);
    expect(result.reactionSession).toBe("PREMARKET");
    expect(result.previousClose).toBe(100);
    expect(result.firstFiveMinutePrice).toBe(107);
    expect(result.extendedHoursClose).toBe(106);
    expect(result.nextOpen).toBe(106);
    expect(result.nextClose).toBe(110);
  });

  it("keeps missing bars null", () => {
    const result = calculateIntradayReaction("2026-07-16T20:01:00.000Z", "AMC", []);
    expect(result.previousClose).toBeNull();
    expect(result.firstFiveMinuteReturn).toBeNull();
    expect(result.nextOpen).toBeNull();
  });
});
