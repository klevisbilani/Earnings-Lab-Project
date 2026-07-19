#!/usr/bin/env python3

import inspect
import json
import unittest
from pathlib import Path

import model_v02


ROOT = Path(__file__).resolve().parent


class ImprovedMethodologyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.data = json.loads((ROOT / "forecast_input.json").read_text())
        self.result = model_v02.forecast(self.data)

    def test_model_source_cannot_open_outcome(self) -> None:
        source = inspect.getsource(model_v02)
        self.assertNotIn("actual_outcome", source)

    def test_prediction_market_is_not_used_as_stock_direction(self) -> None:
        fundamental = self.result["fundamental_expectations"]
        self.assertFalse(fundamental["used_for_stock_direction"])

    def test_direction_probabilities_sum_to_one(self) -> None:
        direction = self.result["direction"]
        self.assertAlmostEqual(
            direction["probability_down"] + direction["probability_up"], 1.0, places=6
        )

    def test_scenarios_sum_to_one_and_quantiles_are_ordered(self) -> None:
        magnitude = self.result["magnitude"]
        self.assertAlmostEqual(sum(magnitude["scenario_probabilities"].values()), 1.0, places=5)
        quantiles = list(magnitude["quantiles_pct"].values())
        self.assertEqual(quantiles, sorted(quantiles))

    def test_path_model_refuses_to_invent_missing_history(self) -> None:
        self.assertEqual(self.result["reaction_path"]["status"], "not_issued")

    def test_version_is_explicitly_retrospective(self) -> None:
        self.assertIn("retrospective", self.result["model_version"])
        self.assertTrue(self.result["retrospective_warning"])


if __name__ == "__main__":
    unittest.main()
