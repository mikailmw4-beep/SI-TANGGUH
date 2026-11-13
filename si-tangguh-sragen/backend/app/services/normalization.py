from typing import Dict, List, Optional, Tuple
import math


def extract_raw_indicators(record: Dict) -> Dict[str, Optional[float]]:
    npk = record.get("npk_price_idr_kg")
    comm = record.get("commodity_price_idr_kg")
    bp = record.get("fertilizer_cost_idr_ha")
    bt = record.get("total_farming_cost_idr_ha")

    ar = (npk / comm) if (npk is not None and comm is not None and comm > 0) else None
    fb = ((bp / bt) * 100.0) if (bp is not None and bt is not None and bt > 0) else None
    ad = record.get("agricultural_dependency_pct")
    sa = record.get("supply_access_time_min")
    ec = record.get("economic_capacity_score")

    return {"AR": ar, "FB": fb, "AD": ad, "SA": sa, "EC": ec}


def compute_baseline_bounds(records: List[Dict]) -> Dict[str, Tuple[float, float]]:
    buckets: Dict[str, List[float]] = {k: [] for k in ["AR", "FB", "AD", "SA", "EC"]}
    for rec in records:
        raw = extract_raw_indicators(rec)
        for k, v in raw.items():
            if v is not None and math.isfinite(v):
                buckets[k].append(float(v))

    bounds: Dict[str, Tuple[float, float]] = {}
    for k, vals in buckets.items():
        bounds[k] = (min(vals), max(vals)) if vals else (0.0, 0.0)
    return bounds


def normalize_value(
    value: Optional[float],
    min_val: float,
    max_val: float,
    direction: str,
    policy: str = "clamp",
) -> Tuple[Optional[float], bool]:
    if value is None or not math.isfinite(value):
        return None, False
    if abs(max_val - min_val) < 1e-12:
        return 0.0, False

    raw_norm = (
        (value - min_val) / (max_val - min_val)
        if direction == "positive"
        else (max_val - value) / (max_val - min_val)
    )
    out_of_range = raw_norm < -1e-9 or raw_norm > 1.0 + 1e-9
    if policy == "clamp":
        return min(1.0, max(0.0, raw_norm)), out_of_range
    return raw_norm, out_of_range
