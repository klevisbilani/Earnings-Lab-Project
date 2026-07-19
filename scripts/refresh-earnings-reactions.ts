import { closeDatabaseForTests } from "@/lib/db/database";
import { refreshEarningsReactions, type ReactionEventInput } from "@/lib/earnings/reaction-refresh";
import { MassiveMarketProvider } from "@/lib/providers/massive-market-provider";
import { YahooChartProvider } from "@/lib/providers/yahoo-chart-provider";
import type { EarningsReactionMarketProvider } from "@/lib/providers/types";
import { researchRepository } from "@/lib/repositories/research-repository";

function provider(): EarningsReactionMarketProvider {
  const massiveKey = process.env.MASSIVE_API_KEY?.trim();
  if (massiveKey) return new MassiveMarketProvider(massiveKey, process.env.MASSIVE_REALTIME_ENTITLED === "true");
  if (process.env.YAHOO_FINANCE_ENABLED !== "false") return new YahooChartProvider();
  throw new Error("Configure MASSIVE_API_KEY or enable the Yahoo Finance delayed fallback");
}

async function main() {
  try {
    const events = new Map<string, ReactionEventInput>();
    for (const stock of researchRepository.listStocks()) {
      for (const statement of researchRepository.getManagementStatements(stock.ticker, 20)) {
        if (statement.analysisMethod !== "SOURCE_REVIEWED" || statement.status === "DEMO" || statement.status === "MISSING") continue;
        events.set(statement.id, { id: statement.id, ticker: statement.ticker, announcementAt: statement.publishedAt, releaseTiming: statement.releaseTiming, sourceUrl: statement.sourceUrl });
      }
      for (const event of researchRepository.getVerifiedEvents(stock.ticker)) {
        if (!event.reactionEligible || !event.announcementAt || !event.releaseTiming) continue;
        events.set(event.id, { id: event.id, ticker: event.ticker, announcementAt: event.announcementAt, releaseTiming: event.releaseTiming, sourceUrl: event.sourceUrl });
      }
    }

    const selectedProvider = provider();
    const result = await refreshEarningsReactions(researchRepository, selectedProvider, [...events.values()]);
    console.log(JSON.stringify({ provider: selectedProvider.id, eligibleEvents: events.size, ...result }, null, 2));
    if (result.inserted === 0 && result.duplicates === 0) process.exitCode = 1;
  } finally {
    closeDatabaseForTests();
  }
}

void main();
