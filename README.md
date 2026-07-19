# Earnings Lab

A private, local-first pre-earnings research dashboard built with Next.js, TypeScript, Tailwind CSS, React, and SQLite.

The MVP is deliberately skeptical: market observations carry timestamps and provider labels, non-market research features are labeled `DEMO`, the forecast is an untrained transparent baseline, and the application makes no claim of predictive power. It is a research tool, not financial advice.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
cp .env.example .env.local
npm run seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The database defaults to `data/earnings-lab.db` and is ignored by Git.

Useful commands:

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run refresh:market
npm run refresh:earnings
npm run refresh:reactions
npm start
```

## What the MVP includes

- Ten-stock watchlist: NFLX, NVDA, AMD, MU, TSLA, META, AMZN, GOOGL, MSFT, and AAPL.
- Sortable and filterable overview with provider-derived 5/20/60/252-day momentum and moving-average distance when refresh succeeds, plus demo implied move, baseline direction, narrative/social attention, and quality labels.
- Stock research pages with TradingView-style 1D, 5D, 1M, 3M, YTD, 6M, 1Y, 3Y and 5Y views. Short windows request 5-minute, 15-minute and hourly Yahoo bars; medium windows use daily bars; multi-year windows use weekly samples. Volume, MA50 and MA200 context, six momentum windows, forecasts and provenance remain available.
- Evidence-linked management progression on stock pages: recurring themes, stated goals, risks, and provider-derived next-close/five-session reactions for the latest four available statements.
- Earnings calendar with immutable SEC item 2.02 filing observations kept separate from illustrative event rows.
- Verified earnings-setup readiness panel with legitimate reaction statistics only when announcement timing is independently verified.
- Immutable five-minute earnings-reaction observations with the first 5-minute return, first 30-minute volume-weighted return, extended-session close/high/low, next open/close, and next-session high/low.
- Feature admission registry that keeps estimates, options, insider activity, reactions, narratives, and social attention at zero forecast weight until chronological testing supports promotion.
- Immutable forecast ledger with deterministic SHA-256 hashes and audit detail pages.
- Actionable confidence diagnostics separating evidence coverage, source integrity, missing/shadow inputs, and the untrained model ceiling.
- Methodology, data-source status, and local provider-configuration pages.
- Replaceable interfaces for price, SEC/filing, estimate, options, prediction-market, news, and social providers.
- Automated point-in-time and calculation tests.

## Demonstration data

The local database contains deterministic synthetic records solely to make the application and calculations usable without paid credentials:

- 13,050 deterministic five-year demo price observations across the ten stocks.
- Upcoming earnings dates, estimates, implied moves, analyst revisions, narrative topics, social aggregates, and a small number of prediction-market examples.
- 80 illustrative earnings-event rows with synthetic price-reaction paths.

Market data now has two dynamic paths:

- `MASSIVE_API_KEY`: preferred supported provider. Five years of split-adjusted daily aggregates drive momentum, moving averages, and charts; the latest trade drives the Price column. The dashboard labels this `LIVE` only when `MASSIVE_REALTIME_ENTITLED=true` is explicitly configured for a plan with the required exchange entitlement.
- Yahoo Finance Chart: credential-free local fallback, enabled unless `YAHOO_FINANCE_ENABLED=false`. It refreshes the same adjusted history and quote metadata but is unofficial and is always labelled `DELAYED`, never guaranteed real-time.

The app refreshes stale market data at most every 15 minutes on page load and provides a manual refresh button. Provider failures are isolated by ticker and preserve the last successful cache. If no dynamic refresh has ever succeeded, the bundled historical curves stay visibly `DEMO`; they are not presented as market facts. The bundled Price column also retains manually sourced July 17, 2026 delayed snapshots as an offline fallback.

The demo feature records are not live feeds, historical truth, or a valid backtest. Historical analyst estimates, reported fundamentals, earnings surprises, options observations, and prediction contracts remain `null`/`MISSING` in the event archive because no legitimate historical provider is configured. No social posts are fabricated or scraped; the social panel uses explicitly labeled aggregate demonstrations.

### SEC filing evidence

Set `SEC_USER_AGENT` to an application name and real contact email, then run `npm run refresh:earnings`. The collector retrieves SEC Submissions data sequentially for the ten-stock watchlist, preserves first-observed provenance, stores raw and normalized values, rejects post-cutoff observations, and never updates or deletes an existing accession.

Only 8-K item 2.02 filings are retained. SEC acceptance time is stored as `filingAcceptedAt`; it is not treated as the earnings announcement time. A filing can be submitted after the press release, so `announcementAt`, release timing, and reaction statistics remain `MISSING` until company investor relations or a licensed provider independently verifies the actual event timing. SEC-only observations are therefore always reaction-ineligible.

### Management progression sources

The management-progression schema is available for every watchlist company, but the bundled source-reviewed set currently covers Netflix only: Q3 2025 through Q2 2026 shareholder letters from Netflix Investor Relations. Each record stores its official source URL, publication and retrieval timestamps, a content hash, evidence-based themes, management goals, risks, and an immutable analysis method label. Unsupported companies display `MISSING`; the application does not generate generic management commentary for them.

Statement analysis is descriptive and has zero forecast weight. Next-close and five-session reactions are calculated from available split-adjusted provider history. After-hours and next-opening reactions remain `MISSING` until the separate five-minute reaction collector has both independently verified announcement timing and provider coverage for that event. Price reactions show temporal association, not proof that a particular management statement caused the move.

### Intraday earnings reactions

Run `npm run refresh:reactions` to collect five-minute bars around independently verified earnings announcements. The collector includes extended-hours bars, calculates every reaction against the previous regular-session close, and stores append-only observations with their raw bars, provider, retrieval time, source identifier, and content hash.

- After-market releases: first 5 minutes, first 30 minutes, after-hours close/high/low, then next-session open/close/high/low.
- Before-market releases: first 5 minutes, first 30 minutes, premarket close/high/low, then the same day's regular-session open/close/high/low.
- Yahoo is the credential-free recent-data fallback and is always marked `DELAYED` and unofficial. Its intraday retention is limited, so it is not a dependable five-year archive.
- Massive is used when `MASSIVE_API_KEY` is configured and is the intended historical backfill path. Availability and recency still depend on the account's market-data entitlement.

These observations are actual post-event outcomes. They are stored separately and cannot be read by the forecast generator. They may later be used only by a chronological scoring/training process whose cutoff precedes each evaluated event.

Re-running `npm run seed` replaces the local database with the same deterministic demonstration dataset plus the July 17 delayed-close snapshot and deletes locally locked forecasts. Do not reseed if you want to preserve a research ledger. `npm run update:prices` applies the bundled snapshot without deleting locked forecasts.

## Architecture

```text
Provider contracts
       ↓
