import { describe, expect, it } from "vitest";
import { FEATURE_REGISTRY, forecastWeight, registeredFeature } from "@/lib/forecast/feature-registry";

describe("forecast feature admission", () => {
  it("gives weight only to ACTIVE features", () => {
    expect(forecastWeight({ admissionStatus: "SHADOW", forecastWeight: 0.2 })).toBe(0);
    expect(forecastWeight({ admissionStatus: "ELIGIBLE", forecastWeight: 0.2 })).toBe(0);
    expect(forecastWeight({ admissionStatus: "ACTIVE", forecastWeight: 0.2 })).toBe(0.2);
  });

  it("keeps options, estimates, reactions, insiders, narrative and social in shadow mode", () => {
    const shadowIds = [
      "analyst_revision", "verified_reaction_history", "options_event_risk",
      "insider_open_market_activity", "narrative_change", "social_attention",
    ];
    expect(shadowIds.every((id) => registeredFeature(id).admissionStatus === "SHADOW")).toBe(true);
    expect(shadowIds.every((id) => forecastWeight(registeredFeature(id)) === 0)).toBe(true);
  });

  it("uses unique feature identifiers", () => {
    expect(new Set(FEATURE_REGISTRY.map((feature) => feature.featureId)).size).toBe(FEATURE_REGISTRY.length);
  });
});
