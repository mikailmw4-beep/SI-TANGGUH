import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Calculator, Info, RotateCcw } from 'lucide-react';
import {
  SimulationParams,
  SimulationResponse,
  VillageComputedResult,
  VulnerabilityCategory,
} from '../engine/types';
import { CATEGORY_LABELS_ID } from '../engine/ikdSp';
import { SragenMap } from '../components/SragenMap';
import { CategoryBadge, formatIdr, formatScore } from '../components/StatusLabel';

interface ScenarioSimulationPageProps {
  baselineVillages: VillageComputedResult[];
  activeSimulation: SimulationResponse | null;
  officialHetIdrKg: number;
  onRunSimulation: (params: SimulationParams) => Promise<void>;
  onResetSimulation: () => void;
  simLoading: boolean;
  simError: string | null;
}

export const ScenarioSimulationPage: React.FC<ScenarioSimulationPageProps> = ({
  baselineVillages,
  activeSimulation,
  officialHetIdrKg,
  onRunSimulation,
  onResetSimulation,
  simLoading,
  simError,
}) => {
  const [npkChangePct, setNpkChangePct] = useState<number>(
    activeSimulation?.params.npk_price_change_pct ?? 20
  );
  const [commodityChangePct, setCommodityChangePct] = useState<number>(
    activeSimulation?.params.commodity_price_change_pct ?? 0
  );
  const [useExplicitNpkPrice, setUseExplicitNpkPrice] = useState<boolean>(false);
  const [explicitNpkPrice, setExplicitNpkPrice] = useState<number>(3000);
  const [useExplicitCommodityPrice, setUseExplicitCommodityPrice] = useState<boolean>(false);
  const [explicitCommodityPrice, setExplicitCommodityPrice] = useState<number>(6000);
  const [boundaryPolicy, setBoundaryPolicy] = useState<'clamp' | 'unclamped'>('clamp');
  const [selectedMapVillage, setSelectedMapVillage] = useState<string | null>(
    baselineVillages[0]?.village_id ?? null
  );

  // Compute baseline representative prices (median/mean of complete villages) for instant preview chart
  const baseStats = useMemo(() => {
    const complete = baselineVillages.filter(
      (v) =>
        v.effective_npk_price_idr_kg !== null &&
        v.commodity_price_idr_kg !== null &&
        v.fertilizer_cost_idr_ha !== null &&
        v.total_farming_cost_idr_ha !== null
    );
    const avgNpk =
      complete.reduce((s, v) => s + (v.effective_npk_price_idr_kg ?? 0), 0) /
      Math.max(1, complete.length);
    const avgGabah =
      complete.reduce((s, v) => s + (v.commodity_price_idr_kg ?? 0), 0) /
      Math.max(1, complete.length);
    const avgBp =
      complete.reduce((s, v) => s + (v.fertilizer_cost_idr_ha ?? 0), 0) /
      Math.max(1, complete.length);
    const avgBt =
      complete.reduce((s, v) => s + (v.total_farming_cost_idr_ha ?? 0), 0) /
      Math.max(1, complete.length);
    return { avgNpk, avgGabah, avgBp, avgBt };
  }, [baselineVillages]);

  // Immediate lightweight client preview (does NOT run expensive geospatial or override backend authority)
  const previewMetrics = useMemo(() => {
    const simNpk = useExplicitNpkPrice
      ? explicitNpkPrice
      : baseStats.avgNpk * (1 + npkChangePct / 100);
    const simGabah = useExplicitCommodityPrice
      ? explicitCommodityPrice
      : baseStats.avgGabah * (1 + commodityChangePct / 100);
    const baseAr = baseStats.avgNpk / Math.max(1, baseStats.avgGabah);
    const simAr = simNpk / Math.max(1, simGabah);

    const mult = simNpk / Math.max(1, baseStats.avgNpk);
    const simBp = baseStats.avgBp * mult;
    const simBt = Math.max(1, baseStats.avgBt - baseStats.avgBp + simBp);
    const baseFb = (baseStats.avgBp / Math.max(1, baseStats.avgBt)) * 100;
    const simFb = (simBp / simBt) * 100;

    return {
      simNpk,
      simGabah,
      baseAr,
      simAr,
      baseFb,
      simFb,
      chartData: [
        {
          metric: 'Rasio Harga AR (×100)',
          Baseline: Math.round(baseAr * 1000) / 10,
          Pratinjau: Math.round(simAr * 1000) / 10,
        },
        {
          metric: 'Beban Biaya FB (%)',
          Baseline: Math.round(baseFb * 10) / 10,
          Pratinjau: Math.round(simFb * 10) / 10,
        },
      ],
    };
  }, [
    baseStats,
    npkChangePct,
    commodityChangePct,
    useExplicitNpkPrice,
    explicitNpkPrice,
    useExplicitCommodityPrice,
    explicitCommodityPrice,
  ]);

  const applyPreset = (pct: number) => {
    setUseExplicitNpkPrice(false);
    setNpkChangePct(pct);
    setExplicitNpkPrice(Math.round(baseStats.avgNpk * (1 + pct / 100)));
  };

  const handleCalculate = async () => {
    const label = useExplicitNpkPrice
      ? `NPK Rp ${explicitNpkPrice.toLocaleString('id-ID')}/kg`
      : `NPK ${npkChangePct >= 0 ? '+' : ''}${npkChangePct}%`;
    await onRunSimulation({
      scenario_name: `Skenario ${label}`,
      npk_price_change_pct: npkChangePct,
      commodity_price_change_pct: commodityChangePct,
      npk_price_override_idr_kg: useExplicitNpkPrice ? explicitNpkPrice : null,
      commodity_price_override_idr_kg: useExplicitCommodityPrice ? explicitCommodityPrice : null,
      boundary_policy: boundaryPolicy,
    });
  };

  const distributionCompareData = useMemo(() => {
    if (!activeSimulation) return [];
    const cats: VulnerabilityCategory[] = ['LOW', 'MODERATE', 'HIGH', 'VERY_HIGH', 'INCOMPLETE'];
    return cats.map((k) => ({
      kategori: CATEGORY_LABELS_ID[k],
      Baseline: activeSimulation.summary.baseline_distribution[k],
      Simulasi: activeSimulation.summary.simulated_distribution[k],
    }));
  }, [activeSimulation]);

  const topAffectedDeltas = useMemo(() => {
    if (!activeSimulation) return [];
    return [...activeSimulation.deltas]
      .filter((d) => d.delta_ikd_sp !== null)
      .sort((a, b) => Math.abs(b.delta_ikd_sp ?? 0) - Math.abs(a.delta_ikd_sp ?? 0));
  }, [activeSimulation]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="text-xs font-mono text-[#F2A43A] mb-1">
            WHAT-IF MARKET SHOCK ENGINE · BASELINE IMMUTABLE
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">
            Scenario Simulation — Simulasi Guncangan Harga Pupuk
          </h1>
          <p className="text-sm text-[#91A1B3] mt-1 max-w-3xl">
            Atur parameter harga pupuk NPK bersubsidi dan harga gabah (GKP). Grafik pratinjau
            diperbarui seketika, kemudian klik <strong className="text-[#E8EEF5]">Hitung Simulasi</strong>{' '}
            untuk menghitung ulang IKD-SP seluruh desa di backend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUseExplicitNpkPrice(false);
            setUseExplicitCommodityPrice(false);
            setNpkChangePct(0);
            setCommodityChangePct(0);
            onResetSimulation();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-medium bg-[#162232] border border-[#263548] text-[#E8EEF5] hover:bg-[#1B2939] shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset ke Baseline</span>
        </button>
      </div>

      {/* Controls + Immediate Preview Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Simulation Inputs */}
        <div className="xl:col-span-7 bg-[#162232] border border-[#263548] rounded p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
              Parameter Skenario Pasar
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset(0)}
                className={`px-2.5 py-1 rounded text-xs font-mono border ${
                  !useExplicitNpkPrice && npkChangePct === 0
                    ? 'bg-[#37BFD4]/20 border-[#37BFD4] text-[#37BFD4]'
                    : 'bg-[#111A27] border-[#263548] text-[#91A1B3]'
                }`}
              >
                Baseline (0%)
              </button>
              {[10, 20, 30].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyPreset(pct)}
                  className={`px-2.5 py-1 rounded text-xs font-mono border ${
                    !useExplicitNpkPrice && npkChangePct === pct
                      ? 'bg-[#F2A43A]/20 border-[#F2A43A] text-[#F2A43A]'
                      : 'bg-[#111A27] border-[#263548] text-[#91A1B3] hover:text-[#E8EEF5]'
                  }`}
                >
                  +{pct}%
                </button>
              ))}
            </div>
          </div>

          {/* NPK Input */}
          <div className="bg-[#111A27] border border-[#263548] rounded p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#E8EEF5]">
                  1. Harga Pupuk NPK Bersubsidi (Harga Efektif Petani)
                </div>
                <div className="text-[11px] text-[#91A1B3]">
                  HET regulasi pemerintah: {formatIdr(officialHetIdrKg)}/kg · Rata-rata efektif
                  baseline: {formatIdr(baseStats.avgNpk)}/kg
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#91A1B3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useExplicitNpkPrice}
                  onChange={(e) => setUseExplicitNpkPrice(e.target.checked)}
                  className="accent-[#F2A43A]"
                />
                <span>Input Harga Manual (IDR/kg)</span>
              </label>
            </div>

            {!useExplicitNpkPrice ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-8">
                  <input
                    type="range"
                    min={-50}
                    max={200}
                    step={1}
                    value={npkChangePct}
                    onChange={(e) => setNpkChangePct(Number(e.target.value))}
                    aria-label="Persentase kenaikan harga NPK"
                    className="w-full si-slider"
                  />
                </div>
                <div className="sm:col-span-4 flex items-center gap-1.5">
                  <input
                    type="number"
                    min={-90}
                    max={500}
                    value={npkChangePct}
                    onChange={(e) => setNpkChangePct(Number(e.target.value))}
                    aria-label="Angka persentase kenaikan harga NPK"
                    className="w-full bg-[#162232] border border-[#263548] rounded px-2.5 py-1.5 text-xs font-mono text-[#E8EEF5]"
                  />
                  <span className="text-xs font-mono text-[#91A1B3]">%</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#91A1B3]">Rp</span>
                <input
                  type="number"
                  min={500}
                  max={25000}
                  step={50}
                  value={explicitNpkPrice}
                  onChange={(e) => setExplicitNpkPrice(Number(e.target.value))}
                  aria-label="Harga efektif NPK manual dalam rupiah per kg"
                  className="w-48 bg-[#162232] border border-[#263548] rounded px-3 py-1.5 text-xs font-mono text-[#E8EEF5]"
                />
                <span className="text-xs text-[#91A1B3]">/ kg (menggantikan harga efektif baseline)</span>
              </div>
            )}
          </div>

          {/* Rice Grain Input */}
          <div className="bg-[#111A27] border border-[#263548] rounded p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#E8EEF5]">
                  2. Harga Gabah Kering Panen (Komoditas Pembanding)
                </div>
                <div className="text-[11px] text-[#91A1B3]">
                  Rata-rata baseline: {formatIdr(baseStats.avgGabah)}/kg
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#91A1B3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useExplicitCommodityPrice}
                  onChange={(e) => setUseExplicitCommodityPrice(e.target.checked)}
                  className="accent-[#37BFD4]"
                />
                <span>Input Harga Manual (IDR/kg)</span>
              </label>
            </div>

            {!useExplicitCommodityPrice ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-8">
                  <input
                    type="range"
                    min={-40}
                    max={100}
                    step={1}
                    value={commodityChangePct}
                    onChange={(e) => setCommodityChangePct(Number(e.target.value))}
                    aria-label="Persentase perubahan harga gabah"
                    className="w-full si-slider"
                  />
                </div>
                <div className="sm:col-span-4 flex items-center gap-1.5">
                  <input
                    type="number"
                    min={-90}
                    max={500}
                    value={commodityChangePct}
                    onChange={(e) => setCommodityChangePct(Number(e.target.value))}
                    aria-label="Angka persentase perubahan harga gabah"
                    className="w-full bg-[#162232] border border-[#263548] rounded px-2.5 py-1.5 text-xs font-mono text-[#E8EEF5]"
                  />
                  <span className="text-xs font-mono text-[#91A1B3]">%</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#91A1B3]">Rp</span>
                <input
                  type="number"
                  min={1000}
                  max={25000}
                  step={100}
                  value={explicitCommodityPrice}
                  onChange={(e) => setExplicitCommodityPrice(Number(e.target.value))}
                  aria-label="Harga gabah manual dalam rupiah per kg"
                  className="w-48 bg-[#162232] border border-[#263548] rounded px-3 py-1.5 text-xs font-mono text-[#E8EEF5]"
                />
                <span className="text-xs text-[#91A1B3]">/ kg</span>
              </div>
            )}
          </div>

          {/* Normalization Boundary Policy & Calculate Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#91A1B3]">Kebijakan batas normalisasi:</span>
              <select
                value={boundaryPolicy}
                onChange={(e) => setBoundaryPolicy(e.target.value as 'clamp' | 'unclamped')}
                aria-label="Kebijakan batas normalisasi"
                className="bg-[#111A27] border border-[#263548] rounded px-2 py-1 text-xs text-[#E8EEF5]"
              >
                <option value="clamp">Clamp [0, 1] (Direkomendasikan)</option>
                <option value="unclamped">Unclamped (Ekstrapolasi)</option>
              </select>
            </div>

            <button
              type="button"
              disabled={simLoading}
              onClick={handleCalculate}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded text-xs font-bold bg-[#F2A43A] text-[#0B111B] hover:bg-[#f5b459] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>{simLoading ? 'Menghitung...' : 'Hitung Simulasi'}</span>
            </button>
          </div>

          {simError && (
            <div className="bg-[#E45D5D]/15 border border-[#E45D5D]/40 rounded p-3 text-xs text-[#E45D5D] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{simError}</span>
            </div>
          )}
        </div>

        {/* Right: Immediate Preview Graph */}
        <div className="xl:col-span-5 bg-[#162232] border border-[#263548] rounded p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Pratinjau Dampak Instan (Rata-Rata Indikator Harga)
              </h3>
              <span className="text-[11px] font-mono text-[#91A1B3]">Preview</span>
            </div>
            <p className="text-xs text-[#91A1B3] mb-4">
              NPK pratinjau:{' '}
              <span className="font-mono text-[#F2A43A]">{formatIdr(previewMetrics.simNpk)}/kg</span>{' '}
              · GKP pratinjau:{' '}
              <span className="font-mono text-[#37BFD4]">
                {formatIdr(previewMetrics.simGabah)}/kg
              </span>
            </p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewMetrics.chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                  <XAxis dataKey="metric" stroke="#91A1B3" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#91A1B3" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111A27',
                      borderColor: '#263548',
                      color: '#E8EEF5',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Baseline" fill="#37BFD4" />
                  <Bar dataKey="Pratinjau" fill="#F2A43A" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 bg-[#111A27] border border-[#263548] rounded p-3 text-[11px] text-[#91A1B3] flex items-start gap-2">
            <Info className="w-4 h-4 text-[#37BFD4] shrink-0 mt-0.5" />
            <span>
              Pratinjau ini hanya mengilustrasikan pergeseran rata-rata AR dan FB. Klik{' '}
              <strong className="text-[#E8EEF5]">Hitung Simulasi</strong> untuk memicu kalkulasi WLC
              penuh di backend untuk setiap desa.
            </span>
          </div>
        </div>
      </div>

      {/* Backend Simulation Results */}
      {activeSimulation ? (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">IKD-SP Baseline</div>
              <div className="font-mono text-xl font-bold text-[#37BFD4] mt-1">
                {formatScore(activeSimulation.summary.baseline_avg_ikd_sp)}
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">IKD-SP Simulasi</div>
              <div className="font-mono text-xl font-bold text-[#F2A43A] mt-1">
                {formatScore(activeSimulation.summary.simulated_avg_ikd_sp)}
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Perubahan Indeks (Δ)</div>
              <div className="font-mono text-xl font-bold text-[#E8EEF5] mt-1">
                {(activeSimulation.summary.delta_avg_ikd_sp ?? 0) >= 0 ? '+' : ''}
                {formatScore(activeSimulation.summary.delta_avg_ikd_sp)}
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Naik Kategori Kerentanan</div>
              <div className="font-mono text-xl font-bold text-[#E45D5D] mt-1">
                {activeSimulation.summary.moved_higher_count}{' '}
                <span className="text-xs font-normal text-[#91A1B3]">desa</span>
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Turun Kategori Kerentanan</div>
              <div className="font-mono text-xl font-bold text-[#36B37E] mt-1">
                {activeSimulation.summary.moved_lower_count}{' '}
                <span className="text-xs font-normal text-[#91A1B3]">desa</span>
              </div>
            </div>
          </div>

          {/* Explanation & Before/After Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Penjelasan Mekanisme Simulasi
              </h3>
              <ul className="space-y-2 text-xs text-[#91A1B3] list-disc pl-4">
                {activeSimulation.explanations.map((exp, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {exp}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 bg-[#162232] border border-[#263548] rounded p-4">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5] mb-3">
                Distribusi Kerentanan: Baseline vs Simulasi
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distributionCompareData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                    <XAxis dataKey="kategori" stroke="#91A1B3" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} stroke="#91A1B3" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111A27',
                        borderColor: '#263548',
                        color: '#E8EEF5',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Baseline" fill="#37BFD4" />
                    <Bar dataKey="Simulasi" fill="#F2A43A" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Comparative Map */}
          <div className="bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Peta Hasil Simulasi ({activeSimulation.scenario_name})
            </h3>
            <SragenMap
              features={activeSimulation.villages}
              layerMode="IKD_SP"
              showHeatmap={true}
              selectedVillageId={selectedMapVillage}
              onSelectVillage={(id) => setSelectedMapVillage(id)}
              heightClass="h-[380px]"
              isSimulationView={true}
            />
          </div>

          {/* Most Affected Villages Delta Table */}
          <div className="bg-[#162232] border border-[#263548] rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-[#263548]">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Perbandingan Skor IKD-SP per Desa (Baseline vs Simulasi)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111A27] text-[#91A1B3] border-b border-[#263548]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Desa</th>
                    <th className="py-2.5 px-4 font-medium">Kecamatan</th>
                    <th className="py-2.5 px-4 font-medium text-right">AR Base → Sim</th>
                    <th className="py-2.5 px-4 font-medium text-right">FB Base → Sim</th>
                    <th className="py-2.5 px-4 font-medium text-right">IKD-SP Base</th>
                    <th className="py-2.5 px-4 font-medium text-right">IKD-SP Sim</th>
                    <th className="py-2.5 px-4 font-medium text-right">Δ Skor</th>
                    <th className="py-2.5 px-4 font-medium">Transisi Kategori</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263548]">
                  {topAffectedDeltas.map((d) => (
                    <tr key={d.village_id} className="hover:bg-[#1B2939]/60">
                      <td className="py-2.5 px-4 font-medium text-[#E8EEF5]">{d.village_name}</td>
                      <td className="py-2.5 px-4 text-[#91A1B3]">{d.kecamatan}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#91A1B3]">
                        {formatScore(d.baseline_ar)} →{' '}
                        <span className="text-[#E8EEF5]">{formatScore(d.simulated_ar)}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#91A1B3]">
                        {d.baseline_fb?.toFixed(1)}% →{' '}
                        <span className="text-[#E8EEF5]">{d.simulated_fb?.toFixed(1)}%</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#37BFD4]">
                        {formatScore(d.baseline_ikd_sp)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#F2A43A]">
                        {formatScore(d.simulated_ikd_sp)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold ${
                          (d.delta_ikd_sp ?? 0) > 0
                            ? 'text-[#E45D5D]'
                            : (d.delta_ikd_sp ?? 0) < 0
                            ? 'text-[#36B37E]'
                            : 'text-[#91A1B3]'
                        }`}
                      >
                        {(d.delta_ikd_sp ?? 0) >= 0 ? '+' : ''}
                        {formatScore(d.delta_ikd_sp)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <CategoryBadge category={d.baseline_category} />
                          <span className="text-[#91A1B3]">→</span>
                          <CategoryBadge category={d.simulated_category} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#162232] border border-[#263548] rounded p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-[#E8EEF5]">
            Belum Ada Skenario Simulasi Aktif
          </div>
          <p className="text-xs text-[#91A1B3] max-w-xl mx-auto">
            Pilih preset (+10%, +20%, +30%) atau ubah slider harga NPK/gabah di atas, lalu klik
            tombol <strong className="text-[#F2A43A]">Hitung Simulasi (Calculate)</strong> untuk
            melihat perbandingan komprehensif terhadap kondisi baseline.
          </p>
        </div>
      )}
    </div>
  );
};
