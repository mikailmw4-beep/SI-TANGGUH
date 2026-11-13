import { INDICATOR_META, INDICATOR_ORDER } from './ahp';
import { extractRawIndicators, normalizeSingleIndicator } from './normalization';
import {
  AHPWeights,
  BoundaryPolicy,
  IndicatorKey,
  IndicatorValues,
  NormalizationBounds,
  RawVillageRecord,
  ThresholdConfig,
  VillageComputedResult,
  VulnerabilityCategory,
} from './types';

export const DEFAULT_PROVISIONAL_THRESHOLDS: ThresholdConfig = {
  lowMax: 0.25,
  moderateMax: 0.5,
  highMax: 0.75,
  isProvisional: true,
  note: 'Ambang kategori bersifat PROVISIONAL (sementara) hingga divalidasi oleh peneliti dan pemangku kepentingan di Kabupaten Sragen.',
};

export const CATEGORY_LABELS_ID: Record<VulnerabilityCategory, string> = {
  LOW: 'Rendah',
  MODERATE: 'Sedang',
  HIGH: 'Tinggi',
  VERY_HIGH: 'Sangat Tinggi',
  INCOMPLETE: 'Data Tidak Lengkap',
};

export const CATEGORY_COLORS: Record<VulnerabilityCategory, string> = {
  LOW: '#36B37E',
  MODERATE: '#E4BD56',
  HIGH: '#F2A43A',
  VERY_HIGH: '#E45D5D',
  INCOMPLETE: '#64748B',
};

export function classifyIKDSP(
  score: number | null,
  thresholds: ThresholdConfig = DEFAULT_PROVISIONAL_THRESHOLDS
): VulnerabilityCategory {
  if (score === null || !Number.isFinite(score)) {
    return 'INCOMPLETE';
  }
  if (score < thresholds.lowMax) return 'LOW';
  if (score < thresholds.moderateMax) return 'MODERATE';
  if (score < thresholds.highMax) return 'HIGH';
  return 'VERY_HIGH';
}

function buildAnalyticalSummary(
  record: RawVillageRecord,
  normalized: IndicatorValues,
  weighted: IndicatorValues,
  ikdSp: number | null,
  category: VulnerabilityCategory,
  missing: IndicatorKey[]
): string {
  if (missing.length > 0 || ikdSp === null) {
    const missingNames = missing.map((k) => `${k} (${INDICATOR_META[k].nameId})`).join(', ');
    return `Desa ${record.village_name} berstatus INCOMPLETE karena data indikator ${missingNames} tidak tersedia (null). Sesuai kebijakan integritas data, nilai kosong tidak diimputasi dan skor komposit IKD-SP tidak dihitung.`;
  }

  const ranked = INDICATOR_ORDER.map((key) => ({
    key,
    name: INDICATOR_META[key].nameId,
    norm: normalized[key] ?? 0,
    contrib: weighted[key] ?? 0,
  })).sort((a, b) => b.contrib - a.contrib);

  const primary = ranked[0];
  const secondary = ranked[1];

  return `Desa ${record.village_name} (Kec. ${record.kecamatan}) mencatat IKD-SP sebesar ${ikdSp.toFixed(3)} (kategori ${CATEGORY_LABELS_ID[category]}). Pendorong utama kerentanan berasal dari ${primary.name} (${primary.key}, kontribusi ${primary.contrib.toFixed(3)}) dan ${secondary.name} (${secondary.key}, kontribusi ${secondary.contrib.toFixed(3)}).`;
}

export function computeVillageIKDSP(
  record: RawVillageRecord,
  bounds: NormalizationBounds,
  weights: AHPWeights,
  thresholds: ThresholdConfig = DEFAULT_PROVISIONAL_THRESHOLDS,
  boundaryPolicy: BoundaryPolicy = 'clamp'
): VillageComputedResult {
  const raw_indicators = extractRawIndicators(record);
  const normalized_indicators: IndicatorValues = {
    AR: null,
    FB: null,
    AD: null,
    SA: null,
    EC: null,
  };
  const weighted_contributions: IndicatorValues = {
    AR: null,
    FB: null,
    AD: null,
    SA: null,
    EC: null,
  };
  const out_of_baseline_range: Record<IndicatorKey, boolean> = {
    AR: false,
    FB: false,
    AD: false,
    SA: false,
    EC: false,
  };

  const missing_indicators: IndicatorKey[] = [];

  for (const key of INDICATOR_ORDER) {
    const rawVal = raw_indicators[key];
    if (rawVal === null) {
      missing_indicators.push(key);
      continue;
    }
    const { normalized, outOfRange } = normalizeSingleIndicator(
      rawVal,
      bounds[key].min,
      bounds[key].max,
      bounds[key].direction,
      boundaryPolicy
    );
    normalized_indicators[key] = normalized;
    out_of_baseline_range[key] = outOfRange;
    if (normalized !== null) {
      weighted_contributions[key] = normalized * weights[key];
    }
  }

  // Strict Missing Data Policy: never compute partial WLC or renormalize weights
  const completeness_status = missing_indicators.length === 0 ? 'COMPLETE' : 'INCOMPLETE';
  let ikd_sp_score: number | null = null;
  if (completeness_status === 'COMPLETE') {
    ikd_sp_score = INDICATOR_ORDER.reduce(
      (sum, key) => sum + (weighted_contributions[key] ?? 0),
      0
    );
  }

  const vulnerability_category = classifyIKDSP(ikd_sp_score, thresholds);

  return {
    village_id: record.village_id,
    village_name: record.village_name,
    kecamatan: record.kecamatan,
    administrative_code: record.administrative_code,
    data_year: record.data_year,
    centroid: record.centroid,
    boundary_status: record.boundary_status,
    data_status: completeness_status === 'INCOMPLETE' ? 'INCOMPLETE' : record.data_status,
    completeness_status,
    missing_indicators,
    npk_het_idr_kg: record.npk_het_idr_kg,
    effective_npk_price_idr_kg: record.npk_price_idr_kg,
    commodity_price_idr_kg: record.commodity_price_idr_kg,
    fertilizer_cost_idr_ha: record.fertilizer_cost_idr_ha,
    total_farming_cost_idr_ha: record.total_farming_cost_idr_ha,
    farmer_households: record.farmer_households,
    paddy_area_ha: record.paddy_area_ha,
    raw_indicators,
    normalized_indicators,
    weighted_contributions,
    out_of_baseline_range,
    ikd_sp_score,
    vulnerability_category,
    historical_ikd_sp: record.historical_ikd_sp,
    analytical_summary: buildAnalyticalSummary(
      record,
      normalized_indicators,
      weighted_contributions,
      ikd_sp_score,
      vulnerability_category,
      missing_indicators
    ),
  };
}
