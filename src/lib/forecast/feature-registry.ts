import type { FeatureAdmissionStatus } from "@/lib/earnings/types";

export interface RegisteredFeature {
  featureId: string;
  displayName: string;
  admissionStatus: FeatureAdmissionStatus;
  forecastWeight: number;
  dataRequirement: string;
}

export const FEATURE_REGISTRY: ReadonlyArray<RegisteredFeature> = [
  { featureId: "momentum_20d", displayName: "20-day momentum", admissionStatus: "ACTIVE", forecastWeight: 0.55, dataRequirement: "Split-adjusted provider history" },
  { featureId: "momentum_60d", displayName: "60-day momentum", admissionStatus: "ACTIVE", forecastWeight: 0.3, dataRequirement: "Split-adjusted provider history" },
  { featureId: "relative_momentum_60d", displayName: "60-day relative momentum", admissionStatus: "ACTIVE", forecastWeight: 0.35, dataRequirement: "Provider-aligned stock and SPY history" },
  { featureId: "analyst_revision", displayName: "Analyst revision trend", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Licensed point-in-time estimate snapshots" },
  { featureId: "verified_reaction_history", displayName: "Verified reaction history", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Verified announcement timing and provider prices" },
  { featureId: "options_event_risk", displayName: "Options event risk", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Licensed point-in-time options surfaces" },
  { featureId: "insider_open_market_activity", displayName: "Insider open-market activity", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Normalized SEC Forms 3, 4 and 5 with transaction-code filtering" },
  { featureId: "narrative_change", displayName: "Narrative change", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Timestamped licensed or first-party disclosures" },
  { featureId: "social_attention", displayName: "Social attention", admissionStatus: "SHADOW", forecastWeight: 0, dataRequirement: "Terms-compliant observation-time aggregates" },
];

export function forecastWeight(feature: Pick<RegisteredFeature, "admissionStatus" | "forecastWeight">) {
  return feature.admissionStatus === "ACTIVE" ? feature.forecastWeight : 0;
}

export function registeredFeature(featureId: string): RegisteredFeature {
  const feature = FEATURE_REGISTRY.find((candidate) => candidate.featureId === featureId);
  if (!feature) throw new Error(`Unregistered forecast feature: ${featureId}`);
  return feature;
}
