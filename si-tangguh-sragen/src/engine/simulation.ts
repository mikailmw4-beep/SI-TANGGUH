import { computeVillageIKDSP } from './ikdSp';
import {
  AHPWeights,
  BoundaryPolicy,
  NormalizationBounds,
  RawVillageRecord,
  SimulationParams,
  SimulationResponse,
  ThresholdConfig,
  VillageSimulationDelta,
  VulnerabilityCategory,
} from './types';

const CATEGORY_RANK: Record<VulnerabilityCategory, number> = {
  LOW: 0,
  MODERATE: 1,
  HIGH: 2,
  VERY_HIGH: 3,
  INCOMPLETE: -1,
};

function emptyDistribution(): Record<VulnerabilityCategory, number> {
  return {
    LOW: 0,
    MODERATE: 0,
    HIGH: 0,
    VERY_HIGH: 0,
    INCOMPLETE: 0,
  };
}

/**
 * Applies a temporary market shock scenario to a cloned village record.
 * Never mutates the official baseline record.
 * Under an explicit constant-quantity assumption:
 *   Pt = P0 * (1 + s)   [or explicit override price]
 *   BP_t = BP_0 * (Pt / P0)
 *   BT_t = (BT_0 - BP_0) + BP_t
 * Only AR (Keterjangkauan Pupuk) and FB (Beban Biaya Pupuk) respond to price changes.
 * AD, SA, and EC remain strictly unchanged.
 */
export function applyMarketScenarioToRecord(
  baseline: RawVillageRecord,
  params: SimulationParams
): RawVillageRecord {
  const cloned: RawVillageRecord = {
    ...baseline,
    centroid: [...baseline.centroid] as [number, number],
    historical_ikd_sp: [...baseline.historical_ikd_sp],
  };

  const baseNpk = baseline.npk_price_idr_kg;
  let newNpk = baseNpk;

  if (params.npk_price_override_idr_kg !== undefined && params.npk_price_override_idr_kg !== null) {
    if (baseNpk !== null) {
      newNpk = Math.max(0, params.npk_price_override_idr_kg);
    }
  } else if (baseNpk !== null) {
    newNpk = Math.max(0, baseNpk * (1 + params.npk_price_change_pct / 100));
  }

  cloned.npk_price_idr_kg = newNpk;

  const baseCommodity = baseline.commodity_price_idr_kg;
  let newCommodity = baseCommodity;
  if (
    params.commodity_price_override_idr_kg !== undefined &&
    params.commodity_price_override_idr_kg !== null
  ) {
    if (baseCommodity !== null) {
      newCommodity = Math.max(1, params.commodity_price_override_idr_kg);
    }
  } else if (baseCommodity !== null) {
    newCommodity = Math.max(1, baseCommodity * (1 + params.commodity_price_change_pct / 100));
  }
  cloned.commodity_price_idr_kg = newCommodity;

  // Update Fertilizer Cost Burden under explicit constant-quantity assumption
  if (
    baseNpk !== null &&
    baseNpk > 0 &&
    newNpk !== null &&
    baseline.fertilizer_cost_idr_ha !== null &&
    baseline.total_farming_cost_idr_ha !== null
  ) {
    const priceMultiplier = newNpk / baseNpk;
    const newBp = baseline.fertilizer_cost_idr_ha * priceMultiplier;
    const nonFertCost = Math.max(0, baseline.total_farming_cost_idr_ha - baseline.fertilizer_cost_idr_ha);
    cloned.fertilizer_cost_idr_ha = newBp;
    cloned.total_farming_cost_idr_ha = nonFertCost + newBp;
  }

  return cloned;
}

