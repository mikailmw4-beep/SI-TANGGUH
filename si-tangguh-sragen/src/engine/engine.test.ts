import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAHP, DEFAULT_PROVISIONAL_AHP_MATRIX } from './ahp';
import { computeBaselineBounds, normalizeSingleIndicator } from './normalization';
import { computeVillageIKDSP, DEFAULT_PROVISIONAL_THRESHOLDS } from './ikdSp';
import { runMarketSimulation } from './simulation';
import { computeFertilizerShockTolerance } from './fertilizerTolerance';
import { solveInterventionKnapsack } from './knapsack';
import { validateVillageCsv, CSV_TEMPLATE_STRING } from './dataValidation';
import { SRAGEN_DEMO_VILLAGES, SRAGEN_INTERVENTION_CATALOG } from '../data/sragenSeed';

test('AHP calculates normalized weights summing to 1 and passes CR < 0.10 for provisional matrix', () => {
  const res = calculateAHP(DEFAULT_PROVISIONAL_AHP_MATRIX);
  const weightSum = Object.values(res.weights).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-6, `Expected sum 1, got ${weightSum}`);
  assert.equal(res.isConsistent, true);
  assert.ok(res.cr < 0.1, `Expected CR < 0.10, got ${res.cr}`);
});

test('AHP flags inconsistent matrix with CR >= 0.10', () => {
  const inconsistent = [
    [1, 9, 1 / 9, 1, 1],
    [1 / 9, 1, 9, 1, 1],
    [9, 1 / 9, 1, 1, 1],
    [1, 1, 1, 1, 5],
    [1, 1, 1, 1 / 5, 1],
  ];
  const res = calculateAHP(inconsistent);
  assert.equal(res.isConsistent, false);
  assert.ok(res.cr >= 0.1);
  assert.ok(res.warnings.length > 0);
});

test('Normalization handles positive, inverse, zero-division guard, null preservation, and out-of-range', () => {
  const pos = normalizeSingleIndicator(5, 0, 10, 'positive', 'clamp');
  assert.equal(pos.normalized, 0.5);
  assert.equal(pos.outOfRange, false);

  const inv = normalizeSingleIndicator(80, 20, 100, 'inverse', 'clamp');
  assert.equal(inv.normalized, 0.25);

  const constBounds = normalizeSingleIndicator(5, 5, 5, 'positive', 'clamp');
  assert.equal(constBounds.normalized, 0);

  const nullVal = normalizeSingleIndicator(null, 0, 10, 'positive', 'clamp');
  assert.equal(nullVal.normalized, null);

  const outClamp = normalizeSingleIndicator(15, 0, 10, 'positive', 'clamp');
  assert.equal(outClamp.normalized, 1);
  assert.equal(outClamp.outOfRange, true);

  const outUnclamped = normalizeSingleIndicator(15, 0, 10, 'positive', 'unclamped');
  assert.equal(outUnclamped.normalized, 1.5);
  assert.equal(outUnclamped.outOfRange, true);
});

test('WLC IKD-SP preserves INCOMPLETE records without imputation or weight renormalization', () => {
  const ahp = calculateAHP(DEFAULT_PROVISIONAL_AHP_MATRIX);
  const bounds = computeBaselineBounds(SRAGEN_DEMO_VILLAGES);
  const incompleteVillage = SRAGEN_DEMO_VILLAGES.find((v) => v.fertilizer_cost_idr_ha === null)!;
  const res = computeVillageIKDSP(incompleteVillage, bounds, ahp.weights, DEFAULT_PROVISIONAL_THRESHOLDS);
  assert.equal(res.completeness_status, 'INCOMPLETE');
  assert.equal(res.ikd_sp_score, null);
  assert.equal(res.vulnerability_category, 'INCOMPLETE');
  assert.ok(res.missing_indicators.includes('FB'));
});

