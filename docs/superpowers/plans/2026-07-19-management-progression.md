# Management Progression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an evidence-linked four-quarter management commentary timeline with goals, recurring themes, quarter-to-quarter progression, and provider-derived post-publication returns.

**Architecture:** Store statement analyses separately from forecasts and outcomes, including source URL, publication/retrieval timestamps, evidence excerpts, and status. The repository calculates market reactions at read time from split-adjusted price bars, while statement themes remain descriptive and carry zero forecast weight. Seed four verified Netflix shareholder-letter analyses; all unsupported companies render an honest MISSING state.

**Tech Stack:** Next.js App Router, TypeScript, React Server Components, SQLite, Vitest.

---

### Task 1: Domain and storage

**Files:**
- Modify: `src/lib/domain/types.ts`
- Modify: `src/lib/db/schema.sql`

- [ ] Add `ManagementStatement`, `ManagementTheme`, `ManagementGoal`, and `StatementReaction` types.
- [ ] Add an append-only `management_statements` table storing analysis JSON and provenance.
- [ ] Keep statement analysis outside forecast input tables.

### Task 2: Verified Netflix source records

**Files:**
- Create: `src/lib/management/netflix-statements.ts`
- Modify: `src/lib/seed.ts`

- [ ] Encode Q3 2025 through Q2 2026 publication timestamps and official Netflix shareholder-letter URLs.
- [ ] Store concise themes and goals supported by evidence excerpts from each letter.
- [ ] Label the records `DELAYED` and `HUMAN-VERIFIED`; do not describe them as live or model-generated.

### Task 3: Reaction calculations and repository

**Files:**
- Create: `src/lib/management/reactions.ts`
- Create: `src/lib/management/reactions.test.ts`
- Modify: `src/lib/repositories/research-repository.ts`

- [ ] Write tests for AMC previous-close, next-close, and five-session calculations.
- [ ] Return null when provider price history is unavailable or the event is outside the series.
- [ ] Join reactions to the last four statements without mutating the source records.

### Task 4: Management progression UI

**Files:**
- Create: `src/components/management-progression-panel.tsx`
- Modify: `src/app/stocks/[ticker]/page.tsx`
- Modify: `src/app/globals.css`

- [ ] Render a recurring-theme summary and four-quarter chronological timeline.
- [ ] Show goals, evidence excerpts, official source links, timestamps, and market reactions.
- [ ] Show after-hours/open as MISSING until legitimate intraday history exists.
- [ ] Render a clear empty state for tickers without verified statements.

### Task 5: Documentation and verification

**Files:**
- Modify: `README.md`

- [ ] Document source scope, descriptive-only status, and reaction limitations.
- [ ] Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.
