import type { PricePoint, ReleaseTiming, StatementReaction } from "@/lib/domain/types";

const roundedReturn = (later: number | undefined, earlier: number | undefined) =>
  later && earlier ? Number((later / earlier - 1).toFixed(4)) : null;

export function calculateStatementReaction(
  prices: PricePoint[],
  publishedAt: string,
  releaseTiming: ReleaseTiming,
): StatementReaction {
  const publishedMs = Date.parse(publishedAt);
  if (!Number.isFinite(publishedMs)) {
    return { previousClose: null, afterHoursReturn: null, nextOpenReturn: null, nextCloseReturn: null, fiveSessionReturn: null, provider: null, status: "MISSING" };
  }
  const eventDate = new Date(publishedMs).toISOString().slice(0, 10);
  const usable = prices
    .filter((price) => price.status === "LIVE" || price.status === "DELAYED")
    .sort((a, b) => a.date.localeCompare(b.date));
  const previous = [...usable].reverse().find((price) => releaseTiming === "AMC" ? price.date <= eventDate : price.date < eventDate);
  if (!previous) {
    return { previousClose: null, afterHoursReturn: null, nextOpenReturn: null, nextCloseReturn: null, fiveSessionReturn: null, provider: null, status: "MISSING" };
  }
  const following = usable.filter((price) => releaseTiming === "AMC" ? price.date > eventDate : price.date >= eventDate);
  return {
    previousClose: previous.close,
    afterHoursReturn: null,
    nextOpenReturn: null,
    nextCloseReturn: roundedReturn(following[0]?.close, previous.close),
    fiveSessionReturn: roundedReturn(following[4]?.close, previous.close),
    provider: previous.provider ?? null,
    status: previous.status,
  };
}
