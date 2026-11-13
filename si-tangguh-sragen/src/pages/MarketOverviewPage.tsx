import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Flame, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { OverviewResponse } from '../services/api';
import {
  SimulationParams,
  SimulationResponse,
  VillageComputedResult,
  VulnerabilityCategory,
} from '../engine/types';
import { CATEGORY_COLORS, CATEGORY_LABELS_ID } from '../engine/ikdSp';
import { SragenMap } from '../components/SragenMap';
import { CategoryBadge, DataStatusTag, formatIdr, formatScore } from '../components/StatusLabel';

interface MarketOverviewPageProps {
  overview: OverviewResponse;
  baselineVillages: VillageComputedResult[];
  activeSimulation: SimulationResponse | null;
  onRunSimulation: (params: SimulationParams) => Promise<void>;
  onResetSimulation: () => void;
  onOpenVillage: (villageId: string) => void;
  simLoading: boolean;
}

export const MarketOverviewPage: React.FC<MarketOverviewPageProps> = ({
  overview,
  baselineVillages,
  activeSimulation,
  onRunSimulation,
  onResetSimulation,
  onOpenVillage,
  simLoading,
}) => {
  const [kecamatanFilter, setKecamatanFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [showHeatmap, setShowHeatmap] = useState<boolean>(false);
  const [selectedVillageId, setSelectedVillageId] = useState<string | null>(
    baselineVillages[0]?.village_id ?? null
  );
  const [quickNpkPct, setQuickNpkPct] = useState<number>(
    activeSimulation?.params.npk_price_change_pct ?? 20
  );
  const [quickGabahPct, setQuickGabahPct] = useState<number>(
    activeSimulation?.params.commodity_price_change_pct ?? 0
  );

  const displayedVillages = activeSimulation ? activeSimulation.villages : baselineVillages;

  const filteredVillages = useMemo(() => {
    return displayedVillages.filter((v) => {
      if (kecamatanFilter !== 'ALL' && v.kecamatan !== kecamatanFilter) return false;
      if (categoryFilter !== 'ALL' && v.vulnerability_category !== categoryFilter) return false;
      return true;
    });
  }, [displayedVillages, kecamatanFilter, categoryFilter]);

  const selectedVillage = useMemo(
    () =>
      displayedVillages.find((v) => v.village_id === selectedVillageId) ??
      filteredVillages[0] ??
      null,
    [displayedVillages, filteredVillages, selectedVillageId]
  );

  const kpis = useMemo(() => {
    if (!activeSimulation) return overview.kpis;
    return {
      total_villages_in_dataset: activeSimulation.summary.total_villages,
      valid_ikd_sp_villages: activeSimulation.summary.complete_villages,
      incomplete_villages: activeSimulation.summary.incomplete_villages,
      average_ikd_sp: activeSimulation.summary.simulated_avg_ikd_sp,
      high_vulnerability_count: activeSimulation.summary.simulated_distribution.HIGH,
      very_high_vulnerability_count: activeSimulation.summary.simulated_distribution.VERY_HIGH,
      latest_update_date: overview.kpis.latest_update_date,
    };
  }, [activeSimulation, overview.kpis]);

  const distributionData = useMemo(() => {
    const dist = activeSimulation
      ? activeSimulation.summary.simulated_distribution
      : overview.distribution;
    const keys: VulnerabilityCategory[] = ['LOW', 'MODERATE', 'HIGH', 'VERY_HIGH', 'INCOMPLETE'];
    return keys.map((k) => ({
      category: CATEGORY_LABELS_ID[k],
      key: k,
      jumlah: dist[k] ?? 0,
      color: CATEGORY_COLORS[k],
    }));
  }, [activeSimulation, overview.distribution]);

  const topVulnerable = useMemo(() => {
    return [...displayedVillages]
      .filter((v) => v.completeness_status === 'COMPLETE' && v.ikd_sp_score !== null)
      .sort((a, b) => (b.ikd_sp_score ?? 0) - (a.ikd_sp_score ?? 0))
      .slice(0, 8);
  }, [displayedVillages]);

  return (
    <div className="space-y-6">
      {/* Page Header & Data Integrity Notice */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#91A1B3] mb-1">
            <span>Kabupaten Sragen, Jawa Tengah</span>
            <span aria-hidden="true">·</span>
            <span>Unit Analisis: Desa</span>
            <span aria-hidden="true">·</span>
            <DataStatusTag status="SYNTHETIC / DEMO" />
            <DataStatusTag status="PROVISIONAL" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5] tracking-tight">
            Market Overview — Ketangguhan Sektor Pertanian Sragen
          </h1>
          <p className="text-sm text-[#91A1B3] mt-1 max-w-3xl">
            Pemantauan tingkat kerentanan ekonomi desa (IKD-SP) terhadap guncangan harga pupuk NPK
            bersubsidi dan perubahan harga gabah. Nilai dihitung dari dataset demo aktif.
          </p>
        </div>
        <div className="text-xs text-[#91A1B3] font-mono shrink-0">
          Pembaruan dataset: <span className="text-[#E8EEF5]">{kpis.latest_update_date}</span>
        </div>
      </div>

      {/* Top KPI Grid (computed strictly from dataset) */}
      <section aria-label="Ringkasan KPI Kerentanan" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">Total Desa di Dataset</div>
          <div className="font-mono text-2xl font-bold text-[#E8EEF5] mt-1">
            {kpis.total_villages_in_dataset}
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">
            Mewakili {overview.kecamatans.length} kecamatan
          </div>
        </div>

        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">IKD-SP Valid (Lengkap)</div>
          <div className="font-mono text-2xl font-bold text-[#37BFD4] mt-1">
            {kpis.valid_ikd_sp_villages}
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">
            {kpis.incomplete_villages} desa INCOMPLETE (dikecualikan)
          </div>
        </div>

        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">Rata-Rata IKD-SP</div>
          <div className="font-mono text-2xl font-bold text-[#E8EEF5] mt-1">
            {formatScore(kpis.average_ikd_sp)}
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">
            {activeSimulation ? (
              <span className="text-[#F2A43A] font-mono">
                Δ {(activeSimulation.summary.delta_avg_ikd_sp ?? 0) >= 0 ? '+' : ''}
                {formatScore(activeSimulation.summary.delta_avg_ikd_sp)} vs baseline
              </span>
            ) : (
              'Skala 0.000 – 1.000'
            )}
          </div>
        </div>

        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">Kerentanan Tinggi</div>
          <div className="font-mono text-2xl font-bold text-[#F2A43A] mt-1">
            {kpis.high_vulnerability_count}
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">Ambang provisional 0.50–0.75</div>
        </div>

        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">Sangat Tinggi</div>
          <div className="font-mono text-2xl font-bold text-[#E45D5D] mt-1">
            {kpis.very_high_vulnerability_count}
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">Ambang provisional ≥ 0.75</div>
        </div>

        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="text-xs text-[#91A1B3]">HET NPK Acuan</div>
          <div className="font-mono text-xl font-bold text-[#E8EEF5] mt-1">
            {formatIdr(overview.metadata.official_npk_het_idr_kg)}
            <span className="text-xs font-normal text-[#91A1B3]">/kg</span>
          </div>
          <div className="text-[11px] text-[#91A1B3] mt-1">vs harga efektif desa</div>
        </div>
      </section>

      {/* Main Spatial Section: Map + Selected Village Intelligence Panel */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 bg-[#162232] border border-[#263548] rounded p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
                Peta Kerentanan Spasial Desa (IKD-SP)
              </h2>
              <p className="text-xs text-[#91A1B3]">
                Klik titik desa pada peta untuk melihat rincian indikator dan profil kerentanan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="overview-kec-filter">
                Filter Kecamatan
              </label>
              <select
                id="overview-kec-filter"
                value={kecamatanFilter}
                onChange={(e) => setKecamatanFilter(e.target.value)}
                className="bg-[#111A27] border border-[#263548] rounded px-2.5 py-1.5 text-xs text-[#E8EEF5]"
              >
                <option value="ALL">Semua Kecamatan ({overview.kecamatans.length})</option>
                {overview.kecamatans.map((k) => (
                  <option key={k} value={k}>
                    Kec. {k}
                  </option>
                ))}
              </select>

              <label className="sr-only" htmlFor="overview-cat-filter">
                Filter Kategori Kerentanan
              </label>
              <select
                id="overview-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-[#111A27] border border-[#263548] rounded px-2.5 py-1.5 text-xs text-[#E8EEF5]"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="VERY_HIGH">Sangat Tinggi</option>
                <option value="HIGH">Tinggi</option>
                <option value="MODERATE">Sedang</option>
                <option value="LOW">Rendah</option>
                <option value="INCOMPLETE">Data Tidak Lengkap</option>
              </select>

              <button
                type="button"
                onClick={() => setShowHeatmap((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
                  showHeatmap
                    ? 'bg-[#F2A43A]/20 text-[#F2A43A] border-[#F2A43A]/50'
                    : 'bg-[#111A27] text-[#91A1B3] border-[#263548] hover:text-[#E8EEF5]'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Heatmap</span>
              </button>
            </div>
          </div>

          <SragenMap
            features={filteredVillages}
            layerMode="IKD_SP"
            showHeatmap={showHeatmap}
            selectedVillageId={selectedVillageId}
            onSelectVillage={(id) => setSelectedVillageId(id)}
            heightClass="h-[420px]"
            isSimulationView={Boolean(activeSimulation)}
          />
        </div>

        {/* Right Village Summary Panel */}
        <div className="xl:col-span-4 bg-[#162232] border border-[#263548] rounded p-4 flex flex-col justify-between">
          {selectedVillage ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#263548] pb-3">
                <div>
                  <div className="text-xs font-mono text-[#37BFD4]">
                    {selectedVillage.administrative_code}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#E8EEF5]">
                    {selectedVillage.village_name}
                  </h3>
                  <div className="text-xs text-[#91A1B3]">Kecamatan {selectedVillage.kecamatan}</div>
                </div>
                <CategoryBadge category={selectedVillage.vulnerability_category} />
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#111A27] border border-[#263548] rounded p-3">
                <div>
                  <div className="text-[11px] text-[#91A1B3]">Skor IKD-SP</div>
                  <div className="font-mono text-2xl font-bold text-[#E8EEF5]">
                    {selectedVillage.ikd_sp_score !== null
                      ? selectedVillage.ikd_sp_score.toFixed(3)
                      : 'INCOMPLETE'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#91A1B3]">Harga Efektif NPK</div>
                  <div className="font-mono text-base font-semibold text-[#F2A43A] mt-1">
                    {formatIdr(selectedVillage.effective_npk_price_idr_kg)}/kg
                  </div>
                  <div className="text-[11px] text-[#91A1B3]">
                    HET acuan: {formatIdr(selectedVillage.npk_het_idr_kg)}/kg
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#E8EEF5]">
                  Nilai Ternormalisasi 5 Indikator (0–1)
                </div>
                {(['AR', 'FB', 'AD', 'SA', 'EC'] as const).map((key) => {
                  const val = selectedVillage.normalized_indicators[key];
                  const pct = val !== null ? Math.min(100, Math.max(0, val * 100)) : 0;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#91A1B3] font-mono">{key}</span>
                        <span className="font-mono text-[#E8EEF5]">
                          {val !== null ? val.toFixed(3) : 'null (kosong)'}
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#111A27] rounded overflow-hidden">
                        <div
                          className="h-full rounded transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              val === null ? '#64748B' : val >= 0.75 ? '#E45D5D' : val >= 0.5 ? '#F2A43A' : '#37BFD4',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#91A1B3] leading-relaxed bg-[#111A27] border border-[#263548] rounded p-3">
                {selectedVillage.analytical_summary}
              </p>

              <button
                type="button"
                onClick={() => onOpenVillage(selectedVillage.village_id)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded text-xs font-semibold bg-[#1B2939] text-[#37BFD4] border border-[#37BFD4]/40 hover:bg-[#37BFD4]/15 transition-colors"
              >
                <span>Buka Profil Village Intelligence</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="text-sm text-[#91A1B3] py-12 text-center">
              Tidak ada desa yang cocok dengan filter saat ini.
            </div>
          )}
        </div>
      </section>

      {/* Integrated Quick Market Simulation Bar */}
      <section className="bg-[#162232] border border-[#263548] rounded p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#F2A43A]" />
              <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
                Simulasi Pasar Cepat (Terpisah dari Baseline Resmi)
              </h2>
            </div>
            <p className="text-xs text-[#91A1B3]">
              Uji dampak kenaikan harga NPK dan perubahan harga gabah langsung pada peta & KPI di atas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="w-48">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#91A1B3]">Kenaikan NPK</span>
                <span className="font-mono text-[#F2A43A]">
                  {quickNpkPct > 0 ? `+${quickNpkPct}%` : `${quickNpkPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={100}
                step={5}
                value={quickNpkPct}
                onChange={(e) => setQuickNpkPct(Number(e.target.value))}
                aria-label="Persentase perubahan harga NPK cepat"
                className="w-full si-slider"
              />
            </div>

            <div className="w-48">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#91A1B3]">Perubahan Gabah</span>
                <span className="font-mono text-[#37BFD4]">
                  {quickGabahPct > 0 ? `+${quickGabahPct}%` : `${quickGabahPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={50}
                step={5}
                value={quickGabahPct}
                onChange={(e) => setQuickGabahPct(Number(e.target.value))}
                aria-label="Persentase perubahan harga gabah cepat"
                className="w-full si-slider"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={simLoading}
                onClick={() =>
                  onRunSimulation({
                    scenario_name: `Simulasi Cepat (NPK ${quickNpkPct >= 0 ? '+' : ''}${quickNpkPct}%, Gabah ${quickGabahPct >= 0 ? '+' : ''}${quickGabahPct}%)`,
                    npk_price_change_pct: quickNpkPct,
                    commodity_price_change_pct: quickGabahPct,
                    boundary_policy: 'clamp',
                  })
                }
                className="px-4 py-2 rounded text-xs font-semibold bg-[#F2A43A] text-[#0B111B] hover:bg-[#f5b459] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {simLoading ? 'Menghitung...' : 'Hitung Simulasi'}
              </button>
              {activeSimulation && (
                <button
                  type="button"
                  onClick={onResetSimulation}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded text-xs font-medium bg-[#111A27] text-[#E8EEF5] border border-[#263548] hover:bg-[#1B2939]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Analytical Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Historical IKD-SP Line Chart */}
        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Tren Historis Rata-Rata IKD-SP (Observasi Tersedia)
              </h3>
              <p className="text-xs text-[#91A1B3]">
                Hanya menampilkan tahun dengan catatan historis aktual pada dataset demo.
              </p>
            </div>
            <DataStatusTag status="SYNTHETIC / DEMO" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overview.historical_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                <XAxis dataKey="year" stroke="#91A1B3" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 1]} stroke="#91A1B3" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A27',
                    borderColor: '#263548',
                    color: '#E8EEF5',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="avg_ikd_sp"
                  name="Rata-rata IKD-SP"
                  stroke="#37BFD4"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#37BFD4' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribution of Vulnerability Categories */}
        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Distribusi Kategori Kerentanan Desa
              </h3>
              <p className="text-xs text-[#91A1B3]">
                Ambang batas kategori bersifat provisional (0.25 / 0.50 / 0.75).
              </p>
            </div>
            <DataStatusTag status="PROVISIONAL" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                <XAxis dataKey="category" stroke="#91A1B3" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} stroke="#91A1B3" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A27',
                    borderColor: '#263548',
                    color: '#E8EEF5',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="jumlah" name="Jumlah Desa" radius={[3, 3, 0, 0]}>
                  {distributionData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Comparison of 5 Vulnerability Indicators */}
        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="mb-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Perbandingan 5 Indikator IKD-SP (Rata-Rata Ternormalisasi & Bobot AHP)
            </h3>
            <p className="text-xs text-[#91A1B3]">
              Seluruh indikator memiliki arah seragam: nilai lebih tinggi berarti lebih rentan.
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.indicator_averages} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                <XAxis type="number" domain={[0, 1]} stroke="#91A1B3" tick={{ fontSize: 12 }} />
                <YAxis dataKey="key" type="category" stroke="#E8EEF5" tick={{ fontSize: 12 }} width={40} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A27',
                    borderColor: '#263548',
                    color: '#E8EEF5',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="avg_normalized" name="Rata-rata Skor (0–1)" fill="#37BFD4" />
                <Bar dataKey="weight" name="Bobot AHP (Provisional)" fill="#F2A43A" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Global Fertilizer Price Dynamics Context (Lampiran 1 from Proposal) */}
        <div className="bg-[#162232] border border-[#263548] rounded p-4">
          <div className="mb-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Konteks Global: Indeks Harga Pupuk Internasional (2019 = 100)
            </h3>
            <p className="text-xs text-[#91A1B3]">
              Referensi literatur proposal (Vos et al., 2025 / Lampiran 1): lonjakan 2021–2022 &
              keseimbangan baru 2024.
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overview.global_fertilizer_benchmark}>
                <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                <XAxis dataKey="period" stroke="#91A1B3" tick={{ fontSize: 11 }} />
                <YAxis stroke="#91A1B3" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A27',
                    borderColor: '#263548',
                    color: '#E8EEF5',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="n_index" name="Nitrogen (N)" stroke="#E45D5D" strokeWidth={2} />
                <Line type="monotone" dataKey="npk_index" name="Indeks NPK" stroke="#F2A43A" strokeWidth={2} />
                <Line type="monotone" dataKey="p_index" name="Fosfat (P)" stroke="#E4BD56" strokeWidth={1.8} />
                <Line type="monotone" dataKey="k_index" name="Kalium (K)" stroke="#37BFD4" strokeWidth={1.8} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Ranking of Most Vulnerable Villages */}
      <section className="bg-[#162232] border border-[#263548] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-[#263548] flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Peringkat Desa dengan Kerentanan Tertinggi
            </h3>
            <p className="text-xs text-[#91A1B3]">
              Hanya menyertakan desa berstatus COMPLETE (seluruh 5 indikator terisi).
            </p>
          </div>
          <span className="text-xs font-mono text-[#91A1B3]">Top {topVulnerable.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#111A27] text-[#91A1B3] border-b border-[#263548]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Desa</th>
                <th className="py-2.5 px-4 font-medium">Kecamatan</th>
                <th className="py-2.5 px-4 font-medium text-right">NPK Efektif</th>
                <th className="py-2.5 px-4 font-medium text-right">GKP</th>
                <th className="py-2.5 px-4 font-medium text-right">AR (HP/HK)</th>
                <th className="py-2.5 px-4 font-medium text-right">FB (%)</th>
                <th className="py-2.5 px-4 font-medium text-right">IKD-SP</th>
                <th className="py-2.5 px-4 font-medium">Kategori</th>
                <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263548]">
              {topVulnerable.map((v) => (
                <tr key={v.village_id} className="hover:bg-[#1B2939]/60 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-[#E8EEF5]">{v.village_name}</td>
                  <td className="py-2.5 px-4 text-[#91A1B3]">{v.kecamatan}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#E8EEF5]">
                    {formatIdr(v.effective_npk_price_idr_kg)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#91A1B3]">
                    {formatIdr(v.commodity_price_idr_kg)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#E8EEF5]">
                    {formatScore(v.raw_indicators.AR)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#E8EEF5]">
                    {v.raw_indicators.FB !== null ? `${v.raw_indicators.FB.toFixed(1)}%` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-[#F2A43A]">
                    {formatScore(v.ikd_sp_score)}
                  </td>
                  <td className="py-2.5 px-4">
                    <CategoryBadge category={v.vulnerability_category} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenVillage(v.village_id)}
                      className="text-[#37BFD4] hover:underline font-medium"
                    >
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
