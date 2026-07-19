export type DataStatus = "LIVE" | "DELAYED" | "DEMO" | "MISSING";
export type ReleaseTiming = "BMO" | "AMC";
export type ConfidenceLevel = "LOW" | "MEDIUM" | "HIGH";

export interface Provenance {
  provider: string;
  sourceId: string | null;
  publishedAt: string | null;
  firstObservedAt: string;
  retrievedAt: string;
  dataCutoff: string;
  rawValue: unknown;
  normalizedValue: unknown;
  confidence: number;
  contentHash?: string | null;
  status: DataStatus;
}

export interface Stock {
  ticker: string;
  companyName: string;
  sector: string;
  price: number;
  priceStatus: DataStatus;
  priceAsOf: string;
  priceRetrievedAt: string;
  priceProvider: string;
  priceSourceId: string;
  nextEarningsAt: string;
  nextEarningsStatus: DataStatus;
  releaseTiming: ReleaseTiming;
  status: DataStatus;
  impliedMove: number | null;
  analystEps: number | null;
  analystRevenue: number | null;
  analystRevision: number | null;
  predictionUpProbability: number | null;
  predictionQuestion: string | null;
  narrativeScore: number | null;
  socialScore: number | null;
  socialZScore: number | null;
  dataQuality: number;
}

export interface PricePoint {
  ticker: string;
  date: string;
  close: number;
  volume: number;
  benchmarkClose: number | null;
  status: DataStatus;
  asOf: string;
  retrievedAt?: string;
  provider?: string;
  sourceId?: string;
}

export interface MarketSeries {
  ticker: string;
  currency: string;
  exchangeTimezone: string | null;
  quote: {
    price: number;
    asOf: string;
    delayMinutes: number | null;
    marketState: string | null;
  };
  bars: Array<{
    date: string;
    asOf: string;
    close: number;
    adjustedClose: number;
    volume: number;
  }>;
  provider: string;
  sourceId: string;
  status: DataStatus;
  retrievedAt: string;
}

export interface DisplayMarketSeries {
  ticker: string;
  exchangeTimezone: string | null;
  interval: "5m" | "15m" | "1h";
  bars: Array<{
    date: string;
    close: number;
    volume: number;
  }>;
  provider: string;
  sourceId: string;
  status: DataStatus;
  retrievedAt: string;
}

export interface MomentumFeatures {
  return5d: number | null;
  return20d: number | null;
  return60d: number | null;
  return120d: number | null;
  return200d: number | null;
  return252d: number | null;
  relative60d: number | null;
  distanceMa20: number | null;
  distanceMa50: number | null;
  distanceMa200: number | null;
  regime5y: "EXPANSION" | "CONTRACTION" | "MIXED" | "MISSING";
}

export interface EarningsEvent {
  id: string;
  ticker: string;
  fiscalQuarter: string;
  announcementAt: string;
  forecastCutoffAt: string;
  releaseTiming: ReleaseTiming;
  previousClose: number;
  consensusEps: number | null;
  reportedEps: number | null;
  epsSurprise: number | null;
  consensusRevenue: number | null;
  reportedRevenue: number | null;
  revenueSurprise: number | null;
  guidance: string | null;
  analystRevisionTrend: number | null;
  impliedMove: number | null;
  predictionMarketContracts: string | null;
  preEarningsFeatures: string | null;
  afterHoursReturn: number | null;
  nextOpenReturn: number | null;
  nextCloseReturn: number | null;
  fiveSessionReturn: number | null;
  intradayHigh: number | null;
  intradayLow: number | null;
  initialReactionReversed: boolean | null;
  provenance: Provenance;
}

export interface NarrativeTopic {
  topic: string;
  tone: number;
  strength: number;
  novelty: number;
  attentionAcceleration: number;
  sourceCredibility: number;
  financialMechanism: string;
  revenueImplication: "POSITIVE" | "NEGATIVE" | "MIXED" | "UNKNOWN";
  marginImplication: "POSITIVE" | "NEGATIVE" | "MIXED" | "UNKNOWN";
  priceConfirmation: number;
  crowding: number;
  confidence: number;
}

