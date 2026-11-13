import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckSquare, Landmark, ShieldAlert } from 'lucide-react';
import { apiClient } from '../services/api';
import {
  InterventionCatalogItem,
  InterventionCategory,
  OptimizationResponse,
} from '../engine/types';
import { DataStatusTag, formatIdr } from '../components/StatusLabel';

const ALL_CATEGORIES: InterventionCategory[] = [
  'Bantuan Input Produksi Pertanian',
  'Pengembangan Pupuk Organik',
  'Rehabilitasi Irigasi',
  'Infrastruktur Pompanisasi Pertanian',
  'Bantuan Alat Mesin Pertanian',
  'Fasilitasi Asuransi Pertanian',
  'Fasilitasi Pembiayaan Pertanian',
  'Penguatan Kelembagaan & Akses Distribusi',
];

export const BudgetOptimizationPage: React.FC = () => {
  const [catalog, setCatalog] = useState<InterventionCatalogItem[]>([]);
  const [budgetIdr, setBudgetIdr] = useState<number>(1000000000);
  const [budgetYear, setBudgetYear] = useState<number>(2025);
  const [selectedCategories, setSelectedCategories] = useState<InterventionCategory[]>(ALL_CATEGORIES);
  const [enforceEquity, setEnforceEquity] = useState<boolean>(true);
  const [maxPerKecamatan, setMaxPerKecamatan] = useState<number>(1);
  const [allowProvisional, setAllowProvisional] = useState<boolean>(true);
  const [result, setResult] = useState<OptimizationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient.getInterventions().then((res) => setCatalog(res.catalog)).catch(() => {});
  }, []);

  const runOptimizer = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.runOptimization({
        available_budget_idr: budgetIdr,
        budget_year: budgetYear,
        selected_categories: selectedCategories,
        enforce_kecamatan_equity: enforceEquity,
        max_interventions_per_kecamatan: maxPerKecamatan,
        allow_provisional_costs: allowProvisional,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan optimasi Knapsack.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runOptimizer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleCategory = (cat: InterventionCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#91A1B3] mb-1">
            <span>0-1 Knapsack & Binary Integer Programming</span>
            <span aria-hidden="true">·</span>
            <DataStatusTag status="PROVISIONAL" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">
            Budget Optimization — Prioritas Intervensi APBD
          </h1>
          <p className="text-sm text-[#91A1B3] mt-1 max-w-3xl">
            Evaluasi kombinasi intervensi tingkat desa untuk memaksimalkan ekspektasi penurunan
            kerentanan di bawah batasan anggaran daerah dan pemerataan antar-kecamatan.
          </p>
        </div>
      </div>

      {/* Controls Panel */}
      <div className="bg-[#162232] border border-[#263548] rounded p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="apbd-budget-input"
              className="block text-xs font-medium text-[#E8EEF5] mb-1.5"
            >
              Total Anggaran Tersedia (IDR)
            </label>
            <input
              id="apbd-budget-input"
              type="number"
              min={0}
              step={50000000}
              value={budgetIdr}
              onChange={(e) => setBudgetIdr(Number(e.target.value))}
              className="w-full bg-[#111A27] border border-[#263548] rounded px-3 py-2 text-sm font-mono text-[#F2A43A]"
            />
            <div className="flex gap-2 mt-2">
              {[500000000, 1000000000, 1500000000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBudgetIdr(preset)}
                  className="px-2 py-1 rounded text-[11px] font-mono bg-[#111A27] border border-[#263548] text-[#91A1B3] hover:text-[#E8EEF5]"
                >
                  Rp {(preset / 1e9).toFixed(1)}M
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="apbd-year-select"
              className="block text-xs font-medium text-[#E8EEF5] mb-1.5"
            >
              Tahun Anggaran RKPD/APBD
            </label>
            <select
              id="apbd-year-select"
              value={budgetYear}
              onChange={(e) => setBudgetYear(Number(e.target.value))}
              className="w-full bg-[#111A27] border border-[#263548] rounded px-3 py-2 text-sm font-mono text-[#E8EEF5]"
            >
              <option value={2025}>2025</option>
            </select>

            <label className="flex items-center gap-2 text-xs text-[#91A1B3] mt-3 cursor-pointer">
              <input
                type="checkbox"
                checked={allowProvisional}
                onChange={(e) => setAllowProvisional(e.target.checked)}
                className="accent-[#37BFD4]"
              />
              <span>Sertakan referensi biaya PROVISIONAL (item MISSING tetap dikecualikan)</span>
            </label>
          </div>

          <div className="bg-[#111A27] border border-[#263548] rounded p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium text-[#E8EEF5] cursor-pointer">
              <input
                type="checkbox"
                checked={enforceEquity}
                onChange={(e) => setEnforceEquity(e.target.checked)}
                className="accent-[#F2A43A]"
              />
              <span>Batasan Pemerataan Geografis (Equity Cap)</span>
            </label>
            <div className="flex items-center justify-between gap-2 text-xs text-[#91A1B3]">
              <span>Maks. intervensi per kecamatan:</span>
              <input
                type="number"
                min={1}
                max={5}
                disabled={!enforceEquity}
                value={maxPerKecamatan}
                onChange={(e) => setMaxPerKecamatan(Number(e.target.value))}
                aria-label="Maksimal intervensi per kecamatan"
                className="w-16 bg-[#162232] border border-[#263548] rounded px-2 py-1 font-mono text-[#E8EEF5] disabled:opacity-40"
              />
            </div>
            <div className="text-[11px] text-[#91A1B3]">
              Ekstensi Binary Integer Programming di atas 0-1 Knapsack dasar.
            </div>
          </div>
        </div>

        {/* Category Filter */}
        <div>
          <div className="text-xs font-medium text-[#E8EEF5] mb-2">
            Filter Kategori Program Intervensi ({selectedCategories.length}/{ALL_CATEGORIES.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {ALL_CATEGORIES.map((cat) => {
              const checked = selectedCategories.includes(cat);
              return (
                <label
                  key={cat}
                  className={`flex items-center gap-2 p-2 rounded border text-xs cursor-pointer ${
                    checked
                      ? 'bg-[#111A27] border-[#37BFD4]/40 text-[#E8EEF5]'
                      : 'bg-[#111A27]/50 border-[#263548] text-[#91A1B3]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat)}
                    className="accent-[#37BFD4]"
                  />
                  <span className="truncate">{cat}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#263548]">
          <div className="text-xs text-[#91A1B3]">
            Katalog aktif memuat <span className="font-mono text-[#E8EEF5]">{catalog.length}</span>{' '}
            kandidat program (1 item tanpa RAB resmi otomatis ditandai MISSING).
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={runOptimizer}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded text-xs font-bold bg-[#F2A43A] text-[#0B111B] hover:bg-[#f5b459] disabled:opacity-50"
          >
            <Landmark className="w-4 h-4" />
            <span>{loading ? 'Mengoptimasi...' : 'Jalankan Optimasi 0-1 Knapsack'}</span>
          </button>
        </div>

        {error && (
          <div className="bg-[#E45D5D]/15 border border-[#E45D5D]/40 rounded p-3 text-xs text-[#E45D5D] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-6">
          {/* Disclaimer */}
          <div className="bg-[#162232] border border-[#37BFD4]/40 rounded p-3.5 flex items-start gap-3 text-xs">
            <ShieldAlert className="w-4 h-4 text-[#37BFD4] shrink-0 mt-0.5" />
            <div className="text-[#91A1B3]">
              <strong className="text-[#E8EEF5]">Catatan Kebijakan:</strong> {result.disclaimer}
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Total Anggaran Dialokasikan</div>
              <div className="font-mono text-lg font-bold text-[#F2A43A] mt-1">
                {formatIdr(result.total_allocated_idr)}
              </div>
              <div className="text-[11px] text-[#91A1B3] mt-1">
                {result.budget_utilization_pct}% dari pagu
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Sisa Anggaran</div>
              <div className="font-mono text-lg font-bold text-[#E8EEF5] mt-1">
                {formatIdr(result.remaining_budget_idr)}
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Total Skor Dampak (Z)</div>
              <div className="font-mono text-lg font-bold text-[#36B37E] mt-1">
                {result.total_expected_impact}
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Desa Tercakup</div>
              <div className="font-mono text-lg font-bold text-[#37BFD4] mt-1">
                {result.covered_villages_count}{' '}
                <span className="text-xs font-normal text-[#91A1B3]">desa</span>
              </div>
            </div>
            <div className="bg-[#162232] border border-[#263548] rounded p-4">
              <div className="text-xs text-[#91A1B3]">Estimasi Petani Penerima</div>
              <div className="font-mono text-lg font-bold text-[#E8EEF5] mt-1">
                {result.estimated_total_farmers_reached.toLocaleString('id-ID')}
              </div>
            </div>
          </div>

          {/* Selected Interventions & Kecamatan Allocation Chart */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#162232] border border-[#263548] rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-[#263548] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[#36B37E]" />
                  <h2 className="font-display text-sm font-semibold text-[#E8EEF5]">
                    Intervensi Terpilih ({result.selected_interventions.length})
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#91A1B3]">{result.solver_model}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#111A27] text-[#91A1B3] border-b border-[#263548]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Program & Sumber</th>
                      <th className="py-2.5 px-4 font-medium">Desa / Kec.</th>
                      <th className="py-2.5 px-4 font-medium text-right">Biaya Total</th>
                      <th className="py-2.5 px-4 font-medium text-right">Dampak (d)</th>
                      <th className="py-2.5 px-4 font-medium">Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263548]">
                    {result.selected_interventions.map((it) => (
                      <tr key={it.intervention_id} className="hover:bg-[#1B2939]/50">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#E8EEF5]">{it.intervention_name}</div>
                          <div className="text-[11px] text-[#91A1B3]">{it.source_reference}</div>
                        </td>
                        <td className="py-2.5 px-4 text-[#91A1B3]">
                          <div className="text-[#E8EEF5]">{it.target_village_name}</div>
                          <div className="text-[11px]">Kec. {it.kecamatan}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#F2A43A]">
                          {formatIdr(it.total_cost_idr)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#36B37E]">
                          {it.expected_impact_score}
                        </td>
                        <td className="py-2.5 px-4">
                          <DataStatusTag
                            status={
                              it.cost_verification_status === 'VERIFIED'
                                ? 'VERIFIED'
                                : 'PROVISIONAL'
                            }
                          />
                        </td>
                      </tr>
                    ))}
                    {result.selected_interventions.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#91A1B3]">
                          Tidak ada intervensi yang memenuhi pagu anggaran atau filter saat ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 bg-[#162232] border border-[#263548] rounded p-4">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5] mb-3">
                Alokasi Anggaran per Kecamatan (Juta IDR)
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.kecamatan_allocation.map((k) => ({
                      kecamatan: k.kecamatan,
                      juta_idr: Math.round(k.allocated_idr / 1e6),
                      dampak: k.total_impact,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                    <XAxis dataKey="kecamatan" stroke="#91A1B3" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#91A1B3" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111A27',
                        borderColor: '#263548',
                        color: '#E8EEF5',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="juta_idr" name="Alokasi (Juta Rp)" fill="#37BFD4" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Excluded Interventions Explanation */}
          <div className="bg-[#162232] border border-[#263548] rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-[#263548]">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Intervensi Tidak Terpilih / Dikecualikan ({result.excluded_interventions.length})
              </h3>
            </div>
            <div className="divide-y divide-[#263548]">
              {result.excluded_interventions.map((ex) => (
                <div
                  key={ex.intervention.intervention_id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#E8EEF5]">
                      {ex.intervention.intervention_name}
                    </div>
                    <div className="text-[#91A1B3] mt-0.5">{ex.reason_detail}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[#91A1B3]">
                      {formatIdr(ex.intervention.total_cost_idr)}
                    </span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#111A27] border border-[#263548] text-[#F2A43A]">
                      {ex.reason_code}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
