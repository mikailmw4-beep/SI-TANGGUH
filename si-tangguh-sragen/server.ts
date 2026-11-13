import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import {
  calculateAHP,
  DEFAULT_PROVISIONAL_AHP_MATRIX,
  INDICATOR_META,
  INDICATOR_ORDER,
} from './src/engine/ahp';
import { computeBaselineBounds } from './src/engine/normalization';
import {
  CATEGORY_LABELS_ID,
  computeVillageIKDSP,
  DEFAULT_PROVISIONAL_THRESHOLDS,
} from './src/engine/ikdSp';
import { runMarketSimulation } from './src/engine/simulation';
import { computeFertilizerShockTolerance } from './src/engine/fertilizerTolerance';
import { solveInterventionKnapsack } from './src/engine/knapsack';
import { CSV_TEMPLATE_STRING, validateVillageCsv } from './src/engine/dataValidation';
import {
  DATA_PROVENANCE_RECORDS,
  DATASET_METADATA,
  GLOBAL_FERTILIZER_BENCHMARK,
  SRAGEN_DEMO_VILLAGES,
  SRAGEN_INTERVENTION_CATALOG,
} from './src/data/sragenSeed';
import {
  BoundaryPolicy,
  OptimizationRequest,
  SimulationParams,
  ThresholdConfig,
  VulnerabilityCategory,
} from './src/engine/types';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const BASELINE_AHP = calculateAHP(DEFAULT_PROVISIONAL_AHP_MATRIX);
const BASELINE_BOUNDS = computeBaselineBounds(SRAGEN_DEMO_VILLAGES);
const BASELINE_THRESHOLDS: ThresholdConfig = DEFAULT_PROVISIONAL_THRESHOLDS;

function computeBaselineVillages(thresholds: ThresholdConfig = BASELINE_THRESHOLDS) {
  return SRAGEN_DEMO_VILLAGES.map((rec) =>
    computeVillageIKDSP(rec, BASELINE_BOUNDS, BASELINE_AHP.weights, thresholds, 'clamp')
  );
}

