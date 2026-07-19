# Extended-Hours Earnings Reactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collect legitimate event-window intraday bars and display five-minute, 30-minute, extended-session, next-open, and next-close earnings reactions without allowing outcomes into forecast inputs.

**Architecture:** Add an immutable outcome-only reaction observation table containing raw event-window bars, derived metrics, provenance, and a content hash. Implement a provider-neutral event-window contract with Massive as the historical provider and Yahoo as a recent unofficial delayed fallback. Derive AMC after-hours and BMO pre-market paths with different session rules, then expose the stored observations through the research repository and a dedicated stock-page panel.

**Tech Stack:** Next.js App Router, TypeScript, React, SQLite, Massive Stocks REST, Yahoo Finance Chart fallback, Vitest.

---

### Task 1: Outcome-only domain and database schema

**Files:**
- Modify: `src/lib/domain/types.ts`
- Modify: `src/lib/providers/types.ts`
- Modify: `src/lib/db/schema.sql`
- Modify: `src/lib/db/migrations.ts`
- Test: `src/lib/db/earnings-reaction-schema.test.ts`

- [ ] Write a failing schema test proving reaction observations are immutable and support raw bars plus derived metrics.
- [ ] Run `npm test -- --run src/lib/db/earnings-reaction-schema.test.ts` and confirm failure.
- [ ] Add `ExtendedHoursBar`, `EventWindowSeries`, `EarningsReactionMetrics`, and `EarningsReactionObservation` types.
- [ ] Add `earnings_reaction_observations` with event identity, announcement time, release timing, provider provenance, raw bars JSON, metrics JSON, content hash, and LIVE/DELAYED status.
- [ ] Add update/delete rejection triggers and a ticker/announcement index.
- [ ] Run the focused schema test and confirm it passes.

### Task 2: Session-aware reaction calculations

**Files:**
- Create: `src/lib/earnings/intraday-reactions.ts`
- Create: `src/lib/earnings/intraday-reactions.test.ts`

- [ ] Write failing AMC tests for previous close, first five-minute close, first-30-minute volume-weighted price, after-hours close/high/low, next open, next close, and next-session high/low.
- [ ] Write a failing BMO test proving the extended session is labelled `PREMARKET` and only bars after the announcement are used.
- [ ] Run `npm test -- --run src/lib/earnings/intraday-reactions.test.ts` and confirm failure.
- [ ] Implement New York session classification without using the host timezone.
- [ ] Calculate every return from the previous regular-session close and preserve `null` when a required bar is absent.
- [ ] Run the focused calculation test and confirm it passes.

### Task 3: Recent and historical providers

**Files:**
- Modify: `src/lib/providers/yahoo-chart-provider.ts`
- Modify: `src/lib/providers/yahoo-chart-provider.test.ts`
- Modify: `src/lib/providers/massive-market-provider.ts`
- Modify: `src/lib/providers/massive-market-provider.test.ts`

- [ ] Add parser tests covering OHLCV extended-hours bars from both providers.
- [ ] Add Yahoo `period1`/`period2`, five-minute, `includePrePost=true` event-window requests and label results DELAYED/unofficial.
- [ ] Add Massive five-minute custom aggregate requests with OHLC, VWAP, transaction count, split adjustment, pagination limits, and entitlement-based status.
- [ ] Keep the existing regular-session chart behavior unchanged.
- [ ] Run both provider test files and confirm they pass.

### Task 4: Refresh pipeline and repository

**Files:**
- Create: `src/lib/earnings/reaction-refresh.ts`
- Create: `src/lib/earnings/reaction-refresh.test.ts`
- Create: `scripts/refresh-earnings-reactions.ts`
- Modify: `src/lib/repositories/research-repository.ts`
- Modify: `package.json`
- Modify: `.env.example`

- [ ] Write failing tests for deterministic hashes, duplicate idempotence, raw-bar persistence, and provider failure isolation.
- [ ] Implement provider selection: Massive when configured, Yahoo delayed fallback otherwise.
- [ ] Refresh only source-reviewed management-statement events or independently verified event observations, never demonstration event rows.
- [ ] Store a new immutable observation when the content hash differs and retain previous versions.
- [ ] Add `npm run refresh:reactions` and document provider requirements.
- [ ] Run the refresh tests and confirm they pass.

### Task 5: Reaction-path interface

**Files:**
- Create: `src/components/earnings-reaction-panel.tsx`
- Modify: `src/app/stocks/[ticker]/page.tsx`
- Modify: `src/app/globals.css`

- [ ] Render the latest legitimate event with event type, announcement timestamp, source, provider, retrieval time, and data status.
- [ ] Show first five-minute, 30-minute VWAP, extended-session close, high/low, next open, next close, and next-day high/low.
- [ ] Label AMC as After hours and BMO as Pre-market.
- [ ] Explain that the 30-minute value is a bar-volume-weighted price when trade-level VWAP is unavailable.
- [ ] Render a useful MISSING state with the exact refresh command and required provider variable.
- [ ] Preserve mobile readability without hiding provenance.

### Task 6: Documentation and verification

**Files:**
- Modify: `README.md`
- Modify: `src/app/model/page.tsx`

- [ ] Document outcome-only separation and metric definitions.
- [ ] Run `npm test -- --run` and require zero failures.
- [ ] Run `npm run typecheck && npm run lint` and require zero errors.
- [ ] Run `npm run build` and require a successful Next.js production build.
- [ ] Run `npm run refresh:reactions`; preserve MISSING when provider access is unavailable and report the exact provider result.

## Integrity rules

- Intraday reaction bars and metrics are outcomes. The forecast generator must not import their repository or table.
- Demonstration earnings timestamps are ineligible for reaction collection.
- SEC filing acceptance alone is not an earnings announcement timestamp.
- Missing session bars stay `null`; no interpolation or synthetic prices.
- Previously stored provider observations are immutable.
- A provider correction creates a new content-hash version rather than rewriting history.

## Self-review

- AMC and BMO paths use different extended sessions.
- The first five-minute reaction is the first complete provider bar after the announcement.
- Thirty-minute price uses volume weighting across the first six five-minute bars.
- Next open uses the first regular-session bar open; next close uses the final regular-session bar close.
- Provider status and retrieval time remain visible.
- The current workspace has no Git metadata, so commit steps are omitted.
