import os
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .services.ahp import calculate_ahp, DEFAULT_PROVISIONAL_AHP_MATRIX
from .services.ikd_sp import solve_knapsack

app = FastAPI(
    title="SI-TANGGUH Sragen Analytical API",
    version="1.0.0",
    description="Agricultural Vulnerability Intelligence and Policy Simulation API for Kabupaten Sragen.",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class AHPEvaluateRequest(BaseModel):
    matrix: List[List[float]]


class SimulationRequest(BaseModel):
    scenario_name: Optional[str] = "Skenario Pasar"
    npk_price_change_pct: float = Field(default=0.0, ge=-90.0, le=500.0)
    commodity_price_change_pct: float = Field(default=0.0, ge=-90.0, le=500.0)


class OptimizationRequest(BaseModel):
    available_budget_idr: float = Field(ge=0.0)
    enforce_kecamatan_equity: bool = False
    max_interventions_per_kecamatan: int = Field(default=1, ge=1, le=10)


@app.get("/api/v1/health")
def health():
    return {"status": "ok", "service": "SI-TANGGUH FastAPI", "version": "v1"}


@app.post("/api/v1/ahp/evaluate")
def evaluate_ahp(req: AHPEvaluateRequest):
    try:
        res = calculate_ahp(req.matrix)
        return {
            "weights": res.weights,
            "lambda_max": res.lambda_max,
            "ci": res.ci,
            "ri": res.ri,
            "cr": res.cr,
            "is_consistent": res.is_consistent,
            "warnings": res.warnings,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/v1/methodology")
def methodology():
    ahp = calculate_ahp(DEFAULT_PROVISIONAL_AHP_MATRIX)
    return {
        "ahp_provisional_weights": ahp.weights,
        "consistency_ratio": ahp.cr,
        "is_consistent": ahp.is_consistent,
    }
