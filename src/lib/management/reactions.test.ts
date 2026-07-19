import { describe, expect, it } from "vitest";
import type { PricePoint } from "@/lib/domain/types";
import { calculateStatementReaction } from "@/lib/management/reactions";

const point = (date: string, close: number, status: PricePoint["status"] = "DELAYED"): PricePoint => ({
  ticker: "TEST", date, close, volume: 1, benchmarkClose: null, status,
  asOf: `${date}T20:00:00.000Z`, provider: "fixture",
});

describe("management statement price reactions", () => {
  it("uses the announcement-day close as the AMC baseline", () => {
    const prices = [point("2026-04-15", 98), point("2026-04-16", 100), point("2026-04-17", 108), point("2026-04-20", 105), point("2026-04-21", 104), point("2026-04-22", 107), point("2026-04-23", 110)];
    const result = calculateStatementReaction(prices, "2026-04-16T20:01:00.000Z", "AMC");
    expect(result.previousClose).toBe(100);
    expect(result.nextCloseReturn).toBe(0.08);
    expect(result.fiveSessionReturn).toBe(0.1);
    expect(result.afterHoursReturn).toBeNull();
  });

  it("uses the prior trading close for a BMO release", () => {
    const prices = [point("2026-04-15", 100), point("2026-04-16", 95), point("2026-04-17", 97)];
    expect(calculateStatementReaction(prices, "2026-04-16T11:00:00.000Z", "BMO").nextCloseReturn).toBe(-0.05);
  });

  it("rejects demo-only histories", () => {
    const result = calculateStatementReaction([point("2026-04-15", 100, "DEMO")], "2026-04-16T20:01:00.000Z", "AMC");
    expect(result.status).toBe("MISSING");
    expect(result.nextCloseReturn).toBeNull();
  });
});
