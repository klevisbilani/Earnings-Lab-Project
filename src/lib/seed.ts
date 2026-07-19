import type Database from "better-sqlite3";
import type { NarrativeTopic, Provenance, SocialAttention } from "@/lib/domain/types";
import { NETFLIX_MANAGEMENT_STATEMENTS } from "@/lib/management/netflix-statements";

const DEMO_AS_OF = "2026-07-18T20:00:00.000Z";
const PRICE_AS_OF = "2026-07-17T20:00:00.000Z";
const PRICE_RETRIEVED_AT = "2026-07-19T12:08:37.000Z";

const STOCKS = [
  ["NFLX", "Netflix", "Communication Services", 68.95, "", "AMC", null, null, null, null, null, null, 0.62, 0.71, 1.8, 0.78],
  ["NVDA", "NVIDIA", "Information Technology", 202.81, "2026-08-26T20:20:00.000Z", "AMC", 0.066, 1.48, 45620, 0.025, null, null, 0.74, 0.88, 2.7, 0.84],
  ["AMD", "Advanced Micro Devices", "Information Technology", 495.76, "2026-07-28T20:15:00.000Z", "AMC", 0.082, 1.54, 8760, -0.012, null, null, 0.58, 0.76, 2.1, 0.72],
  ["MU", "Micron Technology", "Information Technology", 848.95, "2026-09-23T20:10:00.000Z", "AMC", 0.079, 3.01, 11240, 0.041, null, null, 0.81, 0.69, 1.4, 0.76],
  ["TSLA", "Tesla", "Consumer Discretionary", 380.84, "2026-07-22T20:05:00.000Z", "AMC", 0.087, 0.51, 24380, -0.033, 0.48, "Will TSLA deliver more than 2.0M vehicles in calendar 2026?", 0.55, 0.94, 3.3, 0.80],
  ["META", "Meta Platforms", "Communication Services", 646.01, "2026-07-29T20:05:00.000Z", "AMC", 0.052, 7.02, 49210, 0.011, null, null, 0.69, 0.64, 1.1, 0.83],
  ["AMZN", "Amazon", "Consumer Discretionary", 247.23, "2026-07-30T20:05:00.000Z", "AMC", 0.049, 1.36, 179200, 0.022, null, null, 0.64, 0.61, 0.9, 0.79],
  ["GOOGL", "Alphabet", "Communication Services", 346.77, "2026-07-28T20:05:00.000Z", "AMC", 0.045, 2.31, 96300, 0.008, null, null, 0.61, 0.52, 0.6, 0.81],
  ["MSFT", "Microsoft", "Information Technology", 393.82, "2026-07-29T20:10:00.000Z", "AMC", 0.041, 3.61, 73800, 0.017, null, null, 0.72, 0.57, 0.8, 0.86],
  ["AAPL", "Apple", "Information Technology", 333.74, "2026-07-30T20:30:00.000Z", "AMC", 0.038, 1.46, 89500, -0.006, null, null, 0.48, 0.66, 1.3, 0.82],
] as const;

const PRICE_SOURCE_SLUGS: Record<string, string> = {
  NFLX: "NFLX/netflix", NVDA: "NVDA/nvidia", AMD: "AMD/amd", MU: "MU/micron-technology", TSLA: "TSLA/tesla",
  META: "META/meta-platforms", AMZN: "AMZN/amazon", GOOGL: "GOOGL/alphabet", MSFT: "MSFT/microsoft", AAPL: "AAPL/apple",
};

function seededNoise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function demoProvenance(ticker: string, cutoff: string): Provenance {
  return {
    provider: "Earnings Lab deterministic demo",
    sourceId: `demo:${ticker}`,
    publishedAt: null,
    firstObservedAt: DEMO_AS_OF,
    retrievedAt: DEMO_AS_OF,
    dataCutoff: cutoff,
    rawValue: null,
    normalizedValue: null,
    confidence: 0.45,
    contentHash: null,
    status: "DEMO",
  };
}

