# Confidence Evidence Roadmap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every forecast-confidence value explainable, then increase legitimate confidence by adding cutoff-safe options, analyst, and historical-event evidence followed by chronological validation.

**Architecture:** Keep `ForecastInputSnapshot` as the only input to the forecast generator and derive an immutable confidence assessment from it. Separate evidence coverage, source integrity, and model maturity so missing data can be fixed without implying that an untrained model is validated. Add new provider-backed evidence only through timestamped observations, and admit features to trading weight only after walk-forward evaluation.

**Tech Stack:** Next.js App Router, React, TypeScript, SQLite, Vitest, existing repository/provider abstractions.

---

## Delivery phases

1. **Confidence transparency, implement now:** deterministic evidence assessment, UI breakdown, tests, and methodology copy.
2. **Daily options evidence:** append-only implied-volatility snapshots, term structure, skew, expected move, and 7D/5D/3D/1D trends. Requires a legitimate options-data provider.
3. **Point-in-time expectations:** append-only analyst EPS/revenue estimates, revision breadth, dispersion, and company guidance. Requires licensed historical estimate data.
4. **Event sample expansion:** verified announcement timestamps and reaction paths for 50 to 100 liquid stocks.
5. **Validation and calibration:** chronological walk-forward evaluation, untouched final period, baseline comparisons, and calibration-derived model confidence.

The phases are deliberately separate. Data completeness can improve immediately, but the model-maturity ceiling must remain until Phase 5 produces held-out evidence.

### Task 1: Confidence assessment domain model

**Files:**
- Modify: `src/lib/domain/types.ts`
- Modify: `src/lib/forecast/calculations.ts`
- Test: `src/lib/forecast/calculations.test.ts`

- [ ] **Step 1: Write failing tests for evidence status and score limits**

Add tests that assert missing/demo market history produces `MISSING`, delayed history produces `PARTIAL`, shadow inputs cannot increase active evidence coverage, and model maturity remains `UNTRAINED` with a 0.55 ceiling.

```ts
expect(assessment.items.find((item) => item.id === "market_history")?.status).toBe("MISSING");
expect(delayed.items.find((item) => item.id === "market_history")?.status).toBe("PARTIAL");
expect(delayed.modelMaturity.ceiling).toBe(0.55);
```

- [ ] **Step 2: Run the focused test and confirm failure**

Run: `npm test -- --run src/lib/forecast/calculations.test.ts`

Expected: FAIL because `assessForecastConfidence` and the confidence evidence types do not exist.

- [ ] **Step 3: Add explicit confidence evidence types**

Add these contracts to `src/lib/domain/types.ts`:

```ts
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
  modelMaturity: { status: "UNTRAINED" | "VALIDATED"; ceiling: number; reason: string };
  items: ConfidenceEvidenceItem[];
}
```

- [ ] **Step 4: Implement deterministic assessment**

Create `assessForecastConfidence(snapshot)` in `src/lib/forecast/calculations.ts`. It must only inspect the immutable snapshot, classify active market evidence separately from zero-weight shadow evidence, and return reasons plus concrete next steps. Do not query outcomes or external providers.

- [ ] **Step 5: Run the focused test**

Run: `npm test -- --run src/lib/forecast/calculations.test.ts`

Expected: all calculation tests pass.

### Task 2: Connect assessment to generated and locked forecasts

**Files:**
- Modify: `src/lib/domain/types.ts`
- Modify: `src/lib/forecast/generator.ts`
- Test: `src/lib/forecast/forecast.test.ts`

- [ ] **Step 1: Write failing generator assertions**

```ts
const output = generateBaseline(snapshotWithMissing());
expect(output.confidenceBreakdown?.modelMaturity.status).toBe("UNTRAINED");
expect(output.confidence).toBeLessThanOrEqual(0.55);
expect(output.confidenceBreakdown?.items.some((item) => item.nextStep.length > 0)).toBe(true);
```

- [ ] **Step 2: Run the forecast test and confirm failure**

