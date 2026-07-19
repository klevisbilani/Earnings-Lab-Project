import type { DataStatus, MomentumFeatures, PricePoint } from "@/lib/domain/types";
import type { EarningsSetupSummary, VerifiedEarningsEvent, VerifiedEventReaction } from "@/lib/earnings/types";

const round = (value: number, digits = 4) => Number(value.toFixed(digits));

function newYorkDate(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  return year && month && day ? `${year}-${month}-${day}` : null;
}

function missingReaction(eventId: string): VerifiedEventReaction {
  return {
    eventId,
    previousClose: null,
    nextCloseReturn: null,
    fiveSessionReturn: null,
    initialReactionReversed: null,
    priceProvider: null,
    status: "MISSING",
  };
}

function combinedStatus(event: VerifiedEarningsEvent, points: PricePoint[]): DataStatus {
  return event.provenance.status === "LIVE" && points.every((point) => point.status === "LIVE") ? "LIVE" : "DELAYED";
}

export function calculateVerifiedEventReaction(event: VerifiedEarningsEvent, prices: PricePoint[]): VerifiedEventReaction {
  if (!event.reactionEligible || event.timingBasis === "SEC_FILING_ONLY" || !event.announcementAt || !event.releaseTiming) {
    return missingReaction(event.id);
  }
  const announcementDate = newYorkDate(event.announcementAt);
  if (!announcementDate) return missingReaction(event.id);

  const usable = [...prices]
    .filter((point) => point.status === "LIVE" || point.status === "DELAYED")
    .sort((a, b) => a.date.localeCompare(b.date));
  if (usable.length === 0) return missingReaction(event.id);

  const previousIndex = event.releaseTiming === "AMC"
    ? usable.findLastIndex((point) => point.date <= announcementDate)
    : usable.findLastIndex((point) => point.date < announcementDate);
  if (previousIndex < 0) return missingReaction(event.id);

  const previous = usable[previousIndex];
  const next = usable[previousIndex + 1];
  const fifth = usable[previousIndex + 5];
  const nextCloseReturn = next && previous.close !== 0 ? round(next.close / previous.close - 1) : null;
  const fiveSessionReturn = fifth && previous.close !== 0 ? round(fifth.close / previous.close - 1) : null;
  const reversed = nextCloseReturn !== null && fiveSessionReturn !== null
    ? nextCloseReturn !== 0 && fiveSessionReturn !== 0 && Math.sign(nextCloseReturn) !== Math.sign(fiveSessionReturn)
    : null;

  return {
    eventId: event.id,
    previousClose: previous.close,
    nextCloseReturn,
    fiveSessionReturn,
    initialReactionReversed: reversed,
    priceProvider: previous.provider ?? null,
    status: nextCloseReturn === null ? "MISSING" : combinedStatus(event, fifth ? [previous, next, fifth] : [previous, next]),
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? round((sorted[middle - 1] + sorted[middle]) / 2) : sorted[middle];
}

export function summarizeEarningsSetup(
  events: VerifiedEarningsEvent[],
  reactions: VerifiedEventReaction[],
  momentum: MomentumFeatures,
): EarningsSetupSummary {
  const usable = reactions.filter((reaction) => reaction.status !== "MISSING" && reaction.nextCloseReturn !== null);
  const nextReturns = usable.flatMap((reaction) => reaction.nextCloseReturn === null ? [] : [reaction.nextCloseReturn]);
  const fiveSessionReturns = usable.flatMap((reaction) => reaction.fiveSessionReturn === null ? [] : [reaction.fiveSessionReturn]);
  const reversalValues = usable.flatMap((reaction) => reaction.initialReactionReversed === null ? [] : [reaction.initialReactionReversed]);
  const readiness = usable.length >= 8 ? "READY" : usable.length >= 4 ? "PARTIAL" : "INSUFFICIENT_DATA";
  const evidenceNote = usable.length === 0 && events.some((event) => event.timingBasis === "SEC_FILING_ONLY")
    ? "SEC filing evidence is verified, but actual release timing is not; reaction statistics remain unavailable."
    : usable.length < 4
      ? "Fewer than four verified reaction paths are available."
      : readiness === "PARTIAL"
        ? "Descriptive history is available, but the sample remains small."
        : "Verified reaction history is available for descriptive comparison.";

  return {
    readiness,
    verifiedEventCount: events.length,
    usableReactionCount: usable.length,
    medianAbsoluteNextCloseMove: median(nextReturns.map(Math.abs)),
    medianAbsoluteFiveSessionMove: median(fiveSessionReturns.map(Math.abs)),
    positiveNextCloseRate: nextReturns.length > 0 ? round(nextReturns.filter((value) => value > 0).length / nextReturns.length) : null,
    reversalRate: reversalValues.length > 0 ? round(reversalValues.filter(Boolean).length / reversalValues.length) : null,
    currentReturn20d: momentum.return20d,
    currentRelative60d: momentum.relative60d,
    evidenceNote,
  };
}