// Privacy-conscious aggregate traffic counter (in-memory aggregate counts only; no personal data)
const aggregateTraffic = {
  total_page_views: 0,
  by_view: {} as Record<string, number>,
  started_at: new Date().toISOString(),
  note: 'Penghitung kunjungan agregat tanpa cookie, tanpa profil pengguna, dan tanpa data pribadi. Angka ini adalah hitungan permintaan sesi, bukan identifikasi individu terverifikasi.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // CORS configured for local development & configured APP_URL / FRONTEND_ORIGIN
  const allowedOrigins = new Set(
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      process.env.APP_URL,
      process.env.FRONTEND_ORIGIN,
    ].filter(Boolean) as string[]
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const api = express.Router();

  api.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SI-TANGGUH Analytical API',
      version: 'v1',
      data_status: DATASET_METADATA.data_status,
      timestamp: new Date().toISOString(),
    });
  });

  api.get('/overview', (_req, res) => {
    const villages = computeBaselineVillages();
    const complete = villages.filter(
      (v) => v.completeness_status === 'COMPLETE' && v.ikd_sp_score !== null
    );
    const incomplete = villages.filter((v) => v.completeness_status === 'INCOMPLETE');
    const avgIkdSp =
      complete.length > 0
        ? complete.reduce((acc, v) => acc + (v.ikd_sp_score ?? 0), 0) / complete.length
        : null;

    const distribution: Record<VulnerabilityCategory, number> = {
      LOW: 0,
      MODERATE: 0,
      HIGH: 0,
      VERY_HIGH: 0,
      INCOMPLETE: 0,
    };
    for (const v of villages) {
      distribution[v.vulnerability_category] += 1;
    }

    // Aggregate historical trend only from villages that actually have historical observations
    const yearMap: Record<number, { sum: number; count: number }> = {};
    for (const v of SRAGEN_DEMO_VILLAGES) {
      for (const h of v.historical_ikd_sp) {
        if (h.ikd_sp !== null) {
          if (!yearMap[h.year]) yearMap[h.year] = { sum: 0, count: 0 };
          yearMap[h.year].sum += h.ikd_sp;
          yearMap[h.year].count += 1;
        }
      }
    }
    if (avgIkdSp !== null) {
      yearMap[2025] = { sum: avgIkdSp * complete.length, count: complete.length };
    }
    const historicalTrend = Object.keys(yearMap)
      .map(Number)
      .sort((a, b) => a - b)
      .map((year) => ({
        year,
        avg_ikd_sp: Math.round((yearMap[year].sum / yearMap[year].count) * 1000) / 1000,
        observed_villages: yearMap[year].count,
      }));

    // Indicator average normalized scores across complete villages
    const indicatorAverages = INDICATOR_ORDER.map((key) => {
      const vals = complete
        .map((v) => v.normalized_indicators[key])
        .filter((x): x is number => x !== null);
      const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      return {
        key,
        name: INDICATOR_META[key].nameId,
        avg_normalized: Math.round(avg * 1000) / 1000,
        weight: Math.round(BASELINE_AHP.weights[key] * 1000) / 1000,
      };
    });

    const topVulnerable = [...complete]
      .sort((a, b) => (b.ikd_sp_score ?? 0) - (a.ikd_sp_score ?? 0))
      .slice(0, 8);

    const kecamatans = Array.from(new Set(villages.map((v) => v.kecamatan))).sort();

    res.json({
      metadata: DATASET_METADATA,
      kpis: {
        total_villages_in_dataset: villages.length,
        valid_ikd_sp_villages: complete.length,
        incomplete_villages: incomplete.length,
        average_ikd_sp: avgIkdSp !== null ? Math.round(avgIkdSp * 1000) / 1000 : null,
        high_vulnerability_count: distribution.HIGH,
        very_high_vulnerability_count: distribution.VERY_HIGH,
        latest_update_date: DATASET_METADATA.last_updated,
      },
      distribution,
      historical_trend: historicalTrend,
      global_fertilizer_benchmark: GLOBAL_FERTILIZER_BENCHMARK,
      indicator_averages: indicatorAverages,
      top_vulnerable_villages: topVulnerable,
      kecamatans,
      thresholds: BASELINE_THRESHOLDS,
      ahp: BASELINE_AHP,
    });
  });

  api.get('/villages', (req, res) => {
    const kecamatan = typeof req.query.kecamatan === 'string' ? req.query.kecamatan : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q.toLowerCase().trim() : undefined;

    let villages = computeBaselineVillages();
    if (kecamatan && kecamatan !== 'ALL') {
      villages = villages.filter((v) => v.kecamatan === kecamatan);
    }
    if (category && category !== 'ALL') {
      villages = villages.filter((v) => v.vulnerability_category === category);
    }
    if (search) {
      villages = villages.filter(
        (v) =>
          v.village_name.toLowerCase().includes(search) ||
          v.kecamatan.toLowerCase().includes(search) ||
          v.administrative_code.includes(search)
      );
    }

    res.json({
      data_status: DATASET_METADATA.data_status,
      count: villages.length,
      villages,
    });
  });

  api.get('/villages/:village_id', (req, res) => {
    const { village_id } = req.params;
    const raw = SRAGEN_DEMO_VILLAGES.find((v) => v.village_id === village_id);
    if (!raw) {
      res.status(404).json({ error: `Desa dengan ID "${village_id}" tidak ditemukan.` });
      return;
    }
    const village = computeVillageIKDSP(
      raw,
      BASELINE_BOUNDS,
      BASELINE_AHP.weights,
      BASELINE_THRESHOLDS,
      'clamp'
    );
    const shockTolerance = computeFertilizerShockTolerance(
      raw,
      BASELINE_BOUNDS,
      BASELINE_AHP.weights,
      BASELINE_THRESHOLDS
    );

    res.json({
      data_status: village.data_status,
      village,
      shock_tolerance: shockTolerance,
      ahp: BASELINE_AHP,
      bounds: BASELINE_BOUNDS,
      thresholds: BASELINE_THRESHOLDS,
    });
  });

  api.get('/spatial/vulnerability', (_req, res) => {
    const villages = computeBaselineVillages();
    res.json({
      geojson_available: DATASET_METADATA.geojson_available,
      geojson_notice: DATASET_METADATA.geojson_notice,
      data_status: DATASET_METADATA.data_status,
      thresholds: BASELINE_THRESHOLDS,
      bounds: BASELINE_BOUNDS,
      features: villages.map((v) => ({
        village_id: v.village_id,
        village_name: v.village_name,
        kecamatan: v.kecamatan,
        administrative_code: v.administrative_code,
        centroid: v.centroid,
        boundary_status: v.boundary_status,
        ikd_sp_score: v.ikd_sp_score,
        vulnerability_category: v.vulnerability_category,
        completeness_status: v.completeness_status,
        missing_indicators: v.missing_indicators,
        normalized_indicators: v.normalized_indicators,
        raw_indicators: v.raw_indicators,
        analytical_summary: v.analytical_summary,
      })),
    });
  });

  api.get('/shock-tolerance', (_req, res) => {
    const results = SRAGEN_DEMO_VILLAGES.map((rec) =>
      computeFertilizerShockTolerance(
        rec,
        BASELINE_BOUNDS,
        BASELINE_AHP.weights,
        BASELINE_THRESHOLDS
      )
    );
    res.json({
      data_status: DATASET_METADATA.data_status,
      high_threshold: BASELINE_THRESHOLDS.moderateMax,
      threshold_is_provisional: BASELINE_THRESHOLDS.isProvisional,
      results,
    });
  });

  api.get('/interventions', (_req, res) => {
    res.json({
      data_status: 'PROVISIONAL',
      catalog: SRAGEN_INTERVENTION_CATALOG,
    });
  });

  api.get('/data/status', (_req, res) => {
    const villages = computeBaselineVillages();
    const complete = villages.filter((v) => v.completeness_status === 'COMPLETE');
    const incomplete = villages.filter((v) => v.completeness_status === 'INCOMPLETE');
    const missingByIndicator: Record<string, number> = { AR: 0, FB: 0, AD: 0, SA: 0, EC: 0 };
    for (const v of incomplete) {
      for (const m of v.missing_indicators) {
        missingByIndicator[m] = (missingByIndicator[m] ?? 0) + 1;
      }
    }

    res.json({
      metadata: DATASET_METADATA,
      quality: {
        total_records: villages.length,
        complete_records: complete.length,
        incomplete_records: incomplete.length,
        missing_by_indicator: missingByIndicator,
        incomplete_villages: incomplete.map((v) => ({
          village_id: v.village_id,
          village_name: v.village_name,
          kecamatan: v.kecamatan,
          missing_indicators: v.missing_indicators,
        })),
        warnings: [
          'Dataset aktif berlabel SYNTHETIC / DEMO untuk demonstrasi sistem dan bukan data lapangan final.',
          'Batas poligon desa resmi (GeoJSON BIG/BPS) belum tersedia; visualisasi peta menggunakan titik centroid sintetik.',
          'Bobot AHP dan ambang kategori IKD-SP bersifat PROVISIONAL hingga divalidasi oleh pakar dan peneliti.',
        ],
      },
      provenance: DATA_PROVENANCE_RECORDS,
    });
  });

  api.get('/data/template.csv', (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="si_tangguh_village_template.csv"');
    res.send(CSV_TEMPLATE_STRING);
  });

  api.get('/methodology', (_req, res) => {
    res.json({
      indicators: INDICATOR_ORDER.map((key) => ({
        key,
        ...INDICATOR_META[key],
        baseline_bounds: BASELINE_BOUNDS[key],
        provisional_weight: BASELINE_AHP.weights[key],
      })),
      ahp: BASELINE_AHP,
      thresholds: BASELINE_THRESHOLDS,
      category_labels: CATEGORY_LABELS_ID,
      provenance: DATA_PROVENANCE_RECORDS,
      missing_data_policy: [
        'Nilai indikator yang hilang dipertahankan sebagai null.',
        'Tidak dilakukan imputasi angka nol ataupun rata-rata kecamatan.',
        'Tidak dilakukan renormalisasi bobot AHP secara diam-diam pada indikator tersisa.',
        'Desa dengan data kurang dari 5 indikator ditandai INCOMPLETE dan dikecualikan dari rata-rata agregat IKD-SP.',
      ],
    });
  });

  api.post('/ahp/evaluate', (req, res) => {
    try {
      const matrix = req.body?.matrix;
      const result = calculateAHP(matrix);
      res.json({
        temporary_sensitivity_only: true,
        baseline_weights_unchanged: true,
        result,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Matriks AHP tidak valid.',
      });
    }
  });

  api.post('/simulations/calculate', (req, res) => {
    const body = req.body ?? {};
    const npkPct = Number(body.npk_price_change_pct ?? 0);
    const commPct = Number(body.commodity_price_change_pct ?? 0);

    if (!Number.isFinite(npkPct) || npkPct < -90 || npkPct > 500) {
      res.status(400).json({
        error: 'Persentase perubahan harga NPK harus berada pada rentang -90% hingga +500%.',
      });
      return;
    }
    if (!Number.isFinite(commPct) || commPct < -90 || commPct > 500) {
      res.status(400).json({
        error: 'Persentase perubahan harga gabah harus berada pada rentang -90% hingga +500%.',
      });
      return;
    }

    const boundaryPolicy: BoundaryPolicy =
      body.boundary_policy === 'unclamped' ? 'unclamped' : 'clamp';

    const params: SimulationParams = {
      scenario_name:
        typeof body.scenario_name === 'string' && body.scenario_name.trim()
          ? body.scenario_name.trim().slice(0, 80)
          : 'Skenario Simulasi Pasar',
      npk_price_change_pct: npkPct,
      commodity_price_change_pct: commPct,
      npk_price_override_idr_kg:
        body.npk_price_override_idr_kg !== undefined && body.npk_price_override_idr_kg !== null
          ? Math.max(0, Number(body.npk_price_override_idr_kg))
          : null,
      commodity_price_override_idr_kg:
        body.commodity_price_override_idr_kg !== undefined &&
        body.commodity_price_override_idr_kg !== null
          ? Math.max(1, Number(body.commodity_price_override_idr_kg))
          : null,
      boundary_policy: boundaryPolicy,
    };

    const simulationResult = runMarketSimulation(
      SRAGEN_DEMO_VILLAGES,
      BASELINE_BOUNDS,
      BASELINE_AHP.weights,
      BASELINE_THRESHOLDS,
      params
    );

    res.json(simulationResult);
  });

  api.post('/optimization/run', (req, res) => {
    const body = req.body ?? {};
    const budget = Number(body.available_budget_idr);
    if (!Number.isFinite(budget) || budget < 0) {
      res.status(400).json({ error: 'Anggaran tersedia (available_budget_idr) harus >= 0.' });
      return;
    }

    const request: OptimizationRequest = {
      available_budget_idr: budget,
      budget_year: Number(body.budget_year ?? 2025),
      selected_categories: Array.isArray(body.selected_categories)
        ? body.selected_categories
        : undefined,
      enforce_kecamatan_equity: Boolean(body.enforce_kecamatan_equity ?? false),
      max_interventions_per_kecamatan: Math.max(
        1,
        Number(body.max_interventions_per_kecamatan ?? 1)
      ),
      allow_provisional_costs: body.allow_provisional_costs !== false,
    };

    const result = solveInterventionKnapsack(SRAGEN_INTERVENTION_CATALOG, request);
    res.json(result);
  });

  api.post('/data/validate', (req, res) => {
    const csvText = typeof req.body?.csv_text === 'string' ? req.body.csv_text : '';
    if (!csvText.trim()) {
      res.status(400).json({ error: 'Konten CSV tidak boleh kosong.' });
      return;
    }
    const validation = validateVillageCsv(csvText);
    res.json(validation);
  });

  api.post('/analytics/visit', (req, res) => {
    const view = typeof req.body?.view === 'string' ? req.body.view.slice(0, 40) : 'overview';
    aggregateTraffic.total_page_views += 1;
    aggregateTraffic.by_view[view] = (aggregateTraffic.by_view[view] ?? 0) + 1;
    res.json(aggregateTraffic);
  });

  api.get('/analytics/summary', (_req, res) => {
    res.json(aggregateTraffic);
  });

  app.use('/api/v1', api);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SI-TANGGUH server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SI-TANGGUH server:', err);
  process.exit(1);
});
