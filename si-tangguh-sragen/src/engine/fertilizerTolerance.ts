import { computeVillageIKDSP } from './ikdSp';
import { applyMarketScenarioToRecord } from './simulation';
import {
  AHPWeights,
  BoundaryPolicy,
  NormalizationBounds,
  RawVillageRecord,
  ShockSensitivityPoint,
  ShockToleranceResult,
  ShockToleranceStatus,
  ThresholdConfig,
} from './types';

function evaluateAtIncrease(
  record: RawVillageRecord,
  bounds: NormalizationBounds,
  weights: AHPWeights,
  thresholds: ThresholdConfig,
  increasePct: number,
  boundaryPolicy: BoundaryPolicy
): number | null {
  const shocked = applyMarketScenarioToRecord(record, {
    npk_price_change_pct: increasePct,
    commodity_price_change_pct: 0,
    boundary_policy: boundaryPolicy,
  });
  const computed = computeVillageIKDSP(shocked, bounds, weights, thresholds, boundaryPolicy);
  return computed.ikd_sp_score;
}

/**
 * Calculates Fertilizer Shock Tolerance:
 * Maximum percentage increase in subsidized NPK price before a village's IKD-SP
 * crosses the configured HIGH vulnerability threshold (default 0.50).
 * Uses bisection search across [0%, maxSearchPct] when conditions are valid.
 */
export function computeFertilizerShockTolerance(
  record: RawVillageRecord,
  bounds: NormalizationBounds,
  weights: AHPWeights,
  thresholds: ThresholdConfig,
  maxSearchPct = 300,
  boundaryPolicy: BoundaryPolicy = 'clamp'
): ShockToleranceResult {
  const baseline = computeVillageIKDSP(record, bounds, weights, thresholds, boundaryPolicy);
  const highThreshold = thresholds.moderateMax;

  const curveSteps = [0, 10, 20, 30, 50, 75, 100, 150, 200, 300].filter((s) => s <= maxSearchPct);

  if (baseline.completeness_status === 'INCOMPLETE' || baseline.ikd_sp_score === null || record.npk_price_idr_kg === null) {
    return {
      village_id: record.village_id,
      village_name: record.village_name,
      kecamatan: record.kecamatan,
      baseline_ikd_sp: null,
      baseline_category: 'INCOMPLETE',
      baseline_npk_price_idr_kg: record.npk_price_idr_kg,
      high_threshold: highThreshold,
      max_increase_pct: null,
      threshold_npk_price_idr_kg: null,
      resulting_ikd_sp: null,
      status: 'INSUFFICIENT_DATA',
      explanation: `Data tidak lengkap (${baseline.missing_indicators.join(', ')} kosong). Toleransi guncangan tidak dapat dihitung tanpa imputasi.`,
      sensitivity_curve: [],
    };
  }

  const sensitivity_curve: ShockSensitivityPoint[] = curveSteps.map((pct) => ({
    npk_increase_pct: pct,
    npk_price_idr_kg: Math.round(record.npk_price_idr_kg! * (1 + pct / 100)),
    ikd_sp: evaluateAtIncrease(record, bounds, weights, thresholds, pct, boundaryPolicy),
  }));

  if (baseline.ikd_sp_score >= highThreshold) {
    return {
      village_id: record.village_id,
      village_name: record.village_name,
      kecamatan: record.kecamatan,
      baseline_ikd_sp: baseline.ikd_sp_score,
      baseline_category: baseline.vulnerability_category,
      baseline_npk_price_idr_kg: record.npk_price_idr_kg,
      high_threshold: highThreshold,
      max_increase_pct: 0,
      threshold_npk_price_idr_kg: record.npk_price_idr_kg,
      resulting_ikd_sp: baseline.ikd_sp_score,
      status: 'ALREADY_HIGH',
      explanation: `Pada kondisi baseline, skor IKD-SP (${baseline.ikd_sp_score.toFixed(3)}) sudah berada pada atau di atas ambang Tinggi (${highThreshold.toFixed(2)}).`,
      sensitivity_curve,
    };
  }

  const scoreAtMax = evaluateAtIncrease(record, bounds, weights, thresholds, maxSearchPct, boundaryPolicy);
  if (scoreAtMax === null || scoreAtMax < highThreshold) {
    return {
      village_id: record.village_id,
      village_name: record.village_name,
      kecamatan: record.kecamatan,
      baseline_ikd_sp: baseline.ikd_sp_score,
      baseline_category: baseline.vulnerability_category,
      baseline_npk_price_idr_kg: record.npk_price_idr_kg,
      high_threshold: highThreshold,
      max_increase_pct: null,
      threshold_npk_price_idr_kg: null,
      resulting_ikd_sp: scoreAtMax,
      status: 'THRESHOLD_NOT_REACHED',
      explanation: `Hingga kenaikan harga NPK +${maxSearchPct}%, skor IKD-SP mencapai ${(scoreAtMax ?? 0).toFixed(3)} dan belum melewati ambang Tinggi (${highThreshold.toFixed(2)}).`,
      sensitivity_curve,
    };
  }

  // Bisection search on [0, maxSearchPct] for monotonic crossing
  let low = 0;
  let high = maxSearchPct;
  for (let iter = 0; iter < 36; iter++) {
    const mid = (low + high) / 2;
    const midScore = evaluateAtIncrease(record, bounds, weights, thresholds, mid, boundaryPolicy);
    if (midScore !== null && midScore >= highThreshold) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const maxIncreasePct = Math.round(high * 10) / 10;
  const thresholdPrice = Math.round(record.npk_price_idr_kg * (1 + maxIncreasePct / 100));
  const resultingScore = evaluateAtIncrease(
    record,
    bounds,
    weights,
    thresholds,
    maxIncreasePct,
    boundaryPolicy
  );

  const status: ShockToleranceStatus = maxIncreasePct <= 10 ? 'CRITICAL' : 'BELOW_THRESHOLD';

  return {
    village_id: record.village_id,
    village_name: record.village_name,
    kecamatan: record.kecamatan,
    baseline_ikd_sp: baseline.ikd_sp_score,
    baseline_category: baseline.vulnerability_category,
    baseline_npk_price_idr_kg: record.npk_price_idr_kg,
    high_threshold: highThreshold,
    max_increase_pct: maxIncreasePct,
    threshold_npk_price_idr_kg: thresholdPrice,
    resulting_ikd_sp: resultingScore,
    status,
    explanation:
      status === 'CRITICAL'
        ? `Kritis: kenaikan harga NPK sebesar +${maxIncreasePct.toFixed(1)}% (menjadi Rp ${thresholdPrice.toLocaleString('id-ID')}/kg) sudah mendorong desa melewati ambang kerentanan Tinggi.`
        : `Desa dapat menoleransi kenaikan harga NPK hingga +${maxIncreasePct.toFixed(1)}% (Rp ${thresholdPrice.toLocaleString('id-ID')}/kg) sebelum IKD-SP melewati ambang Tinggi (${highThreshold.toFixed(2)}).`,
    sensitivity_curve,
  };
}
