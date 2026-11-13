from dataclasses import dataclass
from typing import Dict, List
import math

INDICATOR_ORDER = ["AR", "FB", "AD", "SA", "EC"]

SAATY_RI = {
    1: 0.0,
    2: 0.0,
    3: 0.58,
    4: 0.90,
    5: 1.12,
    6: 1.24,
    7: 1.32,
    8: 1.41,
    9: 1.45,
    10: 1.49,
}

# Provisional demo matrix — NOT validated expert research weights
DEFAULT_PROVISIONAL_AHP_MATRIX: List[List[float]] = [
    [1.0, 1.0, 2.0, 3.0, 2.0],
    [1.0, 1.0, 2.0, 3.0, 2.0],
    [0.5, 0.5, 1.0, 2.0, 1.0],
    [1 / 3, 1 / 3, 0.5, 1.0, 0.5],
    [0.5, 0.5, 1.0, 2.0, 1.0],
]


@dataclass
class AHPResult:
    weights: Dict[str, float]
    lambda_max: float
    ci: float
    ri: float
    cr: float
    is_consistent: bool
    is_valid_reciprocal: bool
    warnings: List[str]


def calculate_ahp(matrix: List[List[float]]) -> AHPResult:
    n = len(INDICATOR_ORDER)
    if len(matrix) != n or any(len(row) != n for row in matrix):
        raise ValueError(f"AHP matrix must be {n}x{n}.")

    warnings: List[str] = []
    is_valid_reciprocal = True

    for i in range(n):
        for j in range(n):
            val = float(matrix[i][j])
            if not math.isfinite(val) or val <= 0:
                raise ValueError(f"Matrix entry ({i+1},{j+1}) must be positive finite.")
            if i == j and abs(val - 1.0) > 1e-6:
                is_valid_reciprocal = False
                warnings.append(f"Diagonal ({i+1},{i+1}) must equal 1.")
            if i < j and abs(val * float(matrix[j][i]) - 1.0) > 0.05:
                is_valid_reciprocal = False
                warnings.append(
                    f"Pair ({INDICATOR_ORDER[i]}, {INDICATOR_ORDER[j]}) is not reciprocal."
                )

    geo_means = []
    for row in matrix:
        prod = 1.0
        for v in row:
            prod *= float(v)
        geo_means.append(prod ** (1.0 / n))

    total = sum(geo_means)
    w_vec = [g / total for g in geo_means]

    lambda_sum = 0.0
    for i in range(n):
        awi = sum(float(matrix[i][j]) * w_vec[j] for j in range(n))
        lambda_sum += awi / w_vec[i]

    lambda_max = lambda_sum / n
    ci = max(0.0, (lambda_max - n) / (n - 1)) if n > 1 else 0.0
    ri = SAATY_RI.get(n, 1.12)
    cr = ci / ri if ri > 0 else 0.0
    is_consistent = cr < 0.10 and is_valid_reciprocal

    if cr >= 0.10:
        warnings.append(f"Consistency Ratio CR={cr:.4f} >= 0.10 threshold.")

    return AHPResult(
        weights={INDICATOR_ORDER[i]: w_vec[i] for i in range(n)},
        lambda_max=lambda_max,
        ci=ci,
        ri=ri,
        cr=cr,
        is_consistent=is_consistent,
        is_valid_reciprocal=is_valid_reciprocal,
        warnings=warnings,
    )
