import type { ReleaseTiming } from "@/lib/domain/types";
import type { EarningsReactionMetrics, ExtendedHoursBar } from "@/lib/earnings/types";

const FIVE_MINUTES = 5 * 60 * 1000;
const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function nyParts(timestamp: string) {
  const values = Object.fromEntries(formatter.formatToParts(new Date(timestamp)).map((part) => [part.type, part.value]));
  const hour = Number(values.hour);
  const minute = Number(values.minute);
  return { date: `${values.year}-${values.month}-${values.day}`, minuteOfDay: hour * 60 + minute };
}

function regular(bar: ExtendedHoursBar) {
  const minute = nyParts(bar.timestamp).minuteOfDay;
  return minute >= 570 && minute < 960;
}

function inExtendedSession(bar: ExtendedHoursBar, releaseTiming: ReleaseTiming) {
  const minute = nyParts(bar.timestamp).minuteOfDay;
  return releaseTiming === "AMC" ? minute >= 960 && minute < 1200 : minute >= 240 && minute < 570;
}

const round = (value: number) => Number(value.toFixed(6));
const returnFrom = (price: number | null, previousClose: number | null) => price === null || previousClose === null || previousClose === 0 ? null : round(price / previousClose - 1);
const maximum = (values: number[]) => values.length ? Math.max(...values) : null;
const minimum = (values: number[]) => values.length ? Math.min(...values) : null;

function weightedPrice(bars: ExtendedHoursBar[]) {
  if (!bars.length) return null;
  const withVolume = bars.filter((bar) => bar.volume > 0);
  if (!withVolume.length) return round(bars.reduce((sum, bar) => sum + (bar.vwap ?? bar.close), 0) / bars.length);
  const volume = withVolume.reduce((sum, bar) => sum + bar.volume, 0);
  return round(withVolume.reduce((sum, bar) => sum + (bar.vwap ?? bar.close) * bar.volume, 0) / volume);
}

export function calculateIntradayReaction(announcementAt: string, releaseTiming: ReleaseTiming, inputBars: ExtendedHoursBar[]): EarningsReactionMetrics {
  const eventMs = Date.parse(announcementAt);
  const bars = [...inputBars].filter((bar) => Number.isFinite(Date.parse(bar.timestamp))).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const eventDate = Number.isFinite(eventMs) ? nyParts(announcementAt).date : "";
  const regularBeforeEvent = bars.filter((bar) => regular(bar) && Date.parse(bar.timestamp) < eventMs);
  const previousClose = regularBeforeEvent.at(-1)?.close ?? null;
  const extended = bars.filter((bar) => {
    const start = Date.parse(bar.timestamp);
    return nyParts(bar.timestamp).date === eventDate
      && inExtendedSession(bar, releaseTiming)
      && start + FIVE_MINUTES > eventMs;
  });
  const firstThirtyMinutes = extended.slice(0, 6);
  const regularAfterEvent = bars.filter((bar) => regular(bar) && Date.parse(bar.timestamp) > eventMs);
  const nextSessionDate = regularAfterEvent.at(0) ? nyParts(regularAfterEvent[0].timestamp).date : null;
  const nextSession = nextSessionDate === null ? [] : regularAfterEvent.filter((bar) => nyParts(bar.timestamp).date === nextSessionDate);

  const firstFiveMinutePrice = extended.at(0)?.close ?? null;
  const thirtyMinuteVwap = weightedPrice(firstThirtyMinutes);
  const extendedHoursClose = extended.at(-1)?.close ?? null;
  const extendedHoursHigh = maximum(extended.map((bar) => bar.high));
  const extendedHoursLow = minimum(extended.map((bar) => bar.low));
  const nextOpen = nextSession.at(0)?.open ?? null;
  const nextClose = nextSession.at(-1)?.close ?? null;
  const nextSessionHigh = maximum(nextSession.map((bar) => bar.high));
  const nextSessionLow = minimum(nextSession.map((bar) => bar.low));

  return {
    reactionSession: releaseTiming === "AMC" ? "AFTER_HOURS" : "PREMARKET",
    previousClose,
    firstFiveMinutePrice,
    firstFiveMinuteReturn: returnFrom(firstFiveMinutePrice, previousClose),
    thirtyMinuteVwap,
    thirtyMinuteReturn: returnFrom(thirtyMinuteVwap, previousClose),
    extendedHoursClose,
    extendedHoursReturn: returnFrom(extendedHoursClose, previousClose),
    extendedHoursHigh,
    extendedHoursHighReturn: returnFrom(extendedHoursHigh, previousClose),
    extendedHoursLow,
    extendedHoursLowReturn: returnFrom(extendedHoursLow, previousClose),
    nextOpen,
    nextOpenReturn: returnFrom(nextOpen, previousClose),
    nextClose,
    nextCloseReturn: returnFrom(nextClose, previousClose),
    nextSessionHigh,
    nextSessionHighReturn: returnFrom(nextSessionHigh, previousClose),
    nextSessionLow,
    nextSessionLowReturn: returnFrom(nextSessionLow, previousClose),
    extendedHoursVolume: extended.length ? extended.reduce((sum, bar) => sum + bar.volume, 0) : null,
  };
}
