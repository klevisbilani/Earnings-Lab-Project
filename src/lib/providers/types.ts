import type { EarningsEvent, MarketSeries, PricePoint, Provenance, SocialAttention, Stock } from "@/lib/domain/types";
import type { EventWindowSeries, VerifiedEarningsEvent } from "@/lib/earnings/types";

export interface AsOfRequest { ticker: string; cutoffAt: string }
export interface ProviderResult<T> { data: T | null; provenance: Provenance }

export interface MarketPriceProvider { getHistory(request: AsOfRequest): Promise<ProviderResult<PricePoint[]>> }
export interface DynamicMarketProvider {
  readonly id: string;
  getSeries(ticker: string): Promise<MarketSeries>;
}
export interface EarningsReactionMarketProvider {
  readonly id: string;
  getEventWindow(ticker: string, announcementAt: string): Promise<EventWindowSeries>;
}
export interface EarningsCalendarProvider {
  readonly id: string;
  getHistoricalEvents(ticker: string, cik: string): Promise<VerifiedEarningsEvent[]>;
}
export interface FilingProvider { getCompanyEvents(request: AsOfRequest): Promise<ProviderResult<EarningsEvent[]>> }
export interface EstimateProvider { getExpectations(request: AsOfRequest): Promise<ProviderResult<Pick<Stock, "analystEps" | "analystRevenue" | "analystRevision">>> }
export interface OptionsProvider { getImpliedMove(request: AsOfRequest): Promise<ProviderResult<number>> }
export interface PredictionMarketProvider { getContracts(request: AsOfRequest): Promise<ProviderResult<Array<{ question: string; probability: number; resolvesTo: string }>>> }
export interface NewsProvider { getStories(request: AsOfRequest): Promise<ProviderResult<Array<{ title: string; publishedAt: string; url: string }>>> }
export interface SocialProvider { getAttention(request: AsOfRequest): Promise<ProviderResult<SocialAttention>> }

export interface ProviderRegistry {
  prices: MarketPriceProvider;
  filings: FilingProvider;
  estimates: EstimateProvider;
  options: OptionsProvider;
  predictionMarkets: PredictionMarketProvider;
  news: NewsProvider;
  social: SocialProvider;
}
