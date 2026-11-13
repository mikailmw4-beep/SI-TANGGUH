from typing import Dict, List, Optional, Tuple
from .normalization import extract_raw_indicators, normalize_value

DIRECTIONS = {
    "AR": "positive",
    "FB": "positive",
    "AD": "positive",
    "SA": "positive",
    "EC": "inverse",
}


def classify_ikd_sp(
    score: Optional[float], low_max: float = 0.25, mod_max: float = 0.50, high_max: float = 0.75
) -> str:
    if score is None:
        return "INCOMPLETE"
    if score < low_max:
        return "LOW"
    if score < mod_max:
        return "MODERATE"
    if score < high_max:
        return "HIGH"
    return "VERY_HIGH"


def compute_village_ikd_sp(
    record: Dict,
    bounds: Dict[str, Tuple[float, float]],
    weights: Dict[str, float],
    policy: str = "clamp",
) -> Dict:
    raw = extract_raw_indicators(record)
    normalized: Dict[str, Optional[float]] = {}
    missing: List[str] = []

    for key in ["AR", "FB", "AD", "SA", "EC"]:
        val = raw[key]
        if val is None:
            normalized[key] = None
            missing.append(key)
        else:
            b_min, b_max = bounds[key]
            norm, _ = normalize_value(val, b_min, b_max, DIRECTIONS[key], policy)
            normalized[key] = norm

    # Strict missing-data policy: never impute or renormalize remaining weights
    if missing:
        return {
            "village_id": record["village_id"],
            "completeness_status": "INCOMPLETE",
            "missing_indicators": missing,
            "normalized_indicators": normalized,
            "ikd_sp_score": None,
            "vulnerability_category": "INCOMPLETE",
        }

    score = sum(weights[k] * float(normalized[k]) for k in ["AR", "FB", "AD", "SA", "EC"])
    return {
        "village_id": record["village_id"],
        "completeness_status": "COMPLETE",
        "missing_indicators": [],
        "normalized_indicators": normalized,
        "ikd_sp_score": score,
        "vulnerability_category": classify_ikd_sp(score),
    }


def solve_knapsack(
    catalog: List[Dict],
    budget: float,
    enforce_equity: bool = False,
    max_per_kec: int = 1,
) -> Dict:
    eligible = [
        item
        for item in catalog
        if item.get("cost_verification_status") != "MISSING"
        and item.get("total_cost_idr") is not None
        and item.get("expected_impact_score") is not None
        and item["total_cost_idr"] > 0
    ]
    sorted_items = sorted(
        eligible,
        key=lambda x: x["expected_impact_score"] / x["total_cost_idr"],
        reverse=True,
    )

    best_impact = 0.0
    best_indices: List[int] = []
    kec_counts: Dict[str, int] = {}
    current: List[int] = []

    def bound(idx: int, rem_budget: float) -> float:
        b = 0.0
        rem = rem_budget
        for i in range(idx, len(sorted_items)):
            if rem <= 0:
                break
            c = sorted_items[i]["total_cost_idr"]
            d = sorted_items[i]["expected_impact_score"]
            if c <= rem:
                b += d
                rem -= c
            else:
                b += d * (rem / c)
                break
        return b

    def dfs(idx: int, cost: float, impact: float):
        nonlocal best_impact, best_indices
        if impact > best_impact + 1e-9:
            best_impact = impact
            best_indices = list(current)
        if idx >= len(sorted_items):
            return
        if impact + bound(idx, budget - cost) <= best_impact + 1e-9:
            return

        it = sorted_items[idx]
        c = it["total_cost_idr"]
        d = it["expected_impact_score"]
        kec = it["kecamatan"]
        used = kec_counts.get(kec, 0)

        if cost + c <= budget and (not enforce_equity or used < max_per_kec):
            current.append(idx)
            kec_counts[kec] = used + 1
            dfs(idx + 1, cost + c, impact + d)
            kec_counts[kec] = used
            current.pop()

        dfs(idx + 1, cost, impact)

    dfs(0, 0.0, 0.0)
    selected = [sorted_items[i] for i in best_indices]
    allocated = sum(it["total_cost_idr"] for it in selected)
    return {
        "selected_interventions": selected,
        "total_allocated_idr": allocated,
        "remaining_budget_idr": max(0.0, budget - allocated),
        "total_expected_impact": best_impact,
    }
