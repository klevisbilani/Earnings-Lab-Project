import type { DataStatus, PricePoint, Provenance, ReleaseTiming } from "@/lib/domain/types";

export type EarningsFilingForm = "8-K" | "10-Q" | "10-K";
export type EarningsTimingBasis = "SEC_FILING_ONLY" | "COMPANY_IR" | "LICENSED_PROVIDER";
export type FeatureAdmissionStatus = "SHADOW" | "ELIGIBLE" | "ACTIVE";
export type ResearchReadiness = "READY" | "PARTIAL" | "INSUFFICIENT_DATA";
export type EarningsReactionSession = "AFTER_HOURS" | "PREMARKET";

export interface ExtendedHoursBar {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  vwap: number | null;
  transactions: number | null;
}

export interface EventWindowSeries {
  ticker: string;
  interval: "5m";
  bars: ExtendedHoursBar[];
  provider: string;
  sourceId: string;
  retrievedAt: string;
  status: "LIVE" | "DELAYED";
}

export interface EarningsReactionMetrics {
  reactionSession: EarningsReactionSession;
  previousClose: number | null;
  firstFiveMinutePrice: number | null;
  firstFiveMinuteReturn: number | null;
  thirtyMinuteVwap: number | null;
  thirtyMinuteReturn: number | null;
  extendedHoursClose: number | null;
  extendedHoursReturn: number | null;
  extendedHoursHigh: number | null;
  extendedHoursHighReturn: number | null;
  extendedHoursLow: number | null;
  extendedHoursLowReturn: number | null;
  nextOpen: number | null;
  nextOpenReturn: number | null;
  nextClose: number | null;
  nextCloseReturn: number | null;
  nextSessionHigh: number | null;
  nextSessionHighReturn: number | null;
  nextSessionLow: number | null;
  nextSessionLowReturn: number | null;
  extendedHoursVolume: number | null;
}

export interface EarningsReactionObservation {
  id: string;
  eventId: string;
  ticker: string;
  eventType: "EARNINGS_RESULTS";
  eventSourceUrl: string;
  announcementAt: string;
  releaseTiming: ReleaseTiming;
  provider: string;
  sourceId: string;
  retrievedAt: string;
  barInterval: "5m";
  rawBars: ExtendedHoursBar[];
  metrics: EarningsReactionMetrics;
  contentHash: string;
  status: "LIVE" | "DELAYED";
}

export interface VerifiedEventProvenance
  extends Omit<Provenance, "sourceId" | "publishedAt" | "contentHash" | "status"> {
  sourceId: string;
  publishedAt: string;
  contentHash: string;
  status: "LIVE" | "DELAYED";
}

export interface VerifiedEarningsEvent {
  id: string;
  ticker: string;
  accessionNumber: string;
  form: EarningsFilingForm;
  fiscalPeriod: string | null;
  filingAcceptedAt: string;
  announcementAt: string | null;
  releaseTiming: ReleaseTiming | null;
  timingBasis: EarningsTimingBasis;
  reactionEligible: boolean;
  sourceUrl: string;
  provenance: VerifiedEventProvenance;
}

export interface VerifiedEventReaction {
  eventId: string;
  previousClose: number | null;
  nextCloseReturn: number | null;
  fiveSessionReturn: number | null;
  initialReactionReversed: boolean | null;
  priceProvider: string | null;
  status: DataStatus;
}

export interface EarningsSetupSummary {
  readiness: ResearchReadiness;
  verifiedEventCount: number;
  usableReactionCount: number;
  medianAbsoluteNextCloseMove: number | null;
  medianAbsoluteFiveSessionMove: number | null;
  positiveNextCloseRate: number | null;
  reversalRate: number | null;
  currentReturn20d: number | null;
  currentRelative60d: number | null;
  evidenceNote: string;
}

export interface EarningsEventRepository {
  saveVerifiedEvents(events: VerifiedEarningsEvent[]): { inserted: number; duplicates: number };
  saveEarningsEventSourceStatus(status: EarningsEventSourceStatus): void;
  getVerifiedEvents(ticker?: string): VerifiedEarningsEvent[];
  getPrices(ticker: string, cutoffAt?: string): PricePoint[];
}

export interface EarningsEventSourceStatus {
  provider: string;
  status: "LIVE" | "MISSING";
  configured: boolean;
  lastRetrievedAt: string | null;
  description: string;
}