test('Market Simulation updates AR and FB on NPK increase while keeping baseline immutable', () => {
  const ahp = calculateAHP(DEFAULT_PROVISIONAL_AHP_MATRIX);
  const bounds = computeBaselineBounds(SRAGEN_DEMO_VILLAGES);
  const snapshotBefore = JSON.stringify(SRAGEN_DEMO_VILLAGES);

  const sim = runMarketSimulation(
    SRAGEN_DEMO_VILLAGES,
    bounds,
    ahp.weights,
    DEFAULT_PROVISIONAL_THRESHOLDS,
    { npk_price_change_pct: 30, commodity_price_change_pct: 0, boundary_policy: 'clamp' }
  );

  assert.equal(JSON.stringify(SRAGEN_DEMO_VILLAGES), snapshotBefore, 'Baseline must remain immutable');
  assert.ok(sim.summary.simulated_avg_ikd_sp! > sim.summary.baseline_avg_ikd_sp!);
  assert.equal(sim.summary.incomplete_villages, 2);

  // Price decrease lowers vulnerability
  const simDown = runMarketSimulation(
    SRAGEN_DEMO_VILLAGES,
    bounds,
    ahp.weights,
    DEFAULT_PROVISIONAL_THRESHOLDS,
    { npk_price_change_pct: -20, commodity_price_change_pct: 10, boundary_policy: 'clamp' }
  );
  assert.ok(simDown.summary.simulated_avg_ikd_sp! < simDown.summary.baseline_avg_ikd_sp!);
});

test('Fertilizer Shock Tolerance detects ALREADY_HIGH, INSUFFICIENT_DATA, and threshold crossing', () => {
  const ahp = calculateAHP(DEFAULT_PROVISIONAL_AHP_MATRIX);
  const bounds = computeBaselineBounds(SRAGEN_DEMO_VILLAGES);

  const banyurip = SRAGEN_DEMO_VILLAGES.find((v) => v.village_id === 'SRG-JNR-01')!;
  const tolHigh = computeFertilizerShockTolerance(banyurip, bounds, ahp.weights, DEFAULT_PROVISIONAL_THRESHOLDS);
  assert.equal(tolHigh.status, 'ALREADY_HIGH');

  const incomplete = SRAGEN_DEMO_VILLAGES.find((v) => v.village_id === 'SRG-JNR-02')!;
  const tolInc = computeFertilizerShockTolerance(incomplete, bounds, ahp.weights, DEFAULT_PROVISIONAL_THRESHOLDS);
  assert.equal(tolInc.status, 'INSUFFICIENT_DATA');
  assert.equal(tolInc.max_increase_pct, null);

  const tunggul = SRAGEN_DEMO_VILLAGES.find((v) => v.village_id === 'SRG-GND-01')!;
  const tolCross = computeFertilizerShockTolerance(tunggul, bounds, ahp.weights, DEFAULT_PROVISIONAL_THRESHOLDS);
  assert.ok(tolCross.status === 'BELOW_THRESHOLD' || tolCross.status === 'CRITICAL' || tolCross.status === 'THRESHOLD_NOT_REACHED');
});

test('0-1 Knapsack respects budget, excludes MISSING cost items, and enforces equity cap', () => {
  const res = solveInterventionKnapsack(SRAGEN_INTERVENTION_CATALOG, {
    available_budget_idr: 600000000,
    budget_year: 2025,
    enforce_kecamatan_equity: true,
    max_interventions_per_kecamatan: 1,
    allow_provisional_costs: true,
  });

  assert.ok(res.total_allocated_idr <= 600000000);
  const missingItemExcluded = res.excluded_interventions.find(
    (e) => e.intervention.intervention_id === 'INT-11'
  );
  assert.equal(missingItemExcluded?.reason_code, 'MISSING_COST_OR_IMPACT');

  const kecCounts: Record<string, number> = {};
  for (const s of res.selected_interventions) {
    kecCounts[s.kecamatan] = (kecCounts[s.kecamatan] ?? 0) + 1;
    assert.ok(kecCounts[s.kecamatan] <= 1);
  }
});

test('CSV validation checks missing values without imputing and catches errors', () => {
  const validRes = validateVillageCsv(CSV_TEMPLATE_STRING);
  assert.equal(validRes.valid, true);
  assert.equal(validRes.complete_rows, 1);
  assert.equal(validRes.incomplete_rows, 1);
  assert.equal(validRes.missing_value_summary.fertilizer_cost_idr_ha, 1);

  const badCsv = `village_id,village_name,kecamatan,administrative_code,data_year,npk_price_idr_kg,commodity_price_idr_kg,fertilizer_cost_idr_ha,total_farming_cost_idr_ha,agricultural_dependency_pct,supply_access_time_min,economic_capacity_score
SRG-001,Masaran,Masaran,3314042001,2025,2250,6200,5000000,3000000,120,11.2,61.0`;
  const badRes = validateVillageCsv(badCsv);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.error_count >= 2);
});
