#!/usr/bin/env python3
"""Cutoff-safe heuristic forecast. This module never opens actual_outcome.json."""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parent
INPUT_PATH = ROOT / "forecast_input.json"
OUTPUT_PATH = ROOT / "forecast.json"


def parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def normal_cdf(value: float, mean: float, sigma: float) -> float:
    return 0.5 * (1.0 + math.erf((value - mean) / (sigma * math.sqrt(2.0))))


def validate_cutoff(data: dict) -> None:
    cutoff = parse_time(data["cutoff"])
    for section_name in (
        "price",
        "options",
        "analyst_consensus",
        "prediction_market",
        "prior_earnings_reactions",
    ):
        observed = parse_time(data[section_name]["as_of"])
        if observed > cutoff:
            raise ValueError(f"{section_name} leaks past cutoff: {observed.isoformat()}")


def forecast(data: dict) -> dict:
    validate_cutoff(data)
    price = data["price"]
    market = data["prediction_market"]

    # These fixed percentage-point contributions are intentionally simple and
    # auditable. They are a spike hypothesis, not fitted coefficients.
    contributions = {
        "relative_momentum": -1.25
        if price["return_60d_pct"] - price["qqq_return_60d_pct"] < -20
        else 0.0,
        "trend_structure": -0.75
        if price["distance_sma50_pct"] < 0 and price["distance_sma200_pct"] < 0
        else 0.0,
        "short_term_stabilization": 0.50
        if price["distance_sma20_pct"] >= 0
        else 0.0,
        "eps_beat_market": 0.25
        if market["yes_probability"] > 0.55
        else -0.25,
        "recent_earnings_reaction": -0.25
        if data["prior_earnings_reactions"]["most_recent_pct"] < 0
        and data["prior_earnings_reactions"]["second_most_recent_pct"] < 0
        else 0.0,
    }

    expected_return = round(sum(contributions.values()), 4)
    sigma = data["options"]["implied_absolute_move_pct"]
    probability_down = normal_cdf(0.0, expected_return, sigma)
    probability_up = 1.0 - probability_down

    bins = {
        "down_more_than_implied": normal_cdf(-sigma, expected_return, sigma),
        "down_3_to_implied": normal_cdf(-3.0, expected_return, sigma)
        - normal_cdf(-sigma, expected_return, sigma),
        "between_minus3_and_zero": normal_cdf(0.0, expected_return, sigma)
        - normal_cdf(-3.0, expected_return, sigma),
        "between_zero_and_plus3": normal_cdf(3.0, expected_return, sigma)
        - normal_cdf(0.0, expected_return, sigma),
        "up_3_to_implied": normal_cdf(sigma, expected_return, sigma)
        - normal_cdf(3.0, expected_return, sigma),
        "up_more_than_implied": 1.0 - normal_cdf(sigma, expected_return, sigma),
    }

    return {
        "experiment": data["experiment"],
        "cutoff": data["cutoff"],
        "target": data["target"],
        "model_version": "heuristic-v0.1-fixed",
        "expected_return_pct": expected_return,
        "probability_down": round(probability_down, 6),
        "probability_up": round(probability_up, 6),
        "options_implied_absolute_move_pct": sigma,
        "central_68pct_interval_pct": [
            round(expected_return - sigma, 4),
            round(expected_return + sigma, 4),
        ],
        "probability_inside_options_band": round(
            normal_cdf(sigma, expected_return, sigma)
            - normal_cdf(-sigma, expected_return, sigma),
            6,
        ),
        "scenario_probabilities": {
            key: round(value, 6) for key, value in bins.items()
        },
        "direction_call": "DOWN" if probability_down > probability_up else "UP",
        "confidence": "low",
        "contributions_to_expected_return_pct": contributions,
        "limitations": [
            "The coefficients are declared heuristics and have not been trained or calibrated.",
            "The options input is triangulated from published pre-event estimates rather than a licensed OPRA snapshot.",
            "The Polymarket contract predicts an EPS beat, not stock direction, and had low volume.",
            "One earnings event can validate data separation, not predictive power.",
        ],
    }


def main() -> None:
    data = json.loads(INPUT_PATH.read_text())
    result = forecast(data)
    OUTPUT_PATH.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
