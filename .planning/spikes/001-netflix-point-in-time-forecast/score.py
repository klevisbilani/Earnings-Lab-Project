#!/usr/bin/env python3
"""Score a sealed forecast after the outcome is revealed."""

from __future__ import annotations

import json
import math
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def pct_change(start: float, end: float) -> float:
    return (end / start - 1.0) * 100.0


def main() -> None:
    forecast = json.loads((ROOT / "forecast.json").read_text())
    actual = json.loads((ROOT / "actual_outcome.json").read_text())

    close_return = pct_change(
        actual["previous_regular_close"], actual["next_regular_close"]
    )
    after_hours_return = pct_change(
        actual["previous_regular_close"], actual["after_hours_reference"]
    )
    open_return = pct_change(
        actual["previous_regular_close"], actual["next_regular_open"]
    )
    actual_down = close_return < 0
    predicted_down_probability = forecast["probability_down"]
    probability_of_actual_class = (
        predicted_down_probability if actual_down else forecast["probability_up"]
    )
    lower, upper = forecast["central_68pct_interval_pct"]

    score = {
        "primary_actual_return_pct": round(close_return, 4),
        "secondary_after_hours_return_pct": round(after_hours_return, 4),
        "secondary_next_open_return_pct": round(open_return, 4),
        "direction_correct": forecast["direction_call"] == ("DOWN" if actual_down else "UP"),
        "inside_forecast_68pct_interval": lower <= close_return <= upper,
        "absolute_error_of_point_forecast_pct": round(
            abs(close_return - forecast["expected_return_pct"]), 4
        ),
        "brier_score": round((predicted_down_probability - float(actual_down)) ** 2, 6),
        "log_loss": round(-math.log(probability_of_actual_class), 6),
        "baseline_50_50_brier": 0.25,
        "baseline_50_50_log_loss": round(-math.log(0.5), 6),
        "eps_contract_correct": actual["reported_gaap_eps"] > 0.79,
        "interpretation": "Direction and central range passed for the next-close target; the point forecast materially understated the decline. One observation establishes no predictive power."
    }
    (ROOT / "score.json").write_text(json.dumps(score, indent=2) + "\n")
    print(json.dumps(score, indent=2))


if __name__ == "__main__":
    main()
