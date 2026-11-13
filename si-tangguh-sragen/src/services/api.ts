import {
  AHPResult,
  CsvValidationResult,
  InterventionCatalogItem,
  OptimizationRequest,
  OptimizationResponse,
  ShockToleranceResult,
  SimulationParams,
  SimulationResponse,
  ThresholdConfig,
  VillageComputedResult,
  VulnerabilityCategory,
} from '../engine/types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '') + '/api/v1';

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Permintaan gagal (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface OverviewResponse {
  metadata: {
    dataset_version: string;
    last_updated: string;
    data_status: string;
    geojson_available: boolean;
    geojson_notice: string;
    official_npk_het_idr_kg: number;
    sragen_total_official_villages: number;
    sragen_total_kecamatan: number;
  };
  kpis: {
    total_villages_in_dataset: number;
    valid_ikd_sp_villages: number;
    incomplete_villages: number;
    average_ikd_sp: number | null;
    high_vulnerability_count: number;
    very_high_vulnerability_count: number;
    latest_update_date: string;
  };
  distribution: Record<VulnerabilityCategory, number>;
  historical_trend: Array<{ year: number; avg_ikd_sp: number; observed_villages: number }>;
  global_fertilizer_benchmark: Array<{
    period: string;
    n_index: number;
    npk_index: number;
    p_index: number;
    k_index: number;
  }>;
  indicator_averages: Array<{
    key: string;
    name: string;
    avg_normalized: number;
    weight: number;
  }>;
  top_vulnerable_villages: VillageComputedResult[];
  kecamatans: string[];
  thresholds: ThresholdConfig;
  ahp: AHPResult;
}

export interface SpatialResponse {
  geojson_available: boolean;
  geojson_notice: string;
  data_status: string;
  thresholds: ThresholdConfig;
  features: Array<{
    village_id: string;
    village_name: string;
    kecamatan: string;
    administrative_code: string;
    centroid: [number, number];
    boundary_status: string;
    ikd_sp_score: number | null;
    vulnerability_category: VulnerabilityCategory;
    completeness_status: 'COMPLETE' | 'INCOMPLETE';
    missing_indicators: string[];
    normalized_indicators: Record<string, number | null>;
    raw_indicators: Record<string, number | null>;
    analytical_summary: string;
  }>;
}

export interface DataStatusResponse {
  metadata: OverviewResponse['metadata'];
  quality: {
    total_records: number;
    complete_records: number;
    incomplete_records: number;
    missing_by_indicator: Record<string, number>;
    incomplete_villages: Array<{
      village_id: string;
      village_name: string;
      kecamatan: string;
      missing_indicators: string[];
    }>;
    warnings: string[];
  };
  provenance: Array<{
    id: string;
    category: string;
    institution: string;
    dataset_name: string;
    observation_year: string;
    update_date: string;
    variables_used: string;
    transformation_method: string;
    reference_link: string;
    validation_status: string;
  }>;
}

export const apiClient = {
  getOverview: () => fetchJson<OverviewResponse>('/overview'),
  getVillages: (params?: { kecamatan?: string; category?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.kecamatan) sp.set('kecamatan', params.kecamatan);
    if (params?.category) sp.set('category', params.category);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return fetchJson<{ data_status: string; count: number; villages: VillageComputedResult[] }>(
      `/villages${qs ? `?${qs}` : ''}`
    );
  },
  getVillageDetail: (id: string) =>
    fetchJson<{
      data_status: string;
      village: VillageComputedResult;
      shock_tolerance: ShockToleranceResult;
      ahp: AHPResult;
      thresholds: ThresholdConfig;
    }>(`/villages/${encodeURIComponent(id)}`),
  getSpatial: () => fetchJson<SpatialResponse>('/spatial/vulnerability'),
  getShockTolerance: () =>
    fetchJson<{
      data_status: string;
      high_threshold: number;
      threshold_is_provisional: boolean;
      results: ShockToleranceResult[];
    }>('/shock-tolerance'),
  getInterventions: () =>
    fetchJson<{ data_status: string; catalog: InterventionCatalogItem[] }>('/interventions'),
  getDataStatus: () => fetchJson<DataStatusResponse>('/data/status'),
  getMethodology: () => fetchJson<any>('/methodology'),
  evaluateAhp: (matrix: number[][]) =>
    fetchJson<{ temporary_sensitivity_only: boolean; result: AHPResult }>('/ahp/evaluate', {
      method: 'POST',
      body: JSON.stringify({ matrix }),
    }),
  runSimulation: (params: SimulationParams) =>
    fetchJson<SimulationResponse>('/simulations/calculate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  runOptimization: (request: OptimizationRequest) =>
    fetchJson<OptimizationResponse>('/optimization/run', {
      method: 'POST',
      body: JSON.stringify(request),
    }),
  validateCsv: (csv_text: string) =>
    fetchJson<CsvValidationResult>('/data/validate', {
      method: 'POST',
      body: JSON.stringify({ csv_text }),
    }),
  recordVisit: (view: string) =>
    fetchJson<{ total_page_views: number; by_view: Record<string, number>; note: string }>(
      '/analytics/visit',
      {
        method: 'POST',
        body: JSON.stringify({ view }),
      }
    ),
  getTrafficSummary: () =>
    fetchJson<{ total_page_views: number; by_view: Record<string, number>; note: string }>(
      '/analytics/summary'
    ),
};
