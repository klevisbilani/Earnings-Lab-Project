import type { EarningsEventSourceStatus, VerifiedEarningsEvent } from "@/lib/earnings/types";
import { SecEdgarProvider } from "@/lib/providers/sec-edgar-provider";
import type { EarningsCalendarProvider } from "@/lib/providers/types";
import { ResearchRepository } from "@/lib/repositories/research-repository";

export const WATCHLIST_CIKS = {
  NFLX: "0001065280",
  NVDA: "0001045810",
  AMD: "0000002488",
  MU: "0000723125",
  TSLA: "0001318605",
  META: "0001326801",
  AMZN: "0001018724",
  GOOGL: "0001652044",
  MSFT: "0000789019",
  AAPL: "0000320193",
} as const;

export interface EarningsRefreshResult {
  provider: string;
  refreshed: Array<{ ticker: string; eventCount: number }>;
  failed: Array<{ ticker: string; error: string }>;
}

interface VerifiedEventWriter {
  saveVerifiedEvents(events: VerifiedEarningsEvent[]): { inserted: number; duplicates: number };
  saveEarningsEventSourceStatus(status: EarningsEventSourceStatus): void;
}

interface RefreshOptions {
  watchlist?: Readonly<Record<string, string>>;
  provider?: EarningsCalendarProvider;
  repository?: VerifiedEventWriter;
  now?: () => Date;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown provider error";
}

function updateSourceStatus(
  repository: VerifiedEventWriter,
  result: EarningsRefreshResult,
  configured: boolean,
  realEventCount: number,
  lastRetrievedAt: string | null,
) {
  const successCount = result.refreshed.length;
  const failureCount = result.failed.length;
  const hasRealObservation = realEventCount > 0;
  const providerName = result.provider === "sec-edgar" ? "SEC EDGAR Submissions" : result.provider;
  const description = configured
    ? `${successCount} succeeded; ${failureCount} failed; ${realEventCount} verified SEC earnings observations retrieved. ${hasRealObservation ? "SEC filing observations are available." : "No verified SEC earnings observations were retrieved."}`
    : `SEC earnings refresh unavailable: ${result.failed[0]?.error ?? "SEC_USER_AGENT is not configured"}`;
  repository.saveEarningsEventSourceStatus({
    provider: providerName,
    status: hasRealObservation ? "LIVE" : "MISSING",
    configured,
    lastRetrievedAt,
    description,
  });
}

function validateRefreshCutoff(events: VerifiedEarningsEvent[], observedAtMs: number) {
  for (const event of events) {
    const timestamps = [
      event.filingAcceptedAt,
      event.announcementAt,
      event.provenance.publishedAt,
      event.provenance.firstObservedAt,
      event.provenance.retrievedAt,
      event.provenance.dataCutoff,
    ].filter((value): value is string => value !== null);
    if (timestamps.some((value) => {
      const valueMs = Date.parse(value);
      return !Number.isFinite(valueMs) || valueMs > observedAtMs;
    })) throw new Error("Post-cutoff earnings observation rejected");
  }
}

export function earningsRefreshExitCode(result: EarningsRefreshResult): 0 | 1 {
  return result.refreshed.length > 0 ? 0 : 1;
}

export async function refreshEarningsEvents(options: RefreshOptions = {}): Promise<EarningsRefreshResult> {
  const repository = options.repository ?? new ResearchRepository();
  const watchlist = options.watchlist ?? WATCHLIST_CIKS;
  const observedAt = (options.now ?? (() => new Date()))();
  const observedAtMs = observedAt.getTime();
  if (!Number.isFinite(observedAtMs)) throw new Error("Refresh observation timestamp is invalid");
  const result: EarningsRefreshResult = {
    provider: options.provider?.id ?? "sec-edgar",
    refreshed: [],
    failed: [],
  };

  let provider: EarningsCalendarProvider;
  try {
    provider = options.provider ?? new SecEdgarProvider({
      userAgent: process.env.SEC_USER_AGENT ?? "",
      now: () => new Date(observedAtMs),
    });
  } catch (error) {
    const message = errorMessage(error);
    for (const ticker of Object.keys(watchlist)) result.failed.push({ ticker, error: message });
    updateSourceStatus(repository, result, false, 0, null);
    return result;
  }

  let realEventCount = 0;
  let latestRetrieval: { value: string; time: number } | null = null;
  for (const [ticker, cik] of Object.entries(watchlist)) {
    try {
      const events = await provider.getHistoricalEvents(ticker, cik);
      validateRefreshCutoff(events, observedAtMs);
      const saved = repository.saveVerifiedEvents(events);
      const validEventCount = saved.inserted + saved.duplicates;
      if (validEventCount !== events.length) throw new Error("Earnings event persistence count mismatch");
      realEventCount += validEventCount;
      for (const event of events) {
        const time = Date.parse(event.provenance.retrievedAt);
        if (!latestRetrieval || time > latestRetrieval.time) {
          latestRetrieval = { value: event.provenance.retrievedAt, time };
        }
      }
      result.refreshed.push({ ticker, eventCount: events.length });
    } catch (error) {
      result.failed.push({ ticker, error: errorMessage(error) });
    }
  }

  updateSourceStatus(repository, result, true, realEventCount, latestRetrieval?.value ?? null);
  return result;
}