export function runMarketSimulation(
  baselineRecords: RawVillageRecord[],
  baselineBounds: NormalizationBounds,
  weights: AHPWeights,
  thresholds: ThresholdConfig,
  params: SimulationParams
): SimulationResponse {
  const boundaryPolicy: BoundaryPolicy = params.boundary_policy ?? 'clamp';

  const baselineComputed = baselineRecords.map((rec) =>
    computeVillageIKDSP(rec, baselineBounds, weights, thresholds, boundaryPolicy)
  );

  const simulatedRecords = baselineRecords.map((rec) => applyMarketScenarioToRecord(rec, params));
  const simulatedComputed = simulatedRecords.map((rec) =>
    computeVillageIKDSP(rec, baselineBounds, weights, thresholds, boundaryPolicy)
  );

  const baselineDist = emptyDistribution();
  const simulatedDist = emptyDistribution();
  const deltas: VillageSimulationDelta[] = [];

  let movedHigher = 0;
  let movedLower = 0;
  let unchanged = 0;
  let outOfRangeCount = 0;
  let baseSum = 0;
  let simSum = 0;
  let completeCount = 0;

  for (let i = 0; i < baselineComputed.length; i++) {
    const baseV = baselineComputed[i];
    const simV = simulatedComputed[i];

    baselineDist[baseV.vulnerability_category] += 1;
    simulatedDist[simV.vulnerability_category] += 1;

    const anyOutOfRange = Object.values(simV.out_of_baseline_range).some(Boolean);
    if (anyOutOfRange) {
      outOfRangeCount += 1;
    }

    let categoryShift: VillageSimulationDelta['category_shift'] = 'UNCHANGED';
    if (baseV.completeness_status === 'INCOMPLETE' || simV.completeness_status === 'INCOMPLETE') {
      categoryShift = 'INCOMPLETE';
    } else {
      completeCount += 1;
      baseSum += baseV.ikd_sp_score ?? 0;
      simSum += simV.ikd_sp_score ?? 0;

      const baseRank = CATEGORY_RANK[baseV.vulnerability_category];
      const simRank = CATEGORY_RANK[simV.vulnerability_category];
      if (simRank > baseRank) {
        categoryShift = 'HIGHER';
        movedHigher += 1;
      } else if (simRank < baseRank) {
        categoryShift = 'LOWER';
        movedLower += 1;
      } else {
        categoryShift = 'UNCHANGED';
        unchanged += 1;
      }
    }

    const deltaScore =
      baseV.ikd_sp_score !== null && simV.ikd_sp_score !== null
        ? simV.ikd_sp_score - baseV.ikd_sp_score
        : null;

    deltas.push({
      village_id: baseV.village_id,
      village_name: baseV.village_name,
      kecamatan: baseV.kecamatan,
      completeness_status: baseV.completeness_status,
      baseline_ikd_sp: baseV.ikd_sp_score,
      simulated_ikd_sp: simV.ikd_sp_score,
      delta_ikd_sp: deltaScore,
      baseline_category: baseV.vulnerability_category,
      simulated_category: simV.vulnerability_category,
      category_shift: categoryShift,
      baseline_ar: baseV.raw_indicators.AR,
      simulated_ar: simV.raw_indicators.AR,
      baseline_fb: baseV.raw_indicators.FB,
      simulated_fb: simV.raw_indicators.FB,
      out_of_range_flagged: anyOutOfRange,
    });
  }

  const baselineAvg = completeCount > 0 ? baseSum / completeCount : null;
  const simulatedAvg = completeCount > 0 ? simSum / completeCount : null;
  const deltaAvg =
    baselineAvg !== null && simulatedAvg !== null ? simulatedAvg - baselineAvg : null;

  const explanations: string[] = [];
  if (params.npk_price_change_pct !== 0 || params.npk_price_override_idr_kg) {
    explanations.push(
      `Perubahan harga efektif pupuk NPK (${params.npk_price_override_idr_kg ? `Rp ${params.npk_price_override_idr_kg.toLocaleString('id-ID')}/kg` : `${params.npk_price_change_pct > 0 ? '+' : ''}${params.npk_price_change_pct}%`}) memengaruhi indikator Keterjangkauan Pupuk (AR = HP/HK) serta Beban Biaya Pupuk (FB = BP/BT × 100%) dengan asumsi eksplisit dosis/kuantitas pemupukan tetap konstan.`
    );
  }
  if (params.commodity_price_change_pct !== 0 || params.commodity_price_override_idr_kg) {
    explanations.push(
      `Perubahan harga gabah kering panen (HK) memengaruhi rasio harga pupuk terhadap harga komoditas (AR = HP/HK). Kenaikan harga gabah membantu meredam rasio input-output petani.`
    );
  }
  explanations.push(
    'Indikator Ketergantungan Pertanian (AD), Keterbatasan Akses Pasokan (SA), dan Kapasitas Ekonomi (EC) dipertahankan tetap konstan karena tidak ada variabel skenario yang secara langsung mengubah struktur sosial-ekonomi atau jaringan jalan.'
  );
  if (outOfRangeCount > 0) {
    explanations.push(
      `Terdapat ${outOfRangeCount} desa yang nilai indikator simulasinya melampaui rentang min-max baseline. Kebijakan batas saat ini: ${boundaryPolicy === 'clamp' ? 'CLAMP [0, 1] (dibatasi pada rentang [0,1])' : 'UNCLAMPED (ekstrapolasi linier di luar [0,1])'}.`
    );
  }

  return {
    scenario_id: `SIM-${Date.now()}`,
    scenario_name: params.scenario_name ?? 'Skenario Simulasi Pasar',
    is_simulation: true,
    baseline_immutable: true,
    created_at: new Date().toISOString(),
    params,
    boundary_policy: boundaryPolicy,
    summary: {
      total_villages: baselineComputed.length,
      complete_villages: completeCount,
      incomplete_villages: baselineComputed.length - completeCount,
      baseline_avg_ikd_sp: baselineAvg,
      simulated_avg_ikd_sp: simulatedAvg,
      delta_avg_ikd_sp: deltaAvg,
      moved_higher_count: movedHigher,
      moved_lower_count: movedLower,
      unchanged_count: unchanged,
      out_of_range_villages_count: outOfRangeCount,
      baseline_distribution: baselineDist,
      simulated_distribution: simulatedDist,
    },
    explanations,
    villages: simulatedComputed,
    deltas,
  };
}