ResearchRepository ──→ forecast input snapshot ──→ transparent baseline
       │                         │                         │
       │                         └── immutable input      └── immutable forecast
       │                                  tables + SHA-256 hash
       │
       └── watchlist, charts, events, source provenance

OutcomeRepository ──→ actual_outcomes ──────────────┐
Earnings reactions ─→ immutable 5-minute outcomes ─┴→ later scoring only
```

`src/lib/forecast/generator.ts` depends only on the `ForecastInputRepository` interface. It does not import the outcome repository, query `actual_outcomes`, or access the earnings-reaction tables. SQLite stores forecast inputs, forecasts, actual outcomes, earnings reactions, and verified filing observations behind distinct boundaries. Triggers reject updates or deletion of locked forecasts, their inputs, SEC observations, and earnings-reaction observations.

Every provider observation supports:

- provider and source identifier or URL
- published timestamp
- first-observed timestamp
- retrieved timestamp
- data cutoff
- raw and normalized values
- confidence
- optional content hash
- LIVE, DELAYED, DEMO, or MISSING status

## Baseline model

The deterministic baseline uses modest, manually declared contributions from provider-derived 20-day momentum, 60-day momentum, and 60-day relative momentum. It caps directional probabilities at 35–65%. Analyst revisions, options event risk, verified reactions, insider open-market activity, narrative changes, and social attention are registered as `SHADOW` with exactly zero forecast weight. Magnitude uses the options-implied move only when a legitimate non-demo value is present and emits ordered Q10/Q25/Q50/Q75/Q90 estimates plus six normalized scenarios.

Forecast confidence is calculated separately from the directional score. The stored breakdown reports active evidence coverage, provider/source integrity, and an explicit model-maturity ceiling. Missing or demonstration inputs cannot improve active coverage, and shadow features cannot raise confidence. The current untrained baseline is capped at 55%; adding more fields alone cannot remove that ceiling. Removal requires a held-out chronological evaluation with acceptable calibration, Brier score, and log loss.

EPS-beat and revenue-beat probabilities are separate from direction. Reaction-path probabilities show `NOT AVAILABLE` until legitimate historical point-in-time path data exists.

## Point-in-time rules

- An input observation is rejected if its published, first-observed, retrieved, or cutoff timestamp is after the forecast cutoff.
- Forecast input creation has no access to actual outcomes.
- The model version, full input snapshot, features, probabilities, data quality, creation time, and hash are saved at lock time.
- Locked inputs and forecasts are immutable.
- Actuals are attached later through `OutcomeRepository` and displayed separately.

## Optional environment variables

Copy `.env.example` to `.env.local`. No keys are required for demo mode.

| Variable | Planned use |
|---|---|
| `DATABASE_PATH` | Override the local SQLite file |
| `SEC_USER_AGENT` | Application name plus real contact email for SEC EDGAR collection |
| `YAHOO_FINANCE_ENABLED` | Enable the unofficial credential-free delayed fallback (default `true`) |
| `MASSIVE_API_KEY` | Massive REST key for supported split-adjusted history, latest trades, and historical five-minute earnings-reaction bars |
| `MASSIVE_REALTIME_ENTITLED` | Set `true` only when the Massive account is entitled to real-time U.S. stock data |
| `NEWS_API_KEY` | Licensed news provider |
| `ANALYST_ESTIMATES_API_KEY` | Licensed point-in-time estimate provider |
| `OPTIONS_DATA_API_KEY` | Licensed historical and current options provider |
| `PREDICTION_MARKET_API_KEY` | Prediction-market contracts and resolution rules |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Reddit API aggregate collection |
| `BLUESKY_APP_PASSWORD` | Bluesky API collection |
| `X_BEARER_TOKEN` | X API collection |

Market-price and SEC filing-evidence ingestion are implemented. Other integrations currently provide interfaces and status/configuration surfaces, not production ingestion. Adding a credential alone does not turn a source LIVE.

## Feature admission

New features begin in `SHADOW` and cannot affect forecast probabilities. Promotion requires at least 300 legitimate events across 50 or more stocks, chronological validation, the newest four quarters untouched during development, consistent Brier-score improvement across most folds, and no degradation in log loss or calibration. Failed features remain descriptive or are removed rather than receiving an arbitrary small weight.

## Training and evaluation limitations

Do not train a complex model on this ten-stock demonstration dataset. A real research iteration should ingest legitimate, revision-aware point-in-time data across 50–100 liquid stocks, then run chronological walk-forward evaluation with the newest period untouched. Compare against unconditional, momentum, analyst-revision, and options baselines. Track calibration, Brier score, log loss, directional accuracy, return error, quantile coverage, implied-band exceedance, and performance by sector, volatility regime, and confidence.

## Best next step

Begin append-only daily options snapshots for implied move, at-the-money IV, term structure, skew, volume, and open interest at 7D/5D/3D/1D before earnings. In parallel, add independently verified announcement timing from company investor relations or a licensed calendar provider. SEC filing acceptance alone is intentionally insufficient for price-reaction alignment.
