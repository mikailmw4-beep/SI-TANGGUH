export type DataStatusLabel =
  | 'VERIFIED'
  | 'PROVISIONAL'
  | 'ESTIMATED'
  | 'SYNTHETIC / DEMO'
  | 'INCOMPLETE';

export type IndicatorKey = 'AR' | 'FB' | 'AD' | 'SA' | 'EC';

export type VulnerabilityCategory =
  | 'LOW'
  | 'MODERATE'
  | 'HIGH'
  | 'VERY_HIGH'
  | 'INCOMPLETE';

export type BoundaryPolicy = 'clamp' | 'unclamped';

export interface ThresholdConfig {
  lowMax: number;
  moderateMax: number;
  highMax: number;
  isProvisional: boolean;
  note: string;
}

export interface HistoricalObservation {
  year: number;
  ikd_sp: number | null;
  category: VulnerabilityCategory;
  npk_price_idr_kg: number | null;
  commodity_price_idr_kg: number | null;
}

export interface RawVillageRecord {
  village_id: string;
  village_name: string;
  kecamatan: string;
  administrative_code: string;
  data_year: number;
  centroid: [number, number]; // [lat, lng]
  boundary_status: 'OFFICIAL_GEOJSON' | 'CENTROID_SYNTHETIC_DEMO';
  npk_het_idr_kg: number; // Official regulated subsidized retail price (HET)
  npk_price_idr_kg: number | null; // Observed effective purchase price at farm gate
  commodity_price_idr_kg: number | null; // Gabah Kering Panen (GKP) price IDR/kg
  fertilizer_cost_idr_ha: number | null; // BP
  total_farming_cost_idr_ha: number | null; // BT
  agricultural_dependency_pct: number | null; // AD (%)
  supply_access_time_min: number | null; // SA (minutes via road network)
  economic_capacity_score: number | null; // EC (0-100 adaptive capacity index)
  farmer_households: number | null;
  paddy_area_ha: number | null;
  historical_ikd_sp: HistoricalObservation[];
  data_status: DataStatusLabel;
  missing_notes?: string;
}

export interface IndicatorBound {
  min: number;
  max: number;
  direction: 'positive' | 'inverse';
  unit: string;
  label: string;
}

export type NormalizationBounds = Record<IndicatorKey, IndicatorBound>;

export interface AHPWeights {
  AR: number;
  FB: number;
  AD: number;
  SA: number;
  EC: number;
}

export interface AHPResult {
  matrix: number[][];
  indicators: IndicatorKey[];
  weights: AHPWeights;
  lambdaMax: number;
  ci: number;
  ri: number;
  cr: number;
  isConsistent: boolean;
  isValidReciprocal: boolean;
  warnings: string[];
  modeLabel: DataStatusLabel;
}

export interface IndicatorValues {
  AR: number | null;
  FB: number | null;
  AD: number | null;
  SA: number | null;
  EC: number | null;
}

export interface VillageComputedResult {
  village_id: string;
  village_name: string;
  kecamatan: string;
  administrative_code: string;
  data_year: number;
  centroid: [number, number];
  boundary_status: 'OFFICIAL_GEOJSON' | 'CENTROID_SYNTHETIC_DEMO';
  data_status: DataStatusLabel;
  completeness_status: 'COMPLETE' | 'INCOMPLETE';
  missing_indicators: IndicatorKey[];
  npk_het_idr_kg: number;
  effective_npk_price_idr_kg: number | null;
  commodity_price_idr_kg: number | null;
  fertilizer_cost_idr_ha: number | null;
  total_farming_cost_idr_ha: number | null;
  farmer_households: number | null;
  paddy_area_ha: number | null;
  raw_indicators: IndicatorValues;
  normalized_indicators: IndicatorValues;
  weighted_contributions: IndicatorValues;
  out_of_baseline_range: Record<IndicatorKey, boolean>;
  ikd_sp_score: number | null;
  vulnerability_category: VulnerabilityCategory;
  historical_ikd_sp: HistoricalObservation[];
  analytical_summary: string;
}

export interface SimulationParams {
  scenario_name?: string;
  npk_price_change_pct: number;
  commodity_price_change_pct: number;
  npk_price_override_idr_kg?: number | null;
  commodity_price_override_idr_kg?: number | null;
  boundary_policy?: BoundaryPolicy;
}

export interface VillageSimulationDelta {
  village_id: string;
  village_name: string;
  kecamatan: string;
  completeness_status: 'COMPLETE' | 'INCOMPLETE';
  baseline_ikd_sp: number | null;
  simulated_ikd_sp: number | null;
  delta_ikd_sp: number | null;
  baseline_category: VulnerabilityCategory;
  simulated_category: VulnerabilityCategory;
  category_shift: 'HIGHER' | 'LOWER' | 'UNCHANGED' | 'INCOMPLETE';
  baseline_ar: number | null;
  simulated_ar: number | null;
  baseline_fb: number | null;
  simulated_fb: number | null;
  out_of_range_flagged: boolean;
}

