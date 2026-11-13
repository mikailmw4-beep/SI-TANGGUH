import { INDICATOR_META, INDICATOR_ORDER } from './ahp';
import {
  BoundaryPolicy,
  IndicatorKey,
  IndicatorValues,
  NormalizationBounds,
  RawVillageRecord,
} from './types';

/**
 * Extracts the 5 raw IKD-SP indicators strictly from documented source fields.
 * Missing or invalid inputs remain null — never imputed.
 */
export function extractRawIndicators(record: RawVillageRecord): IndicatorValues {
  const AR =
    record.npk_price_idr_kg !== null &&
    record.commodity_price_idr_kg !== null &&
    record.commodity_price_idr_kg > 0
      ? record.npk_price_idr_kg / record.commodity_price_idr_kg
      : null;

  const FB =
    record.fertilizer_cost_idr_ha !== null &&
    record.total_farming_cost_idr_ha !== null &&
    record.total_farming_cost_idr_ha > 0
      ? (record.fertilizer_cost_idr_ha / record.total_farming_cost_idr_ha) * 100
      : null;

  const AD =
    record.agricultural_dependency_pct !== null &&
    Number.isFinite(record.agricultural_dependency_pct)
      ? record.agricultural_dependency_pct
      : null;

  const SA =
    record.supply_access_time_min !== null &&
    Number.isFinite(record.supply_access_time_min)
      ? record.supply_access_time_min
      : null;

  const EC =
    record.economic_capacity_score !== null &&
    Number.isFinite(record.economic_capacity_score)
      ? record.economic_capacity_score
      : null;

  return { AR, FB, AD, SA, EC };
}

/**
 * Computes fixed baseline min/max normalization bounds from baseline records.
 * These bounds remain fixed across what-if scenarios so comparisons remain valid.
 */
export function computeBaselineBounds(records: RawVillageRecord[]): NormalizationBounds {
  const buckets: Record<IndicatorKey, number[]> = {
    AR: [],
    FB: [],
    AD: [],
    SA: [],
    EC: [],
  };

  for (const rec of records) {
    const raw = extractRawIndicators(rec);
    for (const key of INDICATOR_ORDER) {
      const v = raw[key];
      if (v !== null && Number.isFinite(v)) {
        buckets[key].push(v);
      }
    }
  }

  const bounds = {} as NormalizationBounds;
  for (const key of INDICATOR_ORDER) {
    const arr = buckets[key];
    const min = arr.length > 0 ? Math.min(...arr) : 0;
    const max = arr.length > 0 ? Math.max(...arr) : 0;
    bounds[key] = {
      min,
      max,
      direction: INDICATOR_META[key].direction,
      unit: INDICATOR_META[key].unit,
      label: INDICATOR_META[key].nameId,
    };
  }
  return bounds;
}

export function normalizeSingleIndicator(
  value: number | null,
  min: number,
  max: number,
  direction: 'positive' | 'inverse',
  policy: BoundaryPolicy = 'clamp'
): { normalized: number | null; outOfRange: boolean } {
  if (value === null || !Number.isFinite(value)) {
    return { normalized: null, outOfRange: false };
  }

  if (Math.abs(max - min) < 1e-12) {
    return { normalized: 0, outOfRange: false };
  }

  const rawNorm =
    direction === 'positive'
      ? (value - min) / (max - min)
      : (max - value) / (max - min);

  const outOfRange = rawNorm < -1e-9 || rawNorm > 1 + 1e-9;

  if (policy === 'clamp') {
    return {
      normalized: Math.min(1, Math.max(0, rawNorm)),
      outOfRange,
    };
  }

  return { normalized: rawNorm, outOfRange };
}
