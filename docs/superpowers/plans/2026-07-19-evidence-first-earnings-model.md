# Evidence-First Earnings Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace illustrative historical events with a low-cost, point-in-time SEC event ledger and translate verified price history into a compact earnings setup summary without adding unvalidated forecast weight.

**Architecture:** A credential-free SEC provider ingests immutable filing observations into SQLite without pretending the filing acceptance time is the earnings release time. A separate event-reaction calculator joins only reaction-eligible events whose actual announcement timing was verified by company IR or a licensed provider. The UI displays evidence coverage, historical magnitude, and a three-state research readiness result. Forecast coefficients remain unchanged; a feature registry records whether future features are `SHADOW`, `ELIGIBLE`, or `ACTIVE`.

**Tech Stack:** Next.js 16 App Router, TypeScript, React Server Components, SQLite/better-sqlite3, SEC EDGAR JSON APIs, Vitest.

---

## Scope and decision rules

Build now:

- SEC 8-K item 2.02 filing observations as evidence records. Filing acceptance never establishes the earnings announcement timestamp or release session.
- Immutable provenance with accepted, first-observed, retrieved, and cutoff timestamps.
- Daily next-close and five-session reactions calculated from split-adjusted provider prices.
- Historical median absolute move, directional hit rate, reversal rate, and sample size.
- A research state of `READY`, `PARTIAL`, or `INSUFFICIENT_DATA`.
- A feature registry that prevents untested features from receiving forecast weight.

Defer to separate provider-specific plans:

- Point-in-time analyst estimates and revision history.
- Historical options surfaces and event-volatility isolation.
- Intraday after-hours reaction paths.
- Transcript licensing and automated language scoring.
- Model training across the broader 50–100 stock universe.

No trading instruction is generated. `READY` means the evidence record is sufficiently complete for manual research, not BUY, SELL, or TRADE.

## File map

- Create `src/lib/earnings/types.ts`: verified event, reaction, aggregate, and readiness types.
- Create `src/lib/providers/sec-edgar-provider.ts`: SEC submissions normalization and HTTP provider for 8-K item 2.02 observations.
- Create `src/lib/providers/sec-edgar-provider.test.ts`: timestamp, form, item, and cutoff tests.
- Create `src/lib/earnings/event-reactions.ts`: pure daily-price reaction calculations and aggregates.
- Create `src/lib/earnings/event-reactions.test.ts`: BMO/AMC alignment, missing bars, and aggregate tests.
- Create `src/lib/earnings/refresh.ts`: provider orchestration and immutable persistence.
- Create `src/lib/earnings/refresh.test.ts`: idempotency and post-cutoff rejection tests.
- Create `scripts/refresh-earnings-events.ts`: local collection command.
- Create `src/components/earnings-setup-panel.tsx`: decision-focused evidence summary.
- Modify `src/lib/db/schema.sql`: immutable event observations and feature registry.
- Modify `src/lib/providers/types.ts`: `EarningsCalendarProvider` contract.
- Modify `src/lib/repositories/research-repository.ts`: verified event and aggregate queries.
- Modify `src/lib/domain/types.ts`: add setup summary to forecast input snapshot without using it in the baseline.
- Modify `src/app/earnings/page.tsx`: separate verified events from demonstrations.
- Modify `src/app/stocks/[ticker]/page.tsx`: add the setup panel.
- Modify `src/app/model/page.tsx`: document the feature-admission rule.
- Modify `src/app/sources/page.tsx`: show SEC retrieval health.
- Modify `package.json`, `.env.example`, and `README.md`: collection command and limitations.

### Task 1: Add immutable SEC event storage

**Files:**
- Create: `src/lib/earnings/types.ts`
- Modify: `src/lib/db/schema.sql`
- Modify: `src/lib/providers/types.ts`

- [ ] **Step 1: Define the event and setup types**

Create `src/lib/earnings/types.ts`:

```ts
import type { DataStatus, PricePoint, Provenance, ReleaseTiming } from "@/lib/domain/types";

export type EarningsFilingForm = "8-K" | "10-Q" | "10-K";
export type FeatureAdmissionStatus = "SHADOW" | "ELIGIBLE" | "ACTIVE";
export type ResearchReadiness = "READY" | "PARTIAL" | "INSUFFICIENT_DATA";

export type VerifiedEventProvenance = Omit<Provenance, "sourceId" | "publishedAt" | "contentHash" | "status"> & {
  sourceId: string;
  publishedAt: string;
  contentHash: string;
  status: "LIVE" | "DELAYED";
};

export interface VerifiedEarningsEvent {
  id: string;
  ticker: string;
  accessionNumber: string;
  form: EarningsFilingForm;
  fiscalPeriod: string | null;
  filingAcceptedAt: string;
  announcementAt: string | null;
  releaseTiming: ReleaseTiming | null;
  timingBasis: "SEC_FILING_ONLY" | "COMPANY_IR" | "LICENSED_PROVIDER";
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
  saveVerifiedEvents(events: VerifiedEarningsEvent[]): void;
  getVerifiedEvents(ticker?: string): VerifiedEarningsEvent[];
  getPrices(ticker: string, cutoffAt?: string): PricePoint[];
}
```

- [ ] **Step 2: Add immutable observation and registry tables**

Append to `src/lib/db/schema.sql`:

```sql
CREATE TABLE IF NOT EXISTS earnings_event_observations (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  accession_number TEXT NOT NULL,
  form TEXT NOT NULL CHECK (form IN ('8-K','10-Q','10-K')),
  fiscal_period TEXT,
  filing_accepted_at TEXT NOT NULL,
  announcement_at TEXT,
  release_timing TEXT CHECK (release_timing IN ('BMO','AMC')),
  timing_basis TEXT NOT NULL CHECK (timing_basis IN ('SEC_FILING_ONLY','COMPANY_IR','LICENSED_PROVIDER')),
  reaction_eligible INTEGER NOT NULL CHECK (reaction_eligible IN (0,1)),
  source_url TEXT NOT NULL,
  source_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  published_at TEXT NOT NULL,
  first_observed_at TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  data_cutoff TEXT NOT NULL,
  raw_value TEXT NOT NULL,
  normalized_value TEXT NOT NULL,
  confidence REAL NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED')),
  CHECK (reaction_eligible = 0 OR (announcement_at IS NOT NULL AND release_timing IS NOT NULL AND timing_basis != 'SEC_FILING_ONLY')),
  UNIQUE(ticker, accession_number)
);

CREATE INDEX IF NOT EXISTS earnings_event_observations_ticker_time
ON earnings_event_observations(ticker, announcement_at DESC);

CREATE TRIGGER IF NOT EXISTS earnings_event_observations_immutable_update
BEFORE UPDATE ON earnings_event_observations
BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;

CREATE TRIGGER IF NOT EXISTS earnings_event_observations_immutable_delete
BEFORE DELETE ON earnings_event_observations
BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;

CREATE TABLE IF NOT EXISTS feature_registry (
  feature_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  admission_status TEXT NOT NULL CHECK (admission_status IN ('SHADOW','ELIGIBLE','ACTIVE')),
  forecast_weight REAL NOT NULL CHECK (forecast_weight = 0 OR admission_status = 'ACTIVE'),
  data_requirement TEXT NOT NULL,
  evaluation_note TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

- [ ] **Step 3: Add the provider contract**

Add to `src/lib/providers/types.ts`:

```ts
import type { VerifiedEarningsEvent } from "@/lib/earnings/types";

export interface EarningsCalendarProvider {
  readonly id: string;
  getHistoricalEvents(ticker: string, cik: string): Promise<VerifiedEarningsEvent[]>;
}
```

- [ ] **Step 4: Run type checking**

Run: `npm run typecheck`

Expected: PASS after unused duplicate imports are consolidated.

- [ ] **Step 5: Commit**

```bash
git add src/lib/earnings/types.ts src/lib/db/schema.sql src/lib/providers/types.ts
git commit -m "feat: add immutable verified earnings event schema"
```

### Task 2: Implement the credential-free SEC provider

**Files:**
- Create: `src/lib/providers/sec-edgar-provider.ts`
- Create: `src/lib/providers/sec-edgar-provider.test.ts`

- [ ] **Step 1: Write normalization tests**

Create `src/lib/providers/sec-edgar-provider.test.ts` with fixtures covering one 8-K item 2.02, one unrelated 8-K, one 10-Q that must not become a reaction anchor, and one post-observation filing:

```ts
import { describe, expect, it } from "vitest";
import { normalizeSecEvents } from "@/lib/providers/sec-edgar-provider";

