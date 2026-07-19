import crypto from "node:crypto";
import type { ReleaseTiming } from "@/lib/domain/types";
import type { EarningsReactionObservation } from "@/lib/earnings/types";
import { calculateIntradayReaction } from "@/lib/earnings/intraday-reactions";
import type { EarningsReactionMarketProvider } from "@/lib/providers/types";

export interface ReactionEventInput {
  id: string;
  ticker: string;
  announcementAt: string;
  releaseTiming: ReleaseTiming;
  sourceUrl: string;
}

export interface ReactionObservationRepository {
  saveEarningsReaction(observation: EarningsReactionObservation): boolean;
}

export interface ReactionRefreshResult {
  inserted: number;
  duplicates: number;
  failed: Array<{ eventId: string; error: string }>;
}

export async function refreshEarningsReactions(
  repository: ReactionObservationRepository,
  provider: EarningsReactionMarketProvider,
  events: ReactionEventInput[],
): Promise<ReactionRefreshResult> {
  const result: ReactionRefreshResult = { inserted: 0, duplicates: 0, failed: [] };
  for (const event of events) {
    try {
      const series = await provider.getEventWindow(event.ticker, event.announcementAt);
      const hashPayload = JSON.stringify({ event, provider: series.provider, bars: series.bars });
      const contentHash = crypto.createHash("sha256").update(hashPayload).digest("hex");
      const observation: EarningsReactionObservation = {
        id: `rx_${event.id.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}_${contentHash.slice(0, 12)}`,
        eventId: event.id,
        ticker: event.ticker.toUpperCase(),
        eventType: "EARNINGS_RESULTS",
        eventSourceUrl: event.sourceUrl,
        announcementAt: event.announcementAt,
        releaseTiming: event.releaseTiming,
        provider: series.provider,
        sourceId: series.sourceId,
        retrievedAt: series.retrievedAt,
        barInterval: series.interval,
        rawBars: series.bars,
        metrics: calculateIntradayReaction(event.announcementAt, event.releaseTiming, series.bars),
        contentHash,
        status: series.status,
      };
      if (repository.saveEarningsReaction(observation)) result.inserted += 1;
      else result.duplicates += 1;
    } catch (error) {
      result.failed.push({ eventId: event.id, error: error instanceof Error ? error.message : "Unknown provider failure" });
    }
  }
  return result;
}