export interface SimulationResponse {
  scenario_id: string;
  scenario_name: string;
  is_simulation: true;
  baseline_immutable: true;
  created_at: string;
  params: SimulationParams;
  boundary_policy: BoundaryPolicy;
  summary: {
    total_villages: number;
    complete_villages: number;
    incomplete_villages: number;
    baseline_avg_ikd_sp: number | null;
    simulated_avg_ikd_sp: number | null;
    delta_avg_ikd_sp: number | null;
    moved_higher_count: number;
    moved_lower_count: number;
    unchanged_count: number;
    out_of_range_villages_count: number;
    baseline_distribution: Record<VulnerabilityCategory, number>;
    simulated_distribution: Record<VulnerabilityCategory, number>;
  };
  explanations: string[];
  villages: VillageComputedResult[];
  deltas: VillageSimulationDelta[];
}

export type ShockToleranceStatus =
  | 'BELOW_THRESHOLD'
  | 'CRITICAL'
  | 'ALREADY_HIGH'
  | 'INSUFFICIENT_DATA'
  | 'THRESHOLD_NOT_REACHED';

export interface ShockSensitivityPoint {
  npk_increase_pct: number;
  npk_price_idr_kg: number | null;
  ikd_sp: number | null;
}

export interface ShockToleranceResult {
  village_id: string;
  village_name: string;
  kecamatan: string;
  baseline_ikd_sp: number | null;
  baseline_category: VulnerabilityCategory;
  baseline_npk_price_idr_kg: number | null;
  high_threshold: number;
  max_increase_pct: number | null;
  threshold_npk_price_idr_kg: number | null;
  resulting_ikd_sp: number | null;
  status: ShockToleranceStatus;
  explanation: string;
  sensitivity_curve: ShockSensitivityPoint[];
}

export type InterventionCategory =
  | 'Bantuan Input Produksi Pertanian'
  | 'Pengembangan Pupuk Organik'
  | 'Rehabilitasi Irigasi'
  | 'Infrastruktur Pompanisasi Pertanian'
  | 'Bantuan Alat Mesin Pertanian'
  | 'Fasilitasi Asuransi Pertanian'
  | 'Fasilitasi Pembiayaan Pertanian'
  | 'Penguatan Kelembagaan & Akses Distribusi';

export type CostVerificationStatus =
  | 'VERIFIED'
  | 'PROVISIONAL_REFERENCE'
  | 'MISSING';

export interface InterventionCatalogItem {
  intervention_id: string;
  intervention_name: string;
  category: InterventionCategory;
  target_village_id: string;
  target_village_name: string;
  kecamatan: string;
  unit: string;
  quantity_units: number;
  cost_per_unit_idr: number | null;
  total_cost_idr: number | null;
  expected_ikd_sp_reduction: number | null;
  expected_impact_score: number | null;
  estimated_beneficiary_farmers: number | null;
  budget_year: number;
  source_document: string;
  source_reference: string;
  cost_verification_status: CostVerificationStatus;
  impact_basis: 'PROVISIONAL_ESTIMATE' | 'OBSERVED_PROGRAM' | 'HYPOTHETICAL_SCENARIO' | 'MISSING';
  impact_assumption_note: string;
}

export interface OptimizationRequest {
  available_budget_idr: number;
  budget_year: number;
  selected_categories?: InterventionCategory[];
  enforce_kecamatan_equity: boolean;
  max_interventions_per_kecamatan: number;
  allow_provisional_costs: boolean;
}

export interface OptimizationExcludedItem {
  intervention: InterventionCatalogItem;
  reason_code:
    | 'MISSING_COST_OR_IMPACT'
    | 'UNVERIFIED_COST_EXCLUDED'
    | 'CATEGORY_FILTERED'
    | 'BUDGET_YEAR_MISMATCH'
    | 'EQUITY_CAP_REACHED'
    | 'NOT_OPTIMAL_IN_KNAPSACK';
  reason_detail: string;
}

export interface OptimizationResponse {
  solver_model: string;
  is_decision_support_only: true;
  request: OptimizationRequest;
  available_budget_idr: number;
  total_allocated_idr: number;
  remaining_budget_idr: number;
  budget_utilization_pct: number;
  total_expected_impact: number;
  covered_villages_count: number;
  estimated_total_farmers_reached: number;
  selected_interventions: InterventionCatalogItem[];
  excluded_interventions: OptimizationExcludedItem[];
  kecamatan_allocation: Array<{
    kecamatan: string;
    allocated_idr: number;
    interventions_count: number;
    total_impact: number;
  }>;
  disclaimer: string;
}

export interface CsvValidationIssue {
  row: number;
  village_id: string;
  field: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
}

export interface CsvValidationResult {
  valid: boolean;
  total_rows: number;
  complete_rows: number;
  incomplete_rows: number;
  error_count: number;
  warning_count: number;
  issues: CsvValidationIssue[];
  missing_value_summary: Record<string, number>;
}
