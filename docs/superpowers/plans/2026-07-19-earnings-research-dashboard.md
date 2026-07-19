# Earnings Research Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a tested local-first Next.js research dashboard whose baseline forecasts use immutable, cutoff-safe snapshots and clearly labeled demonstration data.

**Architecture:** Use App Router server components over a repository layer backed by SQLite. Keep forecast inputs, generated forecasts, and outcomes in separate modules and tables; the forecast generator receives only an input repository interface. Use deterministic seed generation for five-year price context and legitimate missing states for unavailable integrations.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, better-sqlite3, Recharts, Vitest, Testing Library.

---

### Task 1: Application foundation and domain schema

**Files:** `package.json`, `tsconfig.json`, `next.config.ts`, `src/lib/domain/types.ts`, `src/lib/db/schema.sql`, `.env.example`

- [ ] Initialize the App Router package and scripts.
- [ ] Define source metadata, stocks, observations, earnings events, snapshots, forecasts, and outcome types with nullable unavailable fields.
- [ ] Define SQLite tables with separate forecast input, locked forecast, and actual outcome storage plus immutability triggers.
- [ ] Install dependencies and run TypeScript validation.

### Task 2: Repository, providers, and deterministic seed data

**Files:** `src/lib/db/database.ts`, `src/lib/repositories/research-repository.ts`, `src/lib/repositories/outcome-repository.ts`, `src/lib/providers/types.ts`, `src/lib/seed.ts`

- [ ] Implement SQLite initialization and a research repository that cannot query outcome tables.
- [ ] Implement a separate outcome repository for later scoring.
- [ ] Define replaceable provider contracts for prices, filings, estimates, options, prediction markets, news, and social APIs.
- [ ] Seed ten stocks, five-year demo price series, upcoming earnings, selected historical events, narratives, social observations, and source status rows.
- [ ] Run the seed command and inspect counts.

### Task 3: Point-in-time baseline forecast pipeline

**Files:** `src/lib/forecast/calculations.ts`, `src/lib/forecast/generator.ts`, `src/lib/forecast/lock.ts`, `src/lib/forecast/prediction-market.ts`

- [ ] Write tests covering cutoff rejection, probability sums, ordered quantiles, missing-data confidence, resolution-question matching, and locked immutability.
- [ ] Implement momentum, moving-average distance, quality scoring, transparent baseline probabilities, scenarios, quantiles, and deterministic hashing.
- [ ] Lock generated forecast snapshots in a transaction without importing the outcome repository.
- [ ] Run the focused forecast tests.

### Task 4: Application shell and watchlist

**Files:** `src/app/layout.tsx`, `src/app/globals.css`, `src/components/app-shell.tsx`, `src/components/status-badge.tsx`, `src/components/watchlist-table.tsx`, `src/app/page.tsx`

- [ ] Build the responsive navigation shell and research disclaimer.
- [ ] Build first-viewport upcoming-event and highest-conviction summaries.
- [ ] Add a sortable, filterable watchlist with momentum, moving-average distance, implied move, narrative/social signals, and visible quality labels.
- [ ] Verify keyboard focus, table labeling, and mobile overflow.

### Task 5: Stock research detail

**Files:** `src/app/stocks/[ticker]/page.tsx`, `src/components/price-chart.tsx`, `src/components/forecast-panel.tsx`, `src/components/narrative-panel.tsx`, `src/components/data-table.tsx`

- [ ] Render a responsive five-year price, volume, and moving-average chart.
- [ ] Render forecast, options, analyst, prediction-market, narrative, social, and upcoming earnings sections with missing states.
- [ ] Render historical events and provenance timestamps.
- [ ] Add static params and not-found handling.

### Task 6: Research routes and interactions

**Files:** `src/app/earnings/page.tsx`, `src/app/forecasts/page.tsx`, `src/app/forecasts/[id]/page.tsx`, `src/app/model/page.tsx`, `src/app/sources/page.tsx`, `src/app/settings/page.tsx`, `src/app/api/forecasts/route.ts`, `src/components/lock-forecast-button.tsx`

- [ ] Build earnings calendar and historical event views.
- [ ] Build locked forecast list and detailed audit record.
- [ ] Add a local route to generate and lock a cutoff-safe baseline forecast.
- [ ] Document methodology, walk-forward evaluation design, baselines, limitations, and integration readiness.
- [ ] Build source-status and provider-settings views with environment-variable names only.

### Task 7: Verification and documentation

**Files:** `src/**/*.test.ts`, `README.md`

- [ ] Run unit tests and resolve every failure.
- [ ] Run lint and TypeScript checks.
- [ ] Run the production build and resolve every error.
- [ ] Start the local server and smoke-test core routes.
- [ ] Document setup, environment variables, architecture, demo limitations, and next development step.

## Self-review

The plan covers each required route, the ten-name watchlist, five-year context, separate forecast questions, provider abstraction, source metadata, immutable cutoff-safe forecasts, zero-weight narrative/social research, tests, build, local run, and documentation. Real provider ingestion, trained coefficients, and legitimate reaction-path estimates remain explicitly unavailable in this MVP rather than fabricated.
