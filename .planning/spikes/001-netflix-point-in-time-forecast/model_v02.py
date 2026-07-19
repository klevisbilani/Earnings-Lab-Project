#!/usr/bin/env python3
"""Retrospective v0.2 methodology test using only the original cutoff-safe input."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parent
INPUT_PATH = ROOT / "forecast_input.json"
OUTPUT_PATH = ROOT / "forecast_v02.json"


def parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def validate_cutoff(data: dict) -> None:
    cutoff = parse_time(data["cutoff"])
    for section_name in (
        "price",
        "options",
        "analyst_consensus",
        "prediction_market",
        "prior_earnings_reactions",
    ):
        if parse_time(data[section_name]["as_of"]) > cutoff:
            raise ValueError(f"{section_name} contains post-cutoff data")


def piecewise_quantile(segments: list[dict], probability: float) -> float:
    cumulative = 0.0
    for segment in segments:
        next_cumulative = cumulative + segment["probability"]
        if probability <= next_cumulative or segment is segments[-1]:
            within = (probability - cumulative) / segment["probability"]
            return segment["low"] + clamp(within) * (segment["high"] - segment["low"])
        cumulative = next_cumulative
    raise AssertionError("unreachable")


def forecast(data: dict) -> dict:
    validate_cutoff(data)
    price = data["price"]
    options = data["options"]

    relative_20d_sector = price["return_20d_pct"] - price["xlc_return_20d_pct"]
    relative_60d_market = price["return_60d_pct"] - price["qqq_return_60d_pct"]
    relative_5d_market = price["return_5d_pct"] - price["qqq_return_5d_pct"]

    continuous_features = {
        "20d_sector_underperformance": clamp(-relative_20d_sector / 10.0),
        "60d_market_underperformance": clamp(-relative_60d_market / 30.0),
        "distance_below_sma50": clamp(-price["distance_sma50_pct"] / 10.0),
        "distance_below_sma200": clamp(-price["distance_sma200_pct"] / 25.0),
        "5d_market_underperformance": clamp(-relative_5d_market / 5.0),
    }
    feature_weights = {
        "20d_sector_underperformance": 0.20,
        "60d_market_underperformance": 0.30,
        "distance_below_sma50": 0.20,
        "distance_below_sma200": 0.20,
        "5d_market_underperformance": 0.10,
    }
    trend_bearishness = sum(
        continuous_features[name] * feature_weights[name] for name in feature_weights
    )
    momentum_probability_down = 0.50 + 0.16 * trend_bearishness

    # Beta(1,1) smoothing avoids treating two negative events as a 100% pattern.
    negative_recent_events = sum(
        value < 0
        for value in (
            data["prior_earnings_reactions"]["most_recent_pct"],
            data["prior_earnings_reactions"]["second_most_recent_pct"],
        )
    )
    recent_reaction_probability_down = (negative_recent_events + 1) / 4

    probability_down = 0.90 * momentum_probability_down + 0.10 * recent_reaction_probability_down
    probability_up = 1.0 - probability_down

    # The EPS-beat contract is intentionally excluded from direction. It is
    # retained as a separate fundamental expectation only.
    beat_probability = data["prediction_market"]["yes_probability"]

    # Beta-smoothed history estimates the chance of exceeding the options band.
    exceed_probability = (
        options["historical_exceeded_implied_count"] + 1
    ) / (options["historical_event_count"] + 2)
    inside_probability = 1.0 - exceed_probability
    sigma = options["implied_absolute_move_pct"]

    down_tail = exceed_probability * probability_down
    up_tail = exceed_probability * probability_up
    down_inside = inside_probability * probability_down
    up_inside = inside_probability * probability_up

    # Within the band, more mass is allocated to 3%-to-implied than 0%-to-3%.
    scenario_probabilities = {
        "down_more_than_implied": down_tail,
        "down_3_to_implied": down_inside * 0.65,
        "between_minus3_and_zero": down_inside * 0.35,
        "between_zero_and_plus3": up_inside * 0.35,
        "up_3_to_implied": up_inside * 0.65,
        "up_more_than_implied": up_tail,
    }
    segments = [
        {"name": "down_more_than_implied", "low": -2 * sigma, "high": -sigma, "probability": down_tail},
        {"name": "down_3_to_implied", "low": -sigma, "high": -3.0, "probability": down_inside * 0.65},
        {"name": "between_minus3_and_zero", "low": -3.0, "high": 0.0, "probability": down_inside * 0.35},
        {"name": "between_zero_and_plus3", "low": 0.0, "high": 3.0, "probability": up_inside * 0.35},
        {"name": "up_3_to_implied", "low": 3.0, "high": sigma, "probability": up_inside * 0.65},
        {"name": "up_more_than_implied", "low": sigma, "high": 2 * sigma, "probability": up_tail},
    ]
    quantiles = {
        f"q{int(probability * 100):02d}": round(piecewise_quantile(segments, probability), 4)
        for probability in (0.10, 0.25, 0.50, 0.75, 0.90)
    }

    quality = data["data_quality"]
    data_quality_score = (
        0.45 * quality["price"]
        + 0.30 * quality["options"]
        + 0.10 * quality["analyst_consensus"]
        + 0.05 * quality["prediction_market"]
        + 0.10 * quality["prior_earnings_reactions"]
    )

    return {
        "experiment": data["experiment"],
        "cutoff": data["cutoff"],
        "target": data["target"],
        "model_version": "methodology-v0.2-retrospective",
        "retrospective_warning": "Designed after the NFLX outcome was known. It is not an independent blind forecast and must not be used as evidence of improvement.",
        "direction": {
            "call": "DOWN" if probability_down > 0.5 else "UP",
            "probability_down": round(probability_down, 6),
            "probability_up": round(probability_up, 6),
            "momentum_submodel_probability_down": round(momentum_probability_down, 6),
            "recent_reaction_submodel_probability_down": round(recent_reaction_probability_down, 6),
            "continuous_features": {key: round(value, 6) for key, value in continuous_features.items()},
            "feature_weights": feature_weights,
        },
        "magnitude": {
            "options_implied_absolute_move_pct": sigma,
            "probability_inside_implied_band": round(inside_probability, 6),
            "probability_exceeding_implied_band": round(exceed_probability, 6),
            "quantiles_pct": quantiles,
            "scenario_probabilities": {
                key: round(value, 6) for key, value in scenario_probabilities.items()
            },
            "distribution": "piecewise empirical scenario distribution; no normality assumption",
        },
        "fundamental_expectations": {
            "probability_gaap_eps_beats_0_79": beat_probability,
            "used_for_stock_direction": False,
            "reason": "The prediction-market contract resolves on EPS, not the share price.",
        },
        "reaction_path": {
            "status": "not_issued",
            "reason": "The cutoff-safe dataset lacks historical after-hours/open/close paths. Inventing a continuation probability would be less accurate than reporting missing data.",
            "future_outputs": [
                "probability_after_hours_direction_continues_to_open",
                "probability_opening_gap_partially_reverses_by_close",
            ],
        },
        "data_quality_score": round(data_quality_score, 4),
        "model_confidence": "low_untrained",
    }


def main() -> None:
    data = json.loads(INPUT_PATH.read_text())
    result = forecast(data)
    OUTPUT_PATH.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
