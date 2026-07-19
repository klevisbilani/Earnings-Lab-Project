export type ChartRange = "1D" | "5D" | "1M" | "3M" | "YTD" | "6M" | "1Y" | "3Y" | "5Y";
export type ChartInterval = "5m" | "15m" | "1h" | "1d" | "1wk";

export interface ChartRangeOption {
  value: ChartRange;
  label: string;
  interval: ChartInterval;
  intervalLabel: string;
  requiresIntraday: boolean;
}

export const CHART_RANGE_OPTIONS: ReadonlyArray<ChartRangeOption> = [
  { value: "1D", label: "1 day", interval: "5m", intervalLabel: "5-minute bars", requiresIntraday: true },
  { value: "5D", label: "5 days", interval: "15m", intervalLabel: "15-minute bars", requiresIntraday: true },
  { value: "1M", label: "1 month", interval: "1h", intervalLabel: "Hourly bars", requiresIntraday: true },
  { value: "3M", label: "3 months", interval: "1d", intervalLabel: "Daily bars", requiresIntraday: false },
  { value: "YTD", label: "Year to date", interval: "1d", intervalLabel: "Daily bars", requiresIntraday: false },
  { value: "6M", label: "6 months", interval: "1d", intervalLabel: "Daily bars", requiresIntraday: false },
  { value: "1Y", label: "1 year", interval: "1d", intervalLabel: "Daily bars", requiresIntraday: false },
  { value: "3Y", label: "3 years", interval: "1wk", intervalLabel: "Weekly bars", requiresIntraday: false },
  { value: "5Y", label: "5 years", interval: "1wk", intervalLabel: "Weekly bars", requiresIntraday: false },
];

const MONTHS_BY_RANGE: Partial<Record<ChartRange, number>> = {
  "1M": 1,
  "3M": 3,
  "6M": 6,
  "1Y": 12,
  "3Y": 36,
  "5Y": 60,
};

function parseTradingDate(value: string) {
  const timestamp = Date.parse(value.includes("T") ? value : `${value}T00:00:00Z`);
  return Number.isFinite(timestamp) ? new Date(timestamp) : null;
}

export function chartRangeOption(range: ChartRange) {
  return CHART_RANGE_OPTIONS.find((option) => option.value === range)!;
}

export function selectChartRange<T extends { date: string }>(data: readonly T[], range: ChartRange): T[] {
  if (data.length === 0) return [];

  const ordered = [...data].sort((a, b) => a.date.localeCompare(b.date));
  const latest = parseTradingDate(ordered.at(-1)!.date);
  if (!latest) return ordered;

  const start = new Date(latest);
  if (range === "1D") return ordered.slice(-1);
  if (range === "5D") return ordered.slice(-5);
  if (range === "YTD") {
    start.setUTCMonth(0, 1);
    start.setUTCHours(0, 0, 0, 0);
  } else {
    start.setUTCMonth(start.getUTCMonth() - (MONTHS_BY_RANGE[range] ?? 0));
  }

  return ordered.filter((point) => {
    const date = parseTradingDate(point.date);
    return date !== null && date >= start && date <= latest;
  });
}

export function resampleWeekly<T extends { date: string }>(data: readonly T[]): T[] {
  const weekly = new Map<string, T>();
  [...data].sort((a, b) => a.date.localeCompare(b.date)).forEach((point) => {
    const date = parseTradingDate(point.date);
    if (!date) return;
    const monday = new Date(date);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    weekly.set(monday.toISOString().slice(0, 10), point);
  });
  return [...weekly.values()];
}

export function downsampleChartRange<T>(data: readonly T[], maximumPoints = 600): T[] {
  if (data.length <= maximumPoints || maximumPoints < 2) return [...data];

  const stride = Math.ceil(data.length / maximumPoints);
  const sampled = data.filter((_, index) => index % stride === 0);
  const last = data.at(-1)!;
  if (sampled.at(-1) !== last) sampled.push(last);
  return sampled;
}
