"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  CHART_RANGE_OPTIONS,
  chartRangeOption,
  downsampleChartRange,
  resampleWeekly,
  selectChartRange,
  type ChartInterval,
  type ChartRange,
} from "@/lib/chart-ranges";
import type { DisplayMarketSeries } from "@/lib/domain/types";

export interface ChartPoint { date: string; close: number; volume: number; ma50: number | null; ma200: number | null }

type IntradayState = {
  range: "1D" | "5D" | "1M";
  series: DisplayMarketSeries;
} | null;

type Overlay = "volume" | "ma50" | "ma200";

type TooltipDatum = {
  dataKey?: string | number;
  payload?: ChartPoint;
};

function parseChartDate(value: string) {
  return new Date(value.includes("T") ? value : `${value}T12:00:00Z`);
}

function chartDate(value: string, interval: ChartInterval, timeZone: string, detailed = false) {
  const date = parseChartDate(value);
  if (!Number.isFinite(date.getTime())) return value;
  if (interval === "5m" || interval === "15m") {
    return new Intl.DateTimeFormat("en-US", detailed
      ? { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
      : { timeZone, hour: "numeric", minute: "2-digit" }).format(date);
  }
  if (interval === "1h") {
    return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric" }).format(date);
  }
  return new Intl.DateTimeFormat("en-US", interval === "1wk"
    ? { timeZone: "UTC", month: "short", year: "2-digit" }
    : { timeZone: "UTC", month: "short", day: "numeric", year: detailed ? "numeric" : undefined }).format(date);
}

function compactVolume(value: number) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function signedPercent(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function ChartTooltip({
  active,
  payload,
  label,
  interval,
  timeZone,
  firstClose,
  overlays,
}: {
  active?: boolean;
  payload?: readonly TooltipDatum[];
  label?: string | number;
  interval: ChartInterval;
  timeZone: string;
  firstClose: number | null;
  overlays: ReadonlySet<Overlay>;
}) {
  const point = payload?.find((entry) => entry.payload)?.payload;
  if (!active || !point) return null;
  const periodReturn = firstClose ? ((point.close / firstClose) - 1) * 100 : null;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{chartDate(String(label ?? point.date), interval, timeZone, true)}</div>
      <div className="chart-tooltip-primary">
        <span>Adjusted close</span>
        <strong>${point.close.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
      </div>
      {periodReturn !== null ? <div className="chart-tooltip-row"><span>From range start</span><strong className={periodReturn >= 0 ? "positive" : "negative"}>{signedPercent(periodReturn)}</strong></div> : null}
      {overlays.has("volume") ? <div className="chart-tooltip-row"><span>Volume</span><strong>{compactVolume(point.volume)}</strong></div> : null}
      {overlays.has("ma50") && point.ma50 !== null ? <div className="chart-tooltip-row"><span>MA 50</span><strong>${point.ma50.toFixed(2)} <small>{signedPercent(((point.close / point.ma50) - 1) * 100)}</small></strong></div> : null}
      {overlays.has("ma200") && point.ma200 !== null ? <div className="chart-tooltip-row"><span>MA 200</span><strong>${point.ma200.toFixed(2)} <small>{signedPercent(((point.close / point.ma200) - 1) * 100)}</small></strong></div> : null}
    </div>
  );
}

export function PriceChart({ data, ticker }: { data: ChartPoint[]; ticker: string }) {
  const [range, setRange] = useState<ChartRange>("1Y");
  const [intraday, setIntraday] = useState<IntradayState>(null);
  const [overlays, setOverlays] = useState<Set<Overlay>>(() => new Set(["volume", "ma50", "ma200"]));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gradientId = useId().replaceAll(":", "");
  const option = chartRangeOption(range);

  useEffect(() => {
    if (!option.requiresIntraday) return;
    const controller = new AbortController();
    fetch(`/api/market-data/chart?ticker=${encodeURIComponent(ticker)}&range=${range}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as DisplayMarketSeries & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Intraday chart unavailable");
        setIntraday({ range: range as "1D" | "5D" | "1M", series: payload });
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(caught instanceof Error ? caught.message : "Intraday chart unavailable");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [option.requiresIntraday, range, ticker]);

  function selectRange(nextRange: ChartRange) {
    const nextOption = chartRangeOption(nextRange);
    setRange(nextRange);
    setLoading(nextOption.requiresIntraday);
    setError(null);
  }

  const localData = useMemo(() => {
    const selected = selectChartRange(data, range);
    const proportional = option.interval === "1wk" ? resampleWeekly(selected) : selected;
    return downsampleChartRange(proportional);
  }, [data, option.interval, range]);
  const hasSelectedIntraday = option.requiresIntraday && intraday?.range === range;
  const visibleData: ChartPoint[] = hasSelectedIntraday
    ? intraday.series.bars.map((bar) => ({ ...bar, ma50: null, ma200: null }))
    : option.requiresIntraday ? [] : localData;
  const timeZone = hasSelectedIntraday ? intraday.series.exchangeTimezone ?? "America/New_York" : "UTC";
  const firstDate = visibleData.at(0)?.date;
  const lastDate = visibleData.at(-1)?.date;
  const rangeDates = firstDate && lastDate
    ? `${chartDate(firstDate, option.interval, timeZone, true)} to ${chartDate(lastDate, option.interval, timeZone, true)}`
    : null;
  const firstClose = visibleData.at(0)?.close ?? null;
  const latestClose = visibleData.at(-1)?.close ?? null;
  const rangeReturn = firstClose && latestClose ? ((latestClose / firstClose) - 1) * 100 : null;

  function toggleOverlay(overlay: Overlay) {
    setOverlays((current) => {
      const next = new Set(current);
      if (next.has(overlay)) next.delete(overlay);
      else next.add(overlay);
      return next;
    });
  }

  return (
    <div className="price-chart-shell">
      <div className="chart-range-toolbar">
        <div className="chart-range-group" role="group" aria-label="Price chart time range">
          {CHART_RANGE_OPTIONS.map((rangeOption) => (
            <button
              key={rangeOption.value}
              type="button"
              className="chart-range-button"
              aria-label={`Show ${rangeOption.label.toLowerCase()} price movement using ${rangeOption.intervalLabel.toLowerCase()}`}
              aria-pressed={range === rangeOption.value}
              onClick={() => selectRange(rangeOption.value)}
            >
              {rangeOption.value}
            </button>
          ))}
        </div>
        <div className="chart-summary" aria-live="polite">
          <div><span>Last close</span><strong>{latestClose === null ? "MISSING" : `$${latestClose.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong></div>
          <div><span>{option.value} change</span><strong className={rangeReturn === null ? undefined : rangeReturn >= 0 ? "positive" : "negative"}>{rangeReturn === null ? "MISSING" : signedPercent(rangeReturn)}</strong></div>
        </div>
      </div>
      <div className="chart-subtoolbar">
        <p className="chart-note"><span>{loading ? "Loading delayed bars…" : rangeDates ?? "No observations"}</span>{option.requiresIntraday ? "Regular-session intraday bars from Yahoo Finance, unofficial delayed fallback." : "Split-adjusted closes. Long windows use the final observation from each trading week."}</p>
        <div className="chart-overlay-group" role="group" aria-label="Chart overlays">
          <button type="button" className="chart-overlay-button volume" aria-pressed={overlays.has("volume")} onClick={() => toggleOverlay("volume")}>Volume</button>
          <button type="button" className="chart-overlay-button ma50" aria-pressed={!option.requiresIntraday && overlays.has("ma50")} disabled={option.requiresIntraday} onClick={() => toggleOverlay("ma50")}>MA 50</button>
          <button type="button" className="chart-overlay-button ma200" aria-pressed={!option.requiresIntraday && overlays.has("ma200")} disabled={option.requiresIntraday} onClick={() => toggleOverlay("ma200")}>MA 200</button>
        </div>
      </div>
      {loading ? (
        <div className="chart-state" role="status"><strong>Loading {option.intervalLabel.toLowerCase()}</strong><span>Requesting the latest available regular-session history.</span></div>
      ) : error ? (
        <div className="chart-state" role="alert"><strong>Intraday history unavailable</strong><span>{error}. Choose 3M or a longer range to use stored daily history.</span></div>
      ) : (
        <div className="chart" role="img" aria-label={`${option.label} price and volume chart using ${option.intervalLabel.toLowerCase()}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={visibleData} margin={{ top: 14, right: 4, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.76 0.11 75)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="oklch(0.76 0.11 75)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="oklch(0.27 0.009 70)" strokeDasharray="2 5" vertical={false} />
              <XAxis dataKey="date" minTickGap={70} tickFormatter={(value: string) => chartDate(value, option.interval, timeZone)} tick={{ fill: "oklch(0.58 0.01 75)", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="price" orientation="right" domain={["auto", "auto"]} width={58} tickFormatter={(value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`} tick={{ fill: "oklch(0.58 0.01 75)", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="volume" hide domain={[0, "dataMax * 4.5"]} />
              <Tooltip cursor={{ stroke: "oklch(0.58 0.025 75)", strokeWidth: 1, strokeDasharray: "3 4" }} content={(props) => <ChartTooltip active={props.active} payload={props.payload as readonly TooltipDatum[]} label={props.label} interval={option.interval} timeZone={timeZone} firstClose={firstClose} overlays={overlays} />} />
              {overlays.has("volume") ? <Bar yAxisId="volume" dataKey="volume" fill="oklch(0.42 0.018 70)" fillOpacity={0.42} maxBarSize={4} isAnimationActive={false} name="Volume" /> : null}
              <Area yAxisId="price" type="monotone" dataKey="close" stroke="oklch(0.79 0.12 77)" fill={`url(#${gradientId})`} strokeWidth={2} activeDot={{ r: 4, fill: "oklch(0.92 0.008 75)", stroke: "oklch(0.76 0.11 75)", strokeWidth: 2 }} dot={false} isAnimationActive={false} name="Adjusted close" />
              {!option.requiresIntraday && overlays.has("ma50") ? <Line yAxisId="price" type="monotone" dataKey="ma50" stroke="oklch(0.72 0.09 230)" strokeWidth={1.25} dot={false} isAnimationActive={false} name="MA 50" connectNulls /> : null}
              {!option.requiresIntraday && overlays.has("ma200") ? <Line yAxisId="price" type="monotone" dataKey="ma200" stroke="oklch(0.67 0.12 25)" strokeWidth={1.25} dot={false} isAnimationActive={false} name="MA 200" connectNulls /> : null}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