export interface SocialAttention {
  mentionVolume: number | null;
  mentionZScore30d: number | null;
  mentionVelocityChange: number | null;
  uniqueAuthors: number | null;
  engagementPerPost: number | null;
  bullishBalance: number | null;
  sourceCredibility: number | null;
  repostConcentration: number | null;
  spamConcentration: number | null;
  observedAt: string;
  status: DataStatus;
}

export interface ManagementTheme {
  name: string;
  summary: string;
  evidence: string;
  trajectory: "NEW" | "CONTINUING" | "INTENSIFYING" | "DE-EMPHASIZED" | "DISRUPTED";
  financialMechanism: string;
}

export interface ManagementGoal {
  statement: string;
  horizon: string;
  evidence: string;
}

export interface StatementReaction {
  previousClose: number | null;
  afterHoursReturn: number | null;
  nextOpenReturn: number | null;
  nextCloseReturn: number | null;
  fiveSessionReturn: number | null;
  provider: string | null;
  status: DataStatus;
}

export interface ManagementStatement {
  id: string;
  ticker: string;
  fiscalQuarter: string;
  publishedAt: string;
  releaseTiming: ReleaseTiming;
  headline: string;
  themes: ManagementTheme[];
  goals: ManagementGoal[];
  risks: string[];
  sourceUrl: string;
  sourceType: "SHAREHOLDER_LETTER" | "EARNINGS_RELEASE" | "SEC_FILING" | "TRANSCRIPT";
  analysisMethod: "SOURCE_REVIEWED" | "RULE_BASED";
  retrievedAt: string;
  status: DataStatus;
  contentHash: string;
  reaction: StatementReaction;
}

export interface ForecastInputSnapshot {
  ticker: string;
  cutoffAt: string;
  createdAt: string;
  stock: Stock;
  momentum: MomentumFeatures;
  observations: Provenance[];
  narrativeWeight: 0;
  socialWeight: 0;
}

export interface ForecastQuantiles {
  q10: number;
  q25: number;
  q50: number;
  q75: number;
  q90: number;
}

export interface ForecastScenario {
  label: string;
  probability: number;
}

export type ConfidenceEvidenceStatus = "READY" | "PARTIAL" | "MISSING" | "SHADOW";

export interface ConfidenceEvidenceItem {
  id: string;
  label: string;
  status: ConfidenceEvidenceStatus;
  score: number;
  weight: number;
  reason: string;
  nextStep: string;
}

export interface ForecastConfidenceBreakdown {
  evidenceCoverage: number;
  sourceIntegrity: number;
  modelMaturity: {
    status: "UNTRAINED" | "VALIDATED";
    ceiling: number;
    reason: string;
  };
  items: ConfidenceEvidenceItem[];
}

export interface ForecastOutput {
  probabilityUp: number;
  probabilityDown: number;
  directionalCall: "UP" | "DOWN";
  confidence: number;
  confidenceLabel: ConfidenceLevel;
  confidenceBreakdown?: ForecastConfidenceBreakdown;
  featureContributions: Array<{ feature: string; contribution: number; note: string }>;
  impliedAbsoluteMove: number | null;
  probabilityInsideBand: number | null;
  probabilityOutsideBand: number | null;
  quantiles: ForecastQuantiles;
  scenarios: ForecastScenario[];
  epsBeatProbability: number | null;
  revenueBeatProbability: number | null;
  reactionPathAvailable: false;
}

export interface LockedForecast extends ForecastOutput {
  id: string;
  ticker: string;
  cutoffAt: string;
  createdAt: string;
  modelVersion: string;
  inputSnapshot: ForecastInputSnapshot;
  deterministicHash: string;
  status: "LOCKED";
}

export interface SourceStatus {
  id: string;
  category: string;
  provider: string;
  status: DataStatus;
  configured: boolean;
  lastRetrievedAt: string | null;
  description: string;
  envVar: string | null;
}