Run: `npm test -- --run src/lib/forecast/forecast.test.ts`

Expected: FAIL because generated forecasts do not include `confidenceBreakdown`.

- [ ] **Step 3: Generate confidence from the assessment**

Replace the inline confidence calculation in `generateBaseline` with `assessForecastConfidence(snapshot)`. Calculate final confidence from evidence coverage and source integrity, then clamp it to the model-maturity ceiling. Include the complete breakdown in the forecast output so locked forecasts preserve the explanation used at generation time.

- [ ] **Step 4: Preserve legacy locked forecast rendering**

Declare `confidenceBreakdown` optional on `ForecastOutput`. Newly generated forecasts always populate it, while older JSON records render an explicit legacy state instead of crashing.

- [ ] **Step 5: Run forecast integrity tests**

Run: `npm test -- --run src/lib/forecast/forecast.test.ts`

Expected: all point-in-time and immutability tests pass.

### Task 3: Actionable confidence panel

**Files:**
- Create: `src/components/confidence-breakdown.tsx`
- Modify: `src/components/forecast-panel.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1: Build the reusable breakdown component**

Render three distinct concepts: final confidence, evidence coverage, and source integrity. Then list each evidence category with its status, reason, and next action. Use semantic progress elements and existing restrained status colors.

```tsx
<ConfidenceBreakdown breakdown={forecast.confidenceBreakdown} confidence={forecast.confidence} />
```

- [ ] **Step 2: Clarify the directional score**

Label UP/DOWN as an uncalibrated baseline directional score and label confidence as evidence/model confidence. Do not describe the 65/35 score as proven odds.

- [ ] **Step 3: Add the legacy state**

If a locked forecast predates the breakdown schema, show: “Confidence breakdown unavailable for this legacy locked record.”

- [ ] **Step 4: Verify responsive and keyboard behavior**

Run: `npm run typecheck && npm run lint`

Expected: zero TypeScript and ESLint errors.

### Task 4: Methodology and acquisition roadmap

**Files:**
- Modify: `src/app/model/page.tsx`
- Modify: `README.md`

- [ ] **Step 1: Document what can raise evidence coverage**

Explain that verified price history, benchmark alignment, options snapshots, analyst revisions, and reaction-history depth improve evidence coverage only when observed before the cutoff.

- [ ] **Step 2: Document what can raise model maturity**

State that only held-out chronological validation can remove the untrained ceiling. Include minimum evaluation outputs: Brier score, log loss, calibration, directional accuracy, quantile coverage, and options-band exceedance.

- [ ] **Step 3: Document provider prerequisites**

List market data as currently delayed/provider-backed and options plus analyst history as requiring legitimate point-in-time integrations. Do not recommend manufacturing or backfilling unavailable snapshots.

### Task 5: Phase-one verification

**Files:**
- Verify only

- [ ] **Step 1: Run all automated tests**

Run: `npm test -- --run`

Expected: all test files pass.

- [ ] **Step 2: Run static checks**

Run: `npm run typecheck && npm run lint`

Expected: both commands exit successfully.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: Next.js production build completes and all existing routes remain available.

- [ ] **Step 4: Review the stock page locally**

Open `/stocks/MU` and verify the confidence breakdown identifies delayed market history, missing/shadow evidence, and the untrained model ceiling without claiming predictive performance.

## Follow-on plans

Phase 2 options storage/provider work, Phase 3 analyst estimates, and Phase 5 walk-forward evaluation are independent subsystems and should each receive a separate implementation plan before mutation. This keeps provider cost, licensing, point-in-time storage, and model admission decisions reviewable.

## Self-review

- Point-in-time isolation remains intact because assessment consumes only `ForecastInputSnapshot`.
- Shadow features remain zero-weight and cannot silently raise directional confidence.
- Existing locked JSON remains renderable because the new breakdown field is optional.
- No result, outcome, or post-cutoff data enters confidence generation.
- No trained-performance claim is introduced.
- Repository commit steps are omitted because the current workspace is not a Git repository.
