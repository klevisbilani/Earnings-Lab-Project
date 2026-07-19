import { describe, expect, it } from "vitest";
import { chartRangeOption, downsampleChartRange, resampleWeekly, selectChartRange, type ChartRange } from "./chart-ranges";

const points = [
  "2020-07-17",
  "2021-07-19",
  "2023-07-19",
  "2025-12-19",
  "2026-01-17",
  "2026-04-17",
  "2026-06-19",
  "2026-07-13",
  "2026-07-14",
  "2026-07-15",
  "2026-07-16",
  "2026-07-17",
].map((date, value) => ({ date, value }));

describe("chart ranges", () => {
  it("maps short views to proportional intraday intervals", () => {
    expect(chartRangeOption("1D").interval).toBe("5m");
    expect(chartRangeOption("5D").interval).toBe("15m");
    expect(chartRangeOption("1M").interval).toBe("1h");
  });

  it("selects the latest five trading sessions for the five-day fallback", () => {
    expect(selectChartRange(points, "5D").map((point) => point.date)).toEqual([
      "2026-07-13", "2026-07-14", "2026-07-15", "2026-07-16", "2026-07-17",
    ]);
  });

  it.each<[ChartRange, string]>([
    ["3M", "2026-04-17"],
    ["YTD", "2026-01-17"],
    ["6M", "2026-01-17"],
    ["1Y", "2025-12-19"],
    ["3Y", "2023-07-19"],
    ["5Y", "2021-07-19"],
  ])("selects the %s calendar window", (range, firstDate) => {
    expect(selectChartRange(points, range).at(0)?.date).toBe(firstDate);
    expect(selectChartRange(points, range).at(-1)?.date).toBe("2026-07-17");
  });

  it("uses the final trading observation from each calendar week", () => {
    expect(resampleWeekly(points.slice(-5)).map((point) => point.date)).toEqual(["2026-07-17"]);
  });

  it("preserves the latest point when downsampling long windows", () => {
    const longSeries = Array.from({ length: 1_305 }, (_, index) => index);
    const sampled = downsampleChartRange(longSeries, 600);
    expect(sampled.length).toBeLessThanOrEqual(600);
    expect(sampled.at(-1)).toBe(1_304);
  });
});
