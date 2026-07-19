import type { ConfidenceEvidenceItem, ForecastConfidenceBreakdown, ForecastInputSnapshot, MomentumFeatures, PricePoint } from "@/lib/domain/types";

const round = (value: number, digits = 4) => Number(value.toFixed(digits));

function change(points: PricePoint[], days: number): number | null {
  if (points.length <= days) return null;
  const latest = points.at(-1)?.close;
  const prior = points.at(-(days + 1))?.close;
  return latest && prior ? round(latest / prior - 1) : null;
}

function average(points: PricePoint[], days: number): number | null {
  if (points.length < days) return null;
  return points.slice(-days).reduce((sum, point) => sum + point.close, 0) / days;
}

export function calculateMomentum(points: PricePoint[]): MomentumFeatures {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const current = sorted.at(-1)?.close ?? null;
  const latestBenchmark = sorted.at(-1)?.benchmarkClose;
  const priorBenchmark = sorted.at(-61)?.benchmarkClose;
  const benchmarkReturn = sorted.length > 60 && latestBenchmark && priorBenchmark
    ? (latestBenchmark / priorBenchmark) - 1
    : null;
  const return60d = change(sorted, 60);
  const distance = (days: number) => {
    const ma = average(sorted, days);
    return current && ma ? round(current / ma - 1) : null;
  };
  const return252d = change(sorted, 252);
  const return5y = sorted.length > 1000 && current ? current / sorted[0].close - 1 : null;
  return {
    return5d: change(sorted, 5),
    return20d: change(sorted, 20),
    return60d,
    return120d: change(sorted, 120),
    return200d: change(sorted, 200),
    return252d,
    relative60d: return60d !== null && benchmarkReturn !== null ? round(return60d - benchmarkReturn) : null,
    distanceMa20: distance(20),
    distanceMa50: distance(50),
    distanceMa200: distance(200),
    regime5y: return5y === null ? "MISSING" : return5y > 0.4 ? "EXPANSION" : return5y < -0.2 ? "CONTRACTION" : "MIXED",
  };
}

export function calculateDataConfidence(values: Array<number | null>, sourceQuality: number): number {
  const present = values.filter((value) => value !== null).length;
  const completeness = values.length === 0 ? 0 : present / values.length;
  return round(Math.max(0.15, Math.min(0.9, completeness * 0.72 + sourceQuality * 0.28)), 2);
}

function evidenceItem(item: ConfidenceEvidenceItem): ConfidenceEvidenceItem {
  return { ...item, score: round(Math.max(0, Math.min(1, item.score)), 2) };
}

export function assessForecastConfidence(snapshot: ForecastInputSnapshot): ForecastConfidenceBreakdown {
  const historyStatus = snapshot.observations[1]?.status ?? "MISSING";
  const marketUsable = historyStatus === "LIVE" || historyStatus === "DELAYED";
  const activeMarketValues = marketUsable
    ? [snapshot.momentum.return5d, snapshot.momentum.return20d, snapshot.momentum.return60d, snapshot.momentum.relative60d, snapshot.momentum.distanceMa50]
    : [null, null, null, null, null];
  const presentMarketValues = activeMarketValues.filter((value) => value !== null).length;
  const marketCompleteness = presentMarketValues / activeMarketValues.length;
  const sourceIntegrity = historyStatus === "LIVE" ? 0.75 : historyStatus === "DELAYED" ? 0.65 : 0.2;
  const evidenceCoverage = calculateDataConfidence(activeMarketValues, snapshot.stock.dataQuality * 0.7);
  const analystAvailable = snapshot.stock.status !== "DEMO" && snapshot.stock.analystRevision !== null;
  const optionsAvailable = snapshot.stock.status !== "DEMO" && snapshot.stock.impliedMove !== null;

  const items: ConfidenceEvidenceItem[] = [
    evidenceItem({
      id: "market_history",
      label: "Price history and momentum",
      status: !marketUsable ? "MISSING" : historyStatus === "LIVE" && marketCompleteness === 1 ? "READY" : "PARTIAL",
      score: marketUsable ? marketCompleteness : 0,
      weight: 0.7,
      reason: !marketUsable ? "No provider-backed pre-cutoff history is available." : `${presentMarketValues} of ${activeMarketValues.length} active market features are present; source is ${historyStatus.toLowerCase()}.`,
      nextStep: marketUsable ? "Maintain daily refreshes and eliminate missing trading-day windows." : "Refresh provider-backed split-adjusted price history before the cutoff.",
    }),
    evidenceItem({
      id: "benchmark_alignment",
      label: "Relative performance",
      status: !marketUsable || snapshot.momentum.relative60d === null ? "MISSING" : historyStatus === "LIVE" ? "READY" : "PARTIAL",
      score: marketUsable && snapshot.momentum.relative60d !== null ? 1 : 0,
      weight: 0.3,
      reason: snapshot.momentum.relative60d === null ? "A cutoff-aligned benchmark return is unavailable." : `The 60-day stock return is aligned with provider SPY history; source is ${historyStatus.toLowerCase()}.`,
      nextStep: "Keep stock and SPY observations on the same cutoff and adjustment basis.",
    }),
    evidenceItem({
      id: "analyst_expectations",
      label: "Analyst expectations",
      status: analystAvailable ? "SHADOW" : "MISSING",
      score: analystAvailable ? 1 : 0,
      weight: 0,
      reason: analystAvailable ? "Point-in-time revisions are available but have zero baseline weight." : "Licensed point-in-time EPS, revenue, and revision snapshots are unavailable.",
      nextStep: "Add append-only consensus and revision snapshots from a legitimate provider.",
    }),
    evidenceItem({
      id: "options_event_risk",
      label: "Options event risk",
      status: optionsAvailable ? "SHADOW" : "MISSING",
      score: optionsAvailable ? 1 : 0,
      weight: 0,
      reason: optionsAvailable ? "An implied move is available but options features remain zero-weight." : "No legitimate point-in-time implied move or volatility surface is available.",
      nextStep: "Collect daily implied move, IV term structure, skew, volume, and open interest snapshots.",
    }),
    evidenceItem({
      id: "verified_reactions",
      label: "Verified earnings reactions",
      status: "SHADOW",
      score: 0,
      weight: 0,
      reason: "Reaction history is not yet admitted to this baseline snapshot.",
      nextStep: "Build a cutoff-safe sample across 50 to 100 liquid stocks and verify event timing.",
    }),
    evidenceItem({
      id: "narrative_social",
      label: "Narrative and social attention",
      status: "SHADOW",
      score: 0,
      weight: 0,
      reason: "These experimental features are visible but fixed at zero trading weight.",
      nextStep: "Preserve observation-time records and test incremental value out of sample.",
    }),
    evidenceItem({
      id: "walk_forward_validation",
      label: "Walk-forward validation",
      status: "MISSING",
      score: 0,
      weight: 0,
      reason: "The transparent baseline is untrained and has no held-out calibration evidence.",
      nextStep: "Run chronological walk-forward evaluation after the event sample is broad enough.",
    }),
  ];

  return {
    evidenceCoverage,
    sourceIntegrity,
    modelMaturity: {
      status: "UNTRAINED",
      ceiling: 0.55,
      reason: "Only a properly held-out chronological test can remove the untrained confidence ceiling.",
    },
    items,
  };
}
