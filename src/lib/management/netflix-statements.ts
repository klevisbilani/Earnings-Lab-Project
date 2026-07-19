import { createHash } from "node:crypto";
import type { ManagementGoal, ManagementTheme } from "@/lib/domain/types";

export interface SeedManagementStatement {
  id: string;
  ticker: string;
  fiscalQuarter: string;
  publishedAt: string;
  releaseTiming: "AMC";
  headline: string;
  themes: ManagementTheme[];
  goals: ManagementGoal[];
  risks: string[];
  sourceUrl: string;
  sourceType: "SHAREHOLDER_LETTER";
  analysisMethod: "SOURCE_REVIEWED";
  retrievedAt: string;
  status: "DELAYED";
  contentHash: string;
}

const retrievedAt = "2026-07-19T15:35:00.000Z";
const theme = (name: string, summary: string, evidence: string, trajectory: ManagementTheme["trajectory"], financialMechanism: string): ManagementTheme => ({ name, summary, evidence, trajectory, financialMechanism });
const goal = (statement: string, horizon: string, evidence: string): ManagementGoal => ({ statement, horizon, evidence });

const records: Omit<SeedManagementStatement, "contentHash">[] = [
  {
    id: "NFLX-management-2026-Q2-v2", ticker: "NFLX", fiscalQuarter: "Q2 2026", publishedAt: "2026-07-16T20:01:00.000Z", releaseTiming: "AMC",
    headline: "Guidance held while management broadened the definition of engagement and emphasized AI-enabled monetization.",
    themes: [
      theme("Revenue and margin discipline", "Management narrowed the annual revenue range while retaining its margin target.", "The letter set 2026 revenue at $51.0–$51.4B, operating margin at 31.5%, and described 20%+ operating-income growth.", "CONTINUING", "Execution against guidance may matter more than headline subscriber statistics."),
      theme("Advertising scale", "Advertising remained a central monetization priority, supported by programmatic tools and live inventory.", "Management continued to target approximately $3B of 2026 advertising revenue and described broader programmatic access.", "INTENSIFYING", "Advertising can diversify revenue but requires continued investment in technology and sales capabilities."),
      theme("Entertainment breadth", "Live programming, creators, podcasts and cloud games were framed as complementary forms of member value.", "Management separated engagement into quality, variety and quantity and highlighted live events despite their relatively small viewing-hour share.", "INTENSIFYING", "Broader formats may support acquisition and retention while increasing content and rights costs."),
      theme("AI across the service", "AI was presented as a tool for discovery, production efficiency and advertising workflows.", "The letter described natural-language discovery, production use across hundreds of titles, and advertising automation.", "INTENSIFYING", "Better personalization and lower production costs could help margins, but returns remain uncertain."),
    ],
    goals: [
      goal("Sustain healthy revenue growth while expanding operating profit, margin and free cash flow.", "2026 and beyond", "Management retained a 31.5% 2026 operating-margin target and approximately $12.5B free-cash-flow outlook."),
      goal("Approximately double advertising revenue to about $3B.", "FY 2026", "The annual advertising objective was maintained for a second consecutive quarter."),
      goal("Increase entertainment value through quality, variety and quantity.", "Next several quarters", "Live events, creator content, video podcasts and cloud games were presented as expansion areas."),
    ],
    risks: ["Revenue growth was forecast to decelerate in Q3.", "Content amortization remained elevated in the first half.", "Live and newer formats may add cost before their financial contribution is clear."],
    sourceUrl: "https://s22.q4cdn.com/959853165/files/doc_financials/2026/q2/FINAL-Q2-26-Shareholder-Letter.pdf", sourceType: "SHAREHOLDER_LETTER", analysisMethod: "SOURCE_REVIEWED", retrievedAt, status: "DELAYED",
  },
  {
    id: "NFLX-management-2026-Q1-v2", ticker: "NFLX", fiscalQuarter: "Q1 2026", publishedAt: "2026-04-16T20:01:00.000Z", releaseTiming: "AMC",
    headline: "Subscription upside supported guidance, while the strategy consolidated around entertainment value, technology and monetization.",
    themes: [
      theme("Revenue and margin discipline", "Q1 exceeded guidance but management left the full-year revenue and margin ranges unchanged.", "The letter retained $50.7–$51.7B of 2026 revenue and a 31.5% operating-margin target.", "CONTINUING", "Holding guidance after an early beat can indicate deliberate conservatism or expected later-quarter costs."),
      theme("Advertising scale", "Advertising was expected to approximately double during 2026.", "Management said recent pricing was progressing as expected and advertising remained on track for roughly $3B.", "INTENSIFYING", "Pricing and advertising were the principal incremental monetization mechanisms."),
      theme("Entertainment breadth", "The company expanded into regional live events, podcasts and a standalone children’s gaming application.", "Management tied these formats to increasing entertainment value and record internal quality engagement.", "INTENSIFYING", "New formats can make the service more indispensable but may have different acquisition and retention economics."),
      theme("AI across the service", "AI investment expanded from discovery toward creator tools and mobile-product redesign.", "Management highlighted an AI-tools acquisition, member-experience work and vertical mobile video.", "NEW", "Technology investment may improve engagement and production efficiency over time."),
      theme("Warner Bros. transaction", "The proposed transaction was no longer treated as necessary to achieve the strategy.", "Management described the transaction as a potential accelerant only at the right price and emphasized organic, licensing and partnership alternatives.", "DISRUPTED", "Removal of transaction risk refocused expectations on organic execution."),
    ],
    goals: [
      goal("Reach approximately $3B of advertising revenue.", "FY 2026", "Management described the objective as roughly twice the prior year."),
      goal("Deliver 31.5% operating margin.", "FY 2026", "Management expected second-half margin improvement after first-half content-amortization pressure."),
      goal("Improve the service faster than competitors.", "Long term", "Management organized its execution priorities around entertainment, technology and monetization."),
    ],
    risks: ["Content amortization growth was expected to pressure Q2 margin.", "Competitive intensity remained elevated.", "The strategy had to absorb the loss of the proposed acquisition accelerant."],
    sourceUrl: "https://s22.q4cdn.com/959853165/files/doc_financials/2026/q1/FINAL-Q1-26-Shareholder-Letter.pdf", sourceType: "SHAREHOLDER_LETTER", analysisMethod: "SOURCE_REVIEWED", retrievedAt, status: "DELAYED",
  },
  {
    id: "NFLX-management-2025-Q4-v2", ticker: "NFLX", fiscalQuarter: "Q4 2025", publishedAt: "2026-01-20T21:01:00.000Z", releaseTiming: "AMC",
    headline: "A strong 2025 shifted the discussion toward margin expansion, advertising scale and several newer entertainment initiatives.",
    themes: [
      theme("Revenue and margin discipline", "Management said it met or exceeded its 2025 objectives and targeted further margin expansion.", "The 2026 outlook called for 12%–14% revenue growth and a 31.5% operating margin.", "INTENSIFYING", "The market could increasingly judge execution against margin and free-cash-flow targets."),
      theme("Advertising scale", "Advertising became a material growth pillar after rapid expansion in 2025.", "The letter reported more than $1.5B of 2025 ad revenue and targeted an approximate doubling in 2026.", "INTENSIFYING", "Advertising growth can lift revenue without relying exclusively on membership and price increases."),
      theme("Entertainment breadth", "Management prioritized live events, video podcasts and cloud-first games alongside core series and films.", "The 2026 priorities explicitly included more content categories and continued live-event development.", "CONTINUING", "Format expansion may raise engagement and acquisition but changes the cost mix."),
      theme("Warner Bros. transaction", "Closing the proposed Warner Bros. acquisition was listed as a 2026 priority.", "Management treated the transaction as one of several major initiatives for the coming year.", "NEW", "The transaction introduced financing, integration and regulatory uncertainty."),
    ],
    goals: [
      goal("Generate $50.7–$51.7B of revenue and a 31.5% operating margin.", "FY 2026", "The outlook implied 12%–14% revenue growth and continued annual margin expansion."),
      goal("Roughly double advertising revenue.", "FY 2026", "Advertising was expected to build on more than $1.5B generated in 2025."),
      goal("Continue annual operating-margin expansion while reinvesting.", "Multi-year", "Management stated that annual expansion remained its intent, with year-to-year variation."),
    ],
    risks: ["Content amortization growth was expected to be first-half weighted.", "Acquisition-related expenses entered the annual margin outlook.", "New initiatives required investment alongside profitability goals."],
    sourceUrl: "https://s22.q4cdn.com/959853165/files/doc_financials/2025/q4/FINAL-Q4-25-Shareholder-Letter.pdf", sourceType: "SHAREHOLDER_LETTER", analysisMethod: "SOURCE_REVIEWED", retrievedAt, status: "DELAYED",
  },
  {
    id: "NFLX-management-2025-Q3-v2", ticker: "NFLX", fiscalQuarter: "Q3 2025", publishedAt: "2025-10-21T20:01:00.000Z", releaseTiming: "AMC",
    headline: "Healthy engagement and advertising momentum were offset by an unexpected tax-related margin shortfall.",
    themes: [
      theme("Revenue and margin discipline", "Revenue met guidance, but an unforecast tax expense caused a significant operating-margin miss.", "Management reduced its 2025 reported margin expectation after recording the Brazilian tax-related expense.", "DISRUPTED", "An otherwise healthy operating quarter demonstrated the market sensitivity to non-operating and one-off cost surprises."),
      theme("Advertising scale", "Advertising demand strengthened and upfront commitments expanded.", "Management described its strongest advertising-sales quarter and substantially higher U.S. upfront commitments.", "INTENSIFYING", "Advertising was progressing from a nascent initiative toward a measurable revenue driver."),
      theme("Entertainment breadth", "A strong slate and a major boxing event supported record viewing share in key markets.", "Management connected popular original content and live events with acquisition, retention and engagement.", "CONTINUING", "Content and live-event success can support pricing power and reduce churn."),
    ],
    goals: [
      goal("Sustain healthy revenue growth, expand margin and grow free cash flow.", "Multi-year", "The recurring financial objective remained unchanged despite the quarterly tax charge."),
      goal("Finish 2025 near $45.1B revenue and approximately 29% reported margin.", "FY 2025", "Revenue guidance was maintained while the reported margin forecast was reduced for the tax matter."),
      goal("Continue scaling advertising and live programming.", "Next several quarters", "Advertising commitments and live-event viewership were highlighted as evidence of progress."),
    ],
    risks: ["The Brazilian tax dispute reduced reported operating margin by more than five percentage points.", "Foreign-exchange movements remained a source of forecast variance.", "Large live events and premium content can increase cost and execution risk."],
    sourceUrl: "https://s22.q4cdn.com/959853165/files/doc_financials/2025/q3/FINAL-Q3-25-Shareholder-Letter.pdf", sourceType: "SHAREHOLDER_LETTER", analysisMethod: "SOURCE_REVIEWED", retrievedAt, status: "DELAYED",
  },
];

export const NETFLIX_MANAGEMENT_STATEMENTS: SeedManagementStatement[] = records.map((record) => ({
  ...record,
  contentHash: createHash("sha256").update(JSON.stringify(record)).digest("hex"),
}));
