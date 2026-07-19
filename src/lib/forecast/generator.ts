import crypto from "node:crypto";
import type { ForecastInputSnapshot, ForecastOutput, ForecastScenario, LockedForecast } from "@/lib/domain/types";
import { assessForecastConfidence } from "@/lib/forecast/calculations";
import type { ForecastInputRepository } from "@/lib/repositories/research-repository";
import { forecastWeight, registeredFeature } from "@/lib/forecast/feature-registry";

export const BASELINE_MODEL_VERSION = "transparent-baseline-v0.1-untrained";
const round = (value: number, digits = 4) => Number(value.toFixed(digits));

export function validateSnapshot(snapshot: ForecastInputSnapshot) {
  const cutoff = Date.parse(snapshot.cutoffAt);
  if (!Number.isFinite(cutoff)) throw new Error("Invalid forecast cutoff");
  snapshot.observations.forEach((observation) => {
    const timestamps = [observation.publishedAt, observation.firstObservedAt, observation.retrievedAt, observation.dataCutoff].filter(Boolean) as string[];
    if (timestamps.some((timestamp) => Date.parse(timestamp) > cutoff)) throw new Error("Post-cutoff observation rejected");
  });
  if (snapshot.narrativeWeight !== 0 || snapshot.socialWeight !== 0) throw new Error("Experimental narrative and social weights must remain zero");
}

function normalizeScenarios(raw: number[]): ForecastScenario[] {
  const labels = [
    "Down beyond implied move",
    "Down 3% to implied move",
    "Down 0% to 3%",
    "Up 0% to 3%",
    "Up 3% to implied move",
    "Up beyond implied move",
  ];
  const total = raw.reduce((sum, value) => sum + value, 0);
  const probabilities = raw.map((value) => value / total);
  const rounded = probabilities.map((value) => round(value));
  rounded[rounded.length - 1] = round(1 - rounded.slice(0, -1).reduce((sum, value) => sum + value, 0));
  return labels.map((label, index) => ({ label, probability: rounded[index] }));
}

export function generateBaseline(snapshot: ForecastInputSnapshot): ForecastOutput {
  validateSnapshot(snapshot);
  const m = snapshot.momentum;
  const historyStatus = snapshot.observations[1]?.status ?? "MISSING";
  const marketUsable = historyStatus === "LIVE" || historyStatus === "DELAYED";
  const analystUsable = snapshot.stock.status !== "DEMO";
  const market20 = marketUsable ? m.return20d : null;
  const market60 = marketUsable ? m.return60d : null;
  const relative60 = marketUsable ? m.relative60d : null;
  const analystRevision = analystUsable ? snapshot.stock.analystRevision : null;
  const momentum20Weight = forecastWeight(registeredFeature("momentum_20d"));
  const momentum60Weight = forecastWeight(registeredFeature("momentum_60d"));
  const relative60Weight = forecastWeight(registeredFeature("relative_momentum_60d"));
  const analystRevisionWeight = forecastWeight(registeredFeature("analyst_revision"));
  const confidenceBreakdown = assessForecastConfidence(snapshot);
  // This is an untrained baseline. Even complete data cannot justify a HIGH model-confidence claim.
  const confidence = round(Math.max(0.15, Math.min(confidenceBreakdown.modelMaturity.ceiling, confidenceBreakdown.evidenceCoverage * confidenceBreakdown.sourceIntegrity)), 2);
  const contribution = (market20 ?? 0) * momentum20Weight + (market60 ?? 0) * momentum60Weight + (relative60 ?? 0) * relative60Weight + (analystRevision ?? 0) * analystRevisionWeight;
  const probabilityUp = round(Math.max(0.35, Math.min(0.65, 0.5 + contribution)));
  const probabilityDown = round(1 - probabilityUp);
  const implied = snapshot.stock.status === "DEMO" ? null : snapshot.stock.impliedMove;
  const scale = implied ?? 0.06;
  const center = (probabilityUp - 0.5) * scale * 0.8;
  const probabilityOutside = implied === null ? null : round(Math.max(0.22, Math.min(0.48, 0.32 + Math.abs(contribution) * 0.5)));
  const output: ForecastOutput = {
    probabilityUp,
    probabilityDown,
    directionalCall: probabilityUp >= 0.5 ? "UP" : "DOWN",
    confidence,
    confidenceLabel: confidence >= 0.72 ? "HIGH" : confidence >= 0.5 ? "MEDIUM" : "LOW",
    confidenceBreakdown,
    featureContributions: [
      { feature: "20-day momentum", contribution: round((market20 ?? 0) * momentum20Weight), note: market20 === null ? "Missing or demo-only; excluded" : "Split-adjusted provider history" },
      { feature: "60-day relative momentum", contribution: round((relative60 ?? 0) * relative60Weight), note: relative60 === null ? "Missing or demo-only; excluded" : "Versus provider-aligned SPY" },
      { feature: "Analyst revision trend", contribution: round((analystRevision ?? 0) * analystRevisionWeight), note: analystRevisionWeight === 0 ? "Shadow feature; zero forecast weight" : analystRevision === null ? "Missing; excluded" : "Point-in-time provider input" },
      { feature: "Narrative and social", contribution: 0, note: "Experimental, zero trading weight" },
    ],
    impliedAbsoluteMove: implied,
    probabilityInsideBand: probabilityOutside === null ? null : round(1 - probabilityOutside),
    probabilityOutsideBand: probabilityOutside,
    quantiles: {
      q10: round(center - scale * 1.35),
      q25: round(center - scale * 0.65),
      q50: round(center),
      q75: round(center + scale * 0.65),
      q90: round(center + scale * 1.35),
    },
    scenarios: normalizeScenarios([
      probabilityDown * 0.26,
      probabilityDown * 0.34,
      probabilityDown * 0.4,
      probabilityUp * 0.4,
      probabilityUp * 0.34,
      probabilityUp * 0.26,
    ]),
    epsBeatProbability: !analystUsable || snapshot.stock.analystEps === null ? null : 0.5,
    revenueBeatProbability: !analystUsable || snapshot.stock.analystRevenue === null ? null : 0.5,
    reactionPathAvailable: false,
  };
  return output;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function createLockedForecast(repository: ForecastInputRepository, ticker: string, cutoffAt: string): LockedForecast {
  const snapshot = repository.buildSnapshot(ticker.toUpperCase(), cutoffAt);
  const output = generateBaseline(snapshot);
  const createdAt = new Date().toISOString();
  const hashPayload = { modelVersion: BASELINE_MODEL_VERSION, snapshot, output, createdAt };
  const deterministicHash = crypto.createHash("sha256").update(stableStringify(hashPayload)).digest("hex");
  const forecast: LockedForecast = {
    ...output,
    id: `fc_${deterministicHash.slice(0, 16)}`,
    ticker: ticker.toUpperCase(),
    cutoffAt,
    createdAt,
    modelVersion: BASELINE_MODEL_VERSION,
    inputSnapshot: snapshot,
    deterministicHash,
    status: "LOCKED",
  };
  repository.saveLockedForecast(forecast);
  return forecast;
}