export function seedDatabase(db: Database.Database) {
  const insertStock = db.prepare(`INSERT INTO stocks
    (ticker,company_name,sector,price,next_earnings_at,next_earnings_status,release_timing,status,implied_move,
     analyst_eps,analyst_revenue,analyst_revision,prediction_up_probability,prediction_question,narrative_score,
     social_score,social_z_score,data_quality)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertPrice = db.prepare(`INSERT INTO price_points VALUES (?,?,?,?,?,?,?)`);
  const insertMarketPrice = db.prepare(`INSERT INTO market_price_observations VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertEvent = db.prepare(`INSERT INTO earnings_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertNarrative = db.prepare(`INSERT INTO narrative_topics VALUES (?,?,?,?,?)`);
  const insertSocial = db.prepare(`INSERT INTO social_attention VALUES (?,?)`);
  const insertSource = db.prepare(`INSERT INTO source_status VALUES (?,?,?,?,?,?,?,?)`);
  const insertManagement = db.prepare(`INSERT OR IGNORE INTO management_statements VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  db.transaction(() => {
    STOCKS.forEach((row, stockIndex) => {
      insertStock.run(...row.slice(0, 5), row[0] === "NFLX" ? "MISSING" : "DEMO", row[5], "DEMO", ...row.slice(6));

      const ticker = row[0];
      const currentPrice = row[3];
      let benchmark = 430;
      const points: Array<{ date: string; close: number }> = [];
      const start = new Date("2021-07-19T20:00:00.000Z");
      let tradingDay = 0;
      for (let calendarDay = 0; calendarDay < 1827; calendarDay += 1) {
        const date = new Date(start.getTime() + calendarDay * 86_400_000);
        if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
        const progress = tradingDay / 1304;
        const base = currentPrice * (0.38 + 0.62 * progress);
        const cycle = Math.sin(tradingDay / (44 + stockIndex * 3)) * currentPrice * 0.07;
        const noise = (seededNoise(tradingDay + stockIndex * 1703) - 0.5) * currentPrice * 0.025;
        const close = Math.max(2, base + cycle + noise);
        benchmark *= 1 + 0.00035 + (seededNoise(tradingDay + 991) - 0.5) * 0.006;
        points.push({ date: date.toISOString().slice(0, 10), close });
        insertPrice.run(ticker, date.toISOString().slice(0, 10), close, Math.round(18_000_000 + seededNoise(tradingDay + stockIndex) * 62_000_000), benchmark, "DEMO", DEMO_AS_OF);
        tradingDay += 1;
      }
      const scale = currentPrice / points.at(-1)!.close;
      db.prepare("UPDATE price_points SET close = close * ? WHERE ticker = ?").run(scale, ticker);
      points.forEach((point) => { point.close *= scale; });
      const priceSourceId = `https://www.macrotrends.net/stocks/charts/${PRICE_SOURCE_SLUGS[ticker]}/stock-price-history`;
      insertMarketPrice.run(
        ticker, currentPrice, "USD", PRICE_AS_OF, PRICE_AS_OF, PRICE_RETRIEVED_AT, PRICE_RETRIEVED_AT,
        PRICE_RETRIEVED_AT, "Macrotrends delayed close snapshot", priceSourceId,
        JSON.stringify({ close: currentPrice, currency: "USD" }), JSON.stringify(currentPrice), 0.8, null, "DELAYED",
      );

      // Eight illustrative historical rows per name. Estimates/options remain null by design.
      for (let quarter = 0; quarter < 8; quarter += 1) {
        const point = points[Math.max(0, points.length - 65 * (quarter + 1))];
        const announcement = new Date(`${point.date}T20:05:00.000Z`);
        const cutoff = new Date(announcement.getTime() - 60 * 60 * 1000).toISOString();
        const nextReturn = (seededNoise(stockIndex * 101 + quarter * 13) - 0.48) * 0.18;
        const fiveReturn = nextReturn * 0.62 + (seededNoise(stockIndex * 211 + quarter) - 0.5) * 0.07;
        insertEvent.run(
          `${ticker}-demo-${quarter}`,
          ticker,
          `DEMO Q${4 - (quarter % 4)} ${2026 - Math.floor(quarter / 4)}`,
          announcement.toISOString(),
          cutoff,
          "AMC",
          point.close,
          null, null, null, null, null, null, null, null, null, null,
          JSON.stringify({ momentumOnly: true, status: "DEMO" }),
          nextReturn * 0.68,
          nextReturn * 0.82,
          nextReturn,
          fiveReturn,
          Math.max(nextReturn, 0) + 0.014,
          Math.min(nextReturn, 0) - 0.012,
          Math.sign(nextReturn) !== Math.sign(fiveReturn) ? 1 : 0,
          JSON.stringify(demoProvenance(ticker, cutoff)),
        );
      }

      const topics: NarrativeTopic[] = ticker === "NFLX"
        ? [
            { topic: "Live sports and events", tone: 0.7, strength: 0.82, novelty: 0.58, attentionAcceleration: 0.77, sourceCredibility: 0.72, financialMechanism: "Could expand engagement and advertising inventory, while raising rights costs.", revenueImplication: "POSITIVE", marginImplication: "MIXED", priceConfirmation: 0.61, crowding: 0.68, confidence: 0.64 },
            { topic: "Advertising tier", tone: 0.62, strength: 0.74, novelty: 0.41, attentionAcceleration: 0.55, sourceCredibility: 0.78, financialMechanism: "Higher monetization per engaged household, dependent on ad fill and measurement.", revenueImplication: "POSITIVE", marginImplication: "POSITIVE", priceConfirmation: 0.57, crowding: 0.59, confidence: 0.7 },
            { topic: "Content spending", tone: -0.12, strength: 0.55, novelty: 0.34, attentionAcceleration: 0.38, sourceCredibility: 0.66, financialMechanism: "A stronger slate can support retention but may pressure near-term free cash flow.", revenueImplication: "MIXED", marginImplication: "NEGATIVE", priceConfirmation: 0.43, crowding: 0.37, confidence: 0.58 },
          ]
        : [{ topic: "AI investment and monetization", tone: 0.38 + stockIndex * 0.02, strength: 0.55 + (stockIndex % 3) * 0.08, novelty: 0.42, attentionAcceleration: 0.48 + stockIndex * 0.03, sourceCredibility: 0.67, financialMechanism: "Potential revenue lift is balanced against capital and operating costs.", revenueImplication: "POSITIVE", marginImplication: "MIXED", priceConfirmation: 0.5, crowding: 0.62, confidence: 0.57 }];
      topics.forEach((topic, index) => insertNarrative.run(`${ticker}-topic-${index}`, ticker, JSON.stringify(topic), DEMO_AS_OF, "DEMO"));

      const social: SocialAttention = {
        mentionVolume: 1800 + stockIndex * 720,
        mentionZScore30d: row[14],
        mentionVelocityChange: 0.08 + stockIndex * 0.025,
        uniqueAuthors: 610 + stockIndex * 185,
        engagementPerPost: 14 + stockIndex * 2.1,
        bullishBalance: 0.46 + (stockIndex % 5) * 0.035,
        sourceCredibility: 0.42,
        repostConcentration: 0.31,
        spamConcentration: 0.17 + (stockIndex % 3) * 0.04,
        observedAt: DEMO_AS_OF,
        status: "DEMO",
      };
      insertSocial.run(ticker, JSON.stringify(social));
    });

    const sources = [
      ["price-dynamic", "Market prices", "Yahoo Finance Chart fallback", "MISSING", 0, null, "Automatic refresh has not succeeded yet. Yahoo is an unofficial fallback and is never labelled LIVE.", "YAHOO_FINANCE_ENABLED"],
      ["price-latest", "Market prices", "Macrotrends delayed close snapshot", "DELAYED", 0, PRICE_RETRIEVED_AT, "Split-adjusted July 17, 2026 regular-session closes, manually verified and stored with source URLs.", null],
      ["price-history", "Market price history", "Demo price generator", "DEMO", 0, DEMO_AS_OF, "Deterministic five-year series for interface and calculation testing; not historical market truth.", "MARKET_DATA_API_KEY"],
      ["sec-edgar-events", "Filings", "SEC EDGAR Submissions", "MISSING", 0, null, "Collector is implemented but requires a real identifying SEC_USER_AGENT before retrieval.", "SEC_USER_AGENT"],
      ["management-nflx", "Management commentary", "Netflix Investor Relations", "DELAYED", 1, "2026-07-19T15:35:00.000Z", "Four source-reviewed shareholder-letter analyses with official source links; other companies remain MISSING.", null],
      ["news", "News", "News provider", "MISSING", 0, null, "Narrative records are demonstrations, not retrieved articles.", "NEWS_API_KEY"],
      ["analysts", "Analyst estimates", "Estimate provider", "DEMO", 0, DEMO_AS_OF, "Upcoming consensus fields are demonstrations; historical estimates remain null.", "ANALYST_ESTIMATES_API_KEY"],
      ["options", "Options", "Options provider", "DEMO", 0, DEMO_AS_OF, "Upcoming implied moves are demonstrations; historical options fields remain null.", "OPTIONS_DATA_API_KEY"],
      ["markets", "Prediction markets", "Prediction market API", "DEMO", 0, DEMO_AS_OF, "Only resolution-question-matched contracts may enter a forecast.", "PREDICTION_MARKET_API_KEY"],
      ["reddit", "Social", "Reddit API", "MISSING", 0, null, "Aggregate social records are demonstrations; no posts were scraped.", "REDDIT_CLIENT_ID"],
      ["bluesky", "Social", "Bluesky API", "MISSING", 0, null, "Provider contract ready; credentials not configured.", "BLUESKY_APP_PASSWORD"],
      ["x", "Social", "X API", "MISSING", 0, null, "Provider contract ready; credentials not configured.", "X_BEARER_TOKEN"],
    ];
    sources.forEach((source) => insertSource.run(...source));
    NETFLIX_MANAGEMENT_STATEMENTS.forEach((statement) => insertManagement.run(
      statement.id, statement.ticker, statement.fiscalQuarter, statement.publishedAt, statement.releaseTiming,
      statement.headline, JSON.stringify({ themes: statement.themes, goals: statement.goals, risks: statement.risks }),
      statement.sourceUrl, statement.sourceType, statement.analysisMethod, statement.retrievedAt,
      statement.status, statement.contentHash,
    ));
  })();
}

export function seedVerifiedManagementStatements(db: Database.Database) {
  const insert = db.prepare(`INSERT OR IGNORE INTO management_statements VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.transaction(() => NETFLIX_MANAGEMENT_STATEMENTS.forEach((statement) => insert.run(
    statement.id, statement.ticker, statement.fiscalQuarter, statement.publishedAt, statement.releaseTiming,
    statement.headline, JSON.stringify({ themes: statement.themes, goals: statement.goals, risks: statement.risks }),
    statement.sourceUrl, statement.sourceType, statement.analysisMethod, statement.retrievedAt,
    statement.status, statement.contentHash,
  )))();
  db.prepare(`INSERT INTO source_status VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    provider=excluded.provider, status=excluded.status, configured=excluded.configured,
    last_retrieved_at=excluded.last_retrieved_at, description=excluded.description, env_var=excluded.env_var`).run(
    "management-nflx", "Management commentary", "Netflix Investor Relations", "DELAYED", 1,
    "2026-07-19T15:35:00.000Z", "Four source-reviewed shareholder-letter analyses with official source links; other companies remain MISSING.", null,
  );
}

export { DEMO_AS_OF, PRICE_AS_OF, PRICE_RETRIEVED_AT, PRICE_SOURCE_SLUGS, STOCKS };
