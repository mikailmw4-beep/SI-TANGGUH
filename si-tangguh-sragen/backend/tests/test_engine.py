import unittest
from backend.app.services.ahp import calculate_ahp, DEFAULT_PROVISIONAL_AHP_MATRIX
from backend.app.services.normalization import compute_baseline_bounds, normalize_value
from backend.app.services.ikd_sp import compute_village_ikd_sp, solve_knapsack


class TestSiTangguhPythonEngine(unittest.TestCase):
    def test_ahp_weights_and_consistency(self):
        res = calculate_ahp(DEFAULT_PROVISIONAL_AHP_MATRIX)
        self.assertAlmostEqual(sum(res.weights.values()), 1.0, places=6)
        self.assertTrue(res.is_consistent)
        self.assertLess(res.cr, 0.10)

    def test_normalization_and_missing_data(self):
        norm, oor = normalize_value(None, 0.0, 10.0, "positive")
        self.assertIsNone(norm)
        self.assertFalse(oor)

        norm_inv, _ = normalize_value(80.0, 20.0, 100.0, "inverse")
        self.assertAlmostEqual(norm_inv, 0.25, places=6)

        norm_const, _ = normalize_value(5.0, 5.0, 5.0, "positive")
        self.assertEqual(norm_const, 0.0)

    def test_wlc_incomplete_preservation(self):
        records = [
            {
                "village_id": "V1",
                "npk_price_idr_kg": 2300,
                "commodity_price_idr_kg": 6000,
                "fertilizer_cost_idr_ha": 1800000,
                "total_farming_cost_idr_ha": 9000000,
                "agricultural_dependency_pct": 50.0,
                "supply_access_time_min": 10.0,
                "economic_capacity_score": 70.0,
            },
            {
                "village_id": "V2",
                "npk_price_idr_kg": 2800,
                "commodity_price_idr_kg": 5800,
                "fertilizer_cost_idr_ha": None,
                "total_farming_cost_idr_ha": 9000000,
                "agricultural_dependency_pct": 80.0,
                "supply_access_time_min": 25.0,
                "economic_capacity_score": 40.0,
            },
        ]
        bounds = compute_baseline_bounds(records)
        ahp = calculate_ahp(DEFAULT_PROVISIONAL_AHP_MATRIX)
        r2 = compute_village_ikd_sp(records[1], bounds, ahp.weights)
        self.assertEqual(r2["completeness_status"], "INCOMPLETE")
        self.assertIsNone(r2["ikd_sp_score"])
        self.assertIn("FB", r2["missing_indicators"])

    def test_knapsack_excludes_missing_cost(self):
        catalog = [
            {"intervention_id": "A", "kecamatan": "Jenar", "total_cost_idr": 100, "expected_impact_score": 50, "cost_verification_status": "VERIFIED"},
            {"intervention_id": "B", "kecamatan": "Tangen", "total_cost_idr": 150, "expected_impact_score": 90, "cost_verification_status": "PROVISIONAL_REFERENCE"},
            {"intervention_id": "C", "kecamatan": "Jenar", "total_cost_idr": None, "expected_impact_score": 999, "cost_verification_status": "MISSING"},
        ]
        res = solve_knapsack(catalog, budget=200, enforce_equity=True, max_per_kec=1)
        self.assertEqual(len(res["selected_interventions"]), 1)
        self.assertEqual(res["selected_interventions"][0]["intervention_id"], "B")


if __name__ == "__main__":
    unittest.main()
