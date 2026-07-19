#!/usr/bin/env python3

import json
import unittest
from pathlib import Path

from model import forecast, parse_time


ROOT = Path(__file__).resolve().parent


class ForecastIsolationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.data = json.loads((ROOT / "forecast_input.json").read_text())

    def test_all_observations_respect_cutoff(self) -> None:
        cutoff = parse_time(self.data["cutoff"])
        for name in (
            "price",
            "options",
            "analyst_consensus",
            "prediction_market",
            "prior_earnings_reactions",
        ):
            self.assertLessEqual(parse_time(self.data[name]["as_of"]), cutoff)

    def test_input_contains_no_outcome_fields(self) -> None:
        serialized = json.dumps(self.data).lower()
        forbidden = (
            "next_regular_close",
            "after_hours_reference",
            "reported_gaap_eps",
            "reported_revenue_billions",
        )
        for field in forbidden:
            self.assertNotIn(field, serialized)

    def test_model_is_deterministic_and_probabilities_sum_to_one(self) -> None:
        first = forecast(self.data)
        second = forecast(self.data)
        self.assertEqual(first, second)
        self.assertAlmostEqual(
            first["probability_down"] + first["probability_up"], 1.0, places=6
        )
        self.assertAlmostEqual(
            sum(first["scenario_probabilities"].values()), 1.0, places=5
        )

    def test_declared_formula_produces_expected_frozen_forecast(self) -> None:
        result = forecast(self.data)
        self.assertEqual(result["model_version"], "heuristic-v0.1-fixed")
        self.assertEqual(result["expected_return_pct"], -1.5)
        self.assertEqual(result["direction_call"], "DOWN")


if __name__ == "__main__":
    unittest.main()