const payload = {
  filings: { recent: {
    accessionNumber: ["0001-26-000003", "0001-26-000002", "0001-26-000001", "0001-26-000000"],
    form: ["8-K", "8-K", "10-Q", "8-K"],
    items: ["2.02,9.01", "5.02", "", "2.02"],
    acceptanceDateTime: ["2026-07-17T20:10:00.000Z", "2026-06-01T12:00:00.000Z", "2026-04-20T12:00:00.000Z", "2026-07-20T12:00:00.000Z"],
    filingDate: ["2026-07-17", "2026-06-01", "2026-04-20", "2026-07-20"],
    reportDate: ["2026-06-30", "", "2026-03-31", "2026-06-30"],
    primaryDocument: ["earnings.htm", "officer.htm", "quarter.htm", "future.htm"],
  } },
};

describe("SEC event normalization", () => {
  it("keeps item 2.02 earnings 8-K filings but rejects unrelated, periodic, and post-cutoff records", () => {
    const events = normalizeSecEvents("MU", "0000723125", payload, "2026-07-18T10:00:00.000Z");
    expect(events.map((event) => event.accessionNumber)).toEqual(["0001-26-000003"]);
    expect(events[0]).toMatchObject({ announcementAt: null, releaseTiming: null, timingBasis: "SEC_FILING_ONLY", reactionEligible: false });
    expect(events.every((event) => event.provenance.firstObservedAt <= "2026-07-18T10:00:00.000Z")).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run: `npm test -- src/lib/providers/sec-edgar-provider.test.ts`

Expected: FAIL because `normalizeSecEvents` does not exist.

- [ ] **Step 3: Implement normalization and HTTP retrieval**

Create `src/lib/providers/sec-edgar-provider.ts` with:

```ts
import { createHash } from "node:crypto";
import type { EarningsCalendarProvider } from "@/lib/providers/types";
import type { EarningsFilingForm, VerifiedEarningsEvent } from "@/lib/earnings/types";

type Recent = {
  accessionNumber?: string[];
  form?: string[];
  items?: string[];
  acceptanceDateTime?: string[];
  filingDate?: string[];
  reportDate?: string[];
  primaryDocument?: string[];
};

type SecSubmissions = { filings?: { recent?: Recent } };

export function normalizeSecEvents(ticker: string, cik: string, payload: SecSubmissions, observedAt: string): VerifiedEarningsEvent[] {
  const recent = payload.filings?.recent ?? {};
  return (recent.accessionNumber ?? []).flatMap((accessionNumber, index) => {
    const form = recent.form?.[index] as EarningsFilingForm | undefined;
    const items = recent.items?.[index] ?? "";
    const accepted = recent.acceptanceDateTime?.[index];
    if (!accepted || !Number.isFinite(Date.parse(accepted))) return [];
    const isEarningsAnchor = form === "8-K" && items.split(",").map((item) => item.trim()).includes("2.02");
    const primaryDocument = recent.primaryDocument?.[index];
    if (!isEarningsAnchor || !primaryDocument || Date.parse(accepted) > Date.parse(observedAt)) return [];
    const accessionPath = accessionNumber.replaceAll("-", "");
    const sourceUrl = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accessionPath}/${primaryDocument}`;
    const contentHash = createHash("sha256").update(JSON.stringify({ ticker, accessionNumber, form, accepted, sourceUrl })).digest("hex");
    return [{
      id: `sec_${ticker}_${accessionPath}`,
      ticker,
      accessionNumber,
      form,
      fiscalPeriod: recent.reportDate?.[index] || null,
      filingAcceptedAt: accepted,
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
      sourceUrl,
      provenance: {
        provider: "SEC EDGAR Submissions",
        sourceId: sourceUrl,
        publishedAt: accepted,
        firstObservedAt: observedAt,
        retrievedAt: observedAt,
        dataCutoff: observedAt,
        rawValue: { accessionNumber, form, items },
        normalizedValue: { accepted, fiscalPeriod: recent.reportDate?.[index] || null },
        confidence: form === "8-K" ? 0.95 : 0.8,
        contentHash,
        status: "LIVE",
      },
    }];
  }).sort((a, b) => b.announcementAt.localeCompare(a.announcementAt));
}

export class SecEdgarProvider implements EarningsCalendarProvider {
  readonly id = "sec-edgar";
  constructor(
    private readonly userAgent: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getHistoricalEvents(ticker: string, cik: string) {
    const observedAt = this.now().toISOString();
    const response = await this.fetcher(`https://data.sec.gov/submissions/CIK${cik.padStart(10, "0")}.json`, {
      headers: { Accept: "application/json", "User-Agent": this.userAgent },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`SEC submissions request failed (${response.status})`);
    return normalizeSecEvents(ticker, cik, await response.json() as SecSubmissions, observedAt);
  }
}
```

- [ ] **Step 4: Run provider tests**

Run: `npm test -- src/lib/providers/sec-edgar-provider.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/providers/sec-edgar-provider.ts src/lib/providers/sec-edgar-provider.test.ts
git commit -m "feat: normalize earnings events from SEC submissions"
```

### Task 3: Persist SEC events idempotently and reject future observations

**Files:**
- Create: `src/lib/earnings/refresh.ts`
- Create: `src/lib/earnings/refresh.test.ts`
- Create: `scripts/refresh-earnings-events.ts`
- Modify: `src/lib/repositories/research-repository.ts`
- Modify: `package.json`

- [ ] **Step 1: Add repository persistence methods**

Add `saveVerifiedEvents()` and `getVerifiedEvents()` to `ResearchRepository`. Persistence must use a targeted `ON CONFLICT(ticker, accession_number) DO NOTHING`, return inserted/duplicate counts, validate every provenance timestamp against both `dataCutoff` and the refresh service's trusted observation boundary, and never suppress other SQL constraints:

```ts
saveVerifiedEvents(events: VerifiedEarningsEvent[]) {
  const insert = this.db.prepare(`INSERT INTO earnings_event_observations
    (id,ticker,accession_number,form,fiscal_period,filing_accepted_at,announcement_at,release_timing,timing_basis,reaction_eligible,source_url,source_id,provider,published_at,first_observed_at,retrieved_at,data_cutoff,raw_value,normalized_value,confidence,content_hash,status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(ticker, accession_number) DO NOTHING`);
  this.db.transaction(() => events.forEach((event) => {
    const p = event.provenance;
    const cutoff = Date.parse(p.dataCutoff);
    if ([p.publishedAt, p.firstObservedAt, p.retrievedAt].filter(Boolean).some((value) => Date.parse(value!) > cutoff)) {
      throw new Error("Post-cutoff earnings observation rejected");
    }
    insert.run(event.id, event.ticker, event.accessionNumber, event.form, event.fiscalPeriod,
      event.filingAcceptedAt, event.announcementAt, event.releaseTiming, event.timingBasis,
      Number(event.reactionEligible), event.sourceUrl, p.sourceId, p.provider, p.publishedAt,
      p.firstObservedAt, p.retrievedAt, p.dataCutoff, JSON.stringify(p.rawValue),
      JSON.stringify(p.normalizedValue), p.confidence, p.contentHash, p.status);
  }))();
}
```

Map rows back to `VerifiedEarningsEvent` without reading `earnings_events`, which remains the demonstration archive until migration is complete.

- [ ] **Step 2: Write persistence tests**

Create `src/lib/earnings/refresh.test.ts` using an in-memory database. Assert that saving the same accession twice produces one row, attempts to update it hit the immutable trigger, and a first-observed time after cutoff throws `Post-cutoff earnings observation rejected`.

- [ ] **Step 3: Implement refresh orchestration**

Create `src/lib/earnings/refresh.ts` with a fixed, reviewed CIK map:

```ts
export const WATCHLIST_CIKS: Record<string, string> = {
  NFLX: "0001065280", NVDA: "0001045810", AMD: "0000002488", MU: "0000723125",
  TSLA: "0001318605", META: "0001326801", AMZN: "0001018724", GOOGL: "0001652044",
  MSFT: "0000789019", AAPL: "0000320193",
};
```

Export `refreshVerifiedEarningsEvents({ provider, repository, observedAt })`, fetch tickers sequentially to respect SEC traffic, persist successful results, isolate per-ticker errors, and update `source_status` with the latest retrieval time.

- [ ] **Step 4: Add the collection script**

Create `scripts/refresh-earnings-events.ts`:

```ts
import { refreshVerifiedEarningsEvents } from "@/lib/earnings/refresh";

refreshVerifiedEarningsEvents().then((result) => {
  console.log(JSON.stringify(result, null, 2));
  if (result.refreshed.length === 0) process.exitCode = 1;
});
```

Add to `package.json`:

```json
"refresh:earnings": "node --import tsx scripts/refresh-earnings-events.ts"
```

- [ ] **Step 5: Run tests and the collector**

Run: `npm test -- src/lib/earnings/refresh.test.ts`

Expected: PASS.

Run: `npm run refresh:earnings`

Expected: JSON listing refreshed tickers or explicit provider failures. No demo rows are promoted when SEC is unreachable.

- [ ] **Step 6: Commit**

```bash
git add src/lib/earnings src/lib/repositories/research-repository.ts scripts/refresh-earnings-events.ts package.json
git commit -m "feat: collect immutable SEC earnings events"
```

### Task 4: Calculate legitimate daily reaction summaries

**Files:**
- Create: `src/lib/earnings/event-reactions.ts`
- Create: `src/lib/earnings/event-reactions.test.ts`
- Modify: `src/lib/repositories/research-repository.ts`

- [ ] **Step 1: Write pure reaction tests**

Test both release timings against a six-session fixture whose events have `reactionEligible: true` and a non-SEC timing basis:

```ts
expect(calculateVerifiedEventReaction(amcEvent, prices).nextCloseReturn).toBeCloseTo(0.10);
expect(calculateVerifiedEventReaction(bmoEvent, prices).nextCloseReturn).toBeCloseTo(0.05);
expect(summarizeEarningsSetup(events, reactions, momentum).readiness).toBe("READY");
```

Also assert that SEC-filing-only observations return `MISSING` and are excluded from aggregates, missing provider prices return `MISSING`, fewer than four usable events return `INSUFFICIENT_DATA`, and four to seven usable events return `PARTIAL`.

- [ ] **Step 2: Implement event alignment**

Create `src/lib/earnings/event-reactions.ts` with these rules:

```ts
// AMC: previousClose = announcement date close; nextClose = following session close.
// BMO: previousClose = session before announcement date; nextClose = announcement date close.
// fiveSessionReturn uses the fifth regular-session close after previousClose.
// reversal means next-close and five-session returns have opposite non-zero signs.
// SEC_FILING_ONLY or reactionEligible=false: return MISSING and never infer a reaction anchor.
```

Export:

```ts
export function calculateVerifiedEventReaction(event: VerifiedEarningsEvent, prices: PricePoint[]): VerifiedEventReaction;
export function summarizeEarningsSetup(
  events: VerifiedEarningsEvent[],
  reactions: VerifiedEventReaction[],
  momentum: MomentumFeatures,
): EarningsSetupSummary;
```

Readiness thresholds are deliberately simple:

```ts
const readiness = usable >= 8 ? "READY" : usable >= 4 ? "PARTIAL" : "INSUFFICIENT_DATA";
```

Use medians rather than means to reduce the influence of one extreme earnings gap.

- [ ] **Step 3: Add repository summary query**

Add `getEarningsSetupSummary(ticker)` to `ResearchRepository`. It must obtain verified events from `earnings_event_observations`, prices from `getPrices()`, reactions from the pure calculator, and current momentum from `calculateMomentum()`.

- [ ] **Step 4: Run tests**

Run: `npm test -- src/lib/earnings/event-reactions.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/earnings/event-reactions.ts src/lib/earnings/event-reactions.test.ts src/lib/repositories/research-repository.ts
git commit -m "feat: summarize verified earnings reaction history"
```

### Task 5: Add a decision-focused setup panel without changing model weight

**Files:**
- Create: `src/components/earnings-setup-panel.tsx`
- Modify: `src/app/stocks/[ticker]/page.tsx`
- Modify: `src/app/earnings/page.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1: Create the setup panel**

Render exactly six fields:

1. Research readiness.
2. Verified/usable event count.
3. Median absolute next-close move.
4. Median absolute five-session move.
5. Positive next-close rate.
6. Reversal rate.

Use this explanatory footer:

```tsx
<p className="cell-sub">
  Descriptive verified history only. It has zero forecast weight and is not a trading instruction.
</p>
```

Show `MISSING` for null values and use a `LIVE` or `DELAYED` status badge based on the underlying event and price providers.

- [ ] **Step 2: Add the panel to every stock page**

In `src/app/stocks/[ticker]/page.tsx`, obtain `researchRepository.getEarningsSetupSummary(ticker)` and place `EarningsSetupPanel` after the price chart and before `ForecastPanel`. Do not pass outcomes into `generateBaseline()`.

- [ ] **Step 3: Separate verified and demo archives**

In `src/app/earnings/page.tsx`, render:

- `Verified filing events`, sourced only from `earnings_event_observations`.
- `Demonstration event rows`, visibly marked DEMO and collapsed below the verified section.

Do not merge them into one count or table.

- [ ] **Step 4: Add responsive styles**

Reuse `.metric-grid`, `.metric`, `.status`, and existing typography. Add only `.setup-note` and `.verified-events-summary` if needed; do not introduce another card visual system.

- [ ] **Step 5: Run UI checks**

Run: `npm run typecheck && npm run lint && npm run build`

Expected: all commands exit 0; `/stocks/MU` and `/earnings` remain dynamic routes.

- [ ] **Step 6: Commit**

```bash
git add src/components/earnings-setup-panel.tsx src/app/stocks/[ticker]/page.tsx src/app/earnings/page.tsx src/app/globals.css
git commit -m "feat: display verified earnings setup evidence"
```

### Task 6: Enforce feature admission before model use

**Files:**
- Create: `src/lib/forecast/feature-registry.ts`
- Create: `src/lib/forecast/feature-registry.test.ts`
- Modify: `src/lib/forecast/generator.ts`
- Modify: `src/app/model/page.tsx`

- [ ] **Step 1: Write admission tests**

Assert:

```ts
expect(forecastWeight({ admissionStatus: "SHADOW", forecastWeight: 0.2 })).toBe(0);
expect(forecastWeight({ admissionStatus: "ELIGIBLE", forecastWeight: 0.2 })).toBe(0);
expect(forecastWeight({ admissionStatus: "ACTIVE", forecastWeight: 0.2 })).toBe(0.2);
```

Also scan `generator.ts` and assert that no feature ID absent from the registry is referenced.

- [ ] **Step 2: Implement the registry guard**

Create `src/lib/forecast/feature-registry.ts`:

```ts
import type { FeatureAdmissionStatus } from "@/lib/earnings/types";

export interface RegisteredFeature {
  featureId: string;
  admissionStatus: FeatureAdmissionStatus;
  forecastWeight: number;
}

export const forecastWeight = (feature: Pick<RegisteredFeature, "admissionStatus" | "forecastWeight">) =>
  feature.admissionStatus === "ACTIVE" ? feature.forecastWeight : 0;

export const FEATURE_REGISTRY: RegisteredFeature[] = [
  { featureId: "momentum_20d", admissionStatus: "ACTIVE", forecastWeight: 0.55 },
  { featureId: "relative_momentum_60d", admissionStatus: "ACTIVE", forecastWeight: 0.35 },
  { featureId: "analyst_revision", admissionStatus: "SHADOW", forecastWeight: 0 },
  { featureId: "verified_reaction_history", admissionStatus: "SHADOW", forecastWeight: 0 },
  { featureId: "options_event_risk", admissionStatus: "SHADOW", forecastWeight: 0 },
  { featureId: "insider_open_market_activity", admissionStatus: "SHADOW", forecastWeight: 0 },
  { featureId: "narrative_change", admissionStatus: "SHADOW", forecastWeight: 0 },
  { featureId: "social_attention", admissionStatus: "SHADOW", forecastWeight: 0 },
];
```

- [ ] **Step 3: Route existing coefficients through the guard**

Replace literal forecast weights in `generator.ts` with registry lookups. Preserve current numerical behavior for active momentum features and keep every new feature at zero.

- [ ] **Step 4: Document the promotion standard**

Add to `/model`:

- Minimum 300 legitimate events across at least 50 stocks before feature promotion.
- Chronological folds only.
- Newest four quarters untouched during development.
- A feature starts in `SHADOW` and cannot affect forecasts.
- Promotion requires consistent Brier-score improvement in most walk-forward folds, no degradation in log loss or calibration, adequate provider coverage, and a final untouched-period review.
- Failed features remain visible as research context or are removed; they do not receive smaller arbitrary weights.

- [ ] **Step 5: Run forecast tests**

Run: `npm test -- src/lib/forecast/feature-registry.test.ts src/lib/forecast/forecast.test.ts`

Expected: PASS with unchanged baseline probabilities.

- [ ] **Step 6: Commit**

```bash
git add src/lib/forecast/feature-registry.ts src/lib/forecast/feature-registry.test.ts src/lib/forecast/generator.ts src/app/model/page.tsx
git commit -m "feat: gate forecast features by admission status"
```

### Task 7: Update source status, documentation, and verification

**Files:**
- Modify: `src/app/sources/page.tsx`
- Modify: `.env.example`
- Modify: `README.md`

- [ ] **Step 1: Document SEC identification requirements**

Update `.env.example` so `SEC_USER_AGENT` clearly requires a real application name and contact email. If it retains `contact@example.com`, the collector must refuse to run and explain how to configure it.

- [ ] **Step 2: Update source status copy**

Display SEC EDGAR as:

- `LIVE` after a successful retrieval.
- `MISSING` when the user agent is absent or still a placeholder.
- Never `DEMO` after real SEC observations exist.

- [ ] **Step 3: Update README**

Document:

- `npm run refresh:earnings`.
- SEC events are item 2.02 filing observations and remain labelled as filing-time proxies, not guaranteed press-release timestamps. 10-Q and 10-K timestamps are never used as reaction anchors.
- Daily reactions cannot provide after-hours or next-open paths.
- Historical reaction summaries carry zero forecast weight.
- Options and estimates remain missing until licensed point-in-time providers are configured.

- [ ] **Step 4: Run complete verification**

Run:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Expected:

- All tests pass.
- TypeScript exits 0.
- ESLint exits 0.
- Next.js production build exits 0.

- [ ] **Step 5: Start the application and inspect the main flow**

Run: `npm run dev`

Verify:

- `/earnings` separates verified filings from demonstrations.
- `/stocks/MU` shows readiness and reaction evidence without changing its forecast.
- `/model` shows the feature-admission standard.
- `/sources` reports SEC configuration and retrieval honestly.
- Locking a forecast still rejects post-cutoff inputs and remains immutable.

- [ ] **Step 6: Commit**

```bash
git add .env.example README.md src/app/sources/page.tsx
git commit -m "docs: explain verified event collection and feature gates"
```

## Phase-two admission order

After this plan is complete, create separate implementation plans in this order:

1. **Insider activity:** ingest immutable SEC Forms 3, 4, and 5; distinguish open-market purchase/sale codes from grants, exercises, gifts, tax withholding, and other non-discretionary transactions; preserve 10b5-1 disclosures; summarize net open-market value, cluster buying, insider role, and change relative to reported holdings. Keep the feature `SHADOW`.
2. **Options snapshot history:** implied move, ATM IV, front/back term structure, and skew at daily observation time. Keep all values `SHADOW`.
3. **Analyst expectation history:** EPS/revenue consensus, dispersion, analyst count, and revision breadth. A current estimate without historical observation timestamps is not sufficient.
4. **Broader universe ingestion:** 50–100 liquid names using the same provider and event schemas.
5. **Walk-forward evaluator:** compare unconditional, momentum-only, options-only, revisions-only, insider-only, and combined baselines.
6. **Feature promotion review:** activate only features that pass the documented gate.

This order deliberately favors evidence quality and testability over the number of dashboard fields.
