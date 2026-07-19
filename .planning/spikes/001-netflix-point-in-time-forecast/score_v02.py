#!/usr/bin/env python3

from __future__ import annotations

import json
import math
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def pct_change(start: float, end: float) -> float:
    return (end / start - 1.0) * 100.0


def main() -> None:
    forecast = json.loads((ROOT / "forecast_v02.json").read_text())
    actual = json.loads((ROOT / "actual_outcome.json").read_text())
    actual_return = pct_change(actual["previous_regular_close"], actual["next_regular_close"])
    actual_down = actual_return < 0
    direction = forecast["direction"]
    magnitude = forecast["magnitude"]
    q = magnitude["quantiles_pct"]
    probability_actual = direction["probability_down"] if actual_down else direction["probability_up"]
    actual_exceeded = abs(actual_return) > magnitude["options_implied_absolute_move_pct"]
    exceed_probability = magnitude["probability_exceeding_implied_band"]

    result = {
        "model_version": forecast["model_version"],
        "primary_actual_return_pct": round(actual_return, 4),
        "direction_correct": direction["call"] == ("DOWN" if actual_down else "UP"),
        "inside_q25_q75": q["q25"] <= actual_return <= q["q75"],
        "inside_q10_q90": q["q10"] <= actual_return <= q["q90"],
        "absolute_error_of_median_pct": round(abs(actual_return - q["q50"]), 4),
        "direction_brier": round((direction["probability_down"] - float(actual_down)) ** 2, 6),
        "direction_log_loss": round(-math.log(probability_actual), 6),
        "magnitude_exceedance_correct": (exceed_probability > 0.5) == actual_exceeded,
        "actual_exceeded_options_band": actual_exceeded,
        "retrospective_warning": forecast["retrospective_warning"],
    }
    (ROOT / "score_v02.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
