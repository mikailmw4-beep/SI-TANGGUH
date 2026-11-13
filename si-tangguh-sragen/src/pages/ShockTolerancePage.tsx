import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ShockToleranceResult,
  ShockToleranceStatus,
} from '../engine/types';
import {
  CategoryBadge,
  DataStatusTag,
  ShockStatusTag,
  formatIdr,
  formatScore,
} from '../components/StatusLabel';

interface ShockTolerancePageProps {
  results: ShockToleranceResult[];
  highThreshold: number;
  onOpenVillage: (villageId: string) => void;
}

export const ShockTolerancePage: React.FC<ShockTolerancePageProps> = ({
  results,
  highThreshold,
  onOpenVillage,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ShockToleranceStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    results.find((r) => r.status === 'BELOW_THRESHOLD' || r.status === 'CRITICAL')?.village_id ??
      results[0]?.village_id ??
      ''
  );

  const counts = useMemo(() => {
    const map: Record<ShockToleranceStatus, number> = {
      BELOW_THRESHOLD: 0,
      CRITICAL: 0,
      ALREADY_HIGH: 0,
      INSUFFICIENT_DATA: 0,
      THRESHOLD_NOT_REACHED: 0,
    };
    for (const r of results) map[r.status] += 1;
    return map;
  }, [results]);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return results;
    return results.filter((r) => r.status === statusFilter);
  }, [results, statusFilter]);

  const selected = useMemo(
    () => results.find((r) => r.village_id === selectedId) ?? filtered[0] ?? null,
    [results, filtered, selectedId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#91A1B3] mb-1">
            <span>Analisis Sensitivitas Ambang Kritis</span>
            <span aria-hidden="true">·</span>
            <DataStatusTag status="PROVISIONAL" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">
            Fertilizer Shock Tolerance
          </h1>
          <p className="text-sm text-[#91A1B3] mt-1 max-w-3xl">
            Persentase kenaikan maksimum harga efektif pupuk NPK sebelum skor IKD-SP desa melewati
            ambang kerentanan Tinggi (provisional ≥{' '}
            <span className="font-mono text-[#E8EEF5]">{highThreshold.toFixed(2)}</span>).
          </p>
        </div>
      </div>

      {/* Status Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-[#162232] border border-[#263548] rounded p-3.5">
          <div className="text-xs text-[#91A1B3]">Sudah Tinggi (Baseline)</div>
          <div className="font-mono text-2xl font-bold text-[#E45D5D] mt-1">
            {counts.ALREADY_HIGH}
          </div>
        </div>
        <div className="bg-[#162232] border border-[#263548] rounded p-3.5">
          <div className="text-xs text-[#91A1B3]">Kritis (Toleransi ≤ 10%)</div>
          <div className="font-mono text-2xl font-bold text-[#F2A43A] mt-1">
            {counts.CRITICAL}
          </div>
        </div>
        <div className="bg-[#162232] border border-[#263548] rounded p-3.5">
          <div className="text-xs text-[#91A1B3]">Di Bawah Ambang</div>
          <div className="font-mono text-2xl font-bold text-[#36B37E] mt-1">
            {counts.BELOW_THRESHOLD}
          </div>
        </div>
        <div className="bg-[#162232] border border-[#263548] rounded p-3.5">
          <div className="text-xs text-[#91A1B3]">Tidak Tercapai (&gt;300%)</div>
          <div className="font-mono text-2xl font-bold text-[#37BFD4] mt-1">
            {counts.THRESHOLD_NOT_REACHED}
          </div>
        </div>
        <div className="bg-[#162232] border border-[#263548] rounded p-3.5">
          <div className="text-xs text-[#91A1B3]">Data Tidak Cukup</div>
          <div className="font-mono text-2xl font-bold text-[#91A1B3] mt-1">
            {counts.INSUFFICIENT_DATA}
          </div>
        </div>
      </div>

      {/* Selected Village Sensitivity Curve */}
      {selected && (
        <div className="bg-[#162232] border border-[#263548] rounded p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-[#37BFD4]">Kurva Sensitivitas Desa</div>
                <h2 className="font-display text-lg font-bold text-[#E8EEF5]">
                  {selected.village_name}
                </h2>
                <div className="text-xs text-[#91A1B3]">Kec. {selected.kecamatan}</div>
              </div>
              <ShockStatusTag status={selected.status} />
            </div>

            <div className="grid grid-cols-2 gap-3 bg-[#111A27] border border-[#263548] rounded p-3 text-xs">
              <div>
                <div className="text-[#91A1B3]">IKD-SP Baseline</div>
                <div className="font-mono text-base font-bold text-[#E8EEF5]">
                  {formatScore(selected.baseline_ikd_sp)}
                </div>
              </div>
              <div>
                <div className="text-[#91A1B3]">Toleransi Maks. NPK</div>
                <div className="font-mono text-base font-bold text-[#F2A43A]">
                  {selected.max_increase_pct !== null ? `+${selected.max_increase_pct}%` : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[#91A1B3]">NPK Baseline</div>
                <div className="font-mono text-[#E8EEF5]">
                  {formatIdr(selected.baseline_npk_price_idr_kg)}/kg
                </div>
              </div>
              <div>
                <div className="text-[#91A1B3]">Harga NPK di Ambang</div>
                <div className="font-mono text-[#E8EEF5]">
                  {formatIdr(selected.threshold_npk_price_idr_kg)}/kg
                </div>
              </div>
            </div>

            <p className="text-xs text-[#91A1B3] leading-relaxed">{selected.explanation}</p>

            <button
              type="button"
              onClick={() => onOpenVillage(selected.village_id)}
              className="px-4 py-2 rounded text-xs font-semibold bg-[#1B2939] border border-[#37BFD4]/40 text-[#37BFD4] hover:bg-[#37BFD4]/15"
            >
              Lihat Profil Village Intelligence
            </button>
          </div>

          <div className="lg:col-span-7">
            {selected.sensitivity_curve.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={selected.sensitivity_curve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                    <XAxis
                      dataKey="npk_increase_pct"
                      stroke="#91A1B3"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `+${v}%`}
                    />
                    <YAxis domain={[0, 1]} stroke="#91A1B3" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111A27',
                        borderColor: '#263548',
                        color: '#E8EEF5',
                        fontSize: '12px',
                      }}
                      formatter={(val: any) => [Number(val).toFixed(3), 'IKD-SP']}
                      labelFormatter={(l) => `Kenaikan NPK +${l}%`}
                    />
                    <ReferenceLine
                      y={highThreshold}
                      stroke="#E45D5D"
                      strokeDasharray="4 4"
                      label={{
                        value: `Ambang Tinggi (${highThreshold})`,
                        fill: '#E45D5D',
                        fontSize: 11,
                        position: 'insideTopRight',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="ikd_sp"
                      stroke="#F2A43A"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#F2A43A' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center bg-[#111A27] border border-[#263548] rounded text-xs text-[#91A1B3] p-6 text-center">
                Kurva sensitivitas tidak dapat dihitung karena desa ini berstatus INSUFFICIENT DATA
                (memiliki indikator kosong / null).
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Table */}
      <div className="bg-[#162232] border border-[#263548] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-[#263548] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
            Tabel Toleransi Guncangan Harga Pupuk per Desa
          </h3>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ShockToleranceStatus)}
            aria-label="Filter status toleransi guncangan"
            className="bg-[#111A27] border border-[#263548] rounded px-3 py-1.5 text-xs text-[#E8EEF5]"
          >
            <option value="ALL">Semua Status ({results.length})</option>
            <option value="ALREADY_HIGH">Already High ({counts.ALREADY_HIGH})</option>
            <option value="CRITICAL">Critical ≤10% ({counts.CRITICAL})</option>
            <option value="BELOW_THRESHOLD">Below Threshold ({counts.BELOW_THRESHOLD})</option>
            <option value="THRESHOLD_NOT_REACHED">
              Not Reached &gt;300% ({counts.THRESHOLD_NOT_REACHED})
            </option>
            <option value="INSUFFICIENT_DATA">
              Insufficient Data ({counts.INSUFFICIENT_DATA})
            </option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#111A27] text-[#91A1B3] border-b border-[#263548]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Desa</th>
                <th className="py-2.5 px-4 font-medium">Kecamatan</th>
                <th className="py-2.5 px-4 font-medium text-right">IKD-SP Base</th>
                <th className="py-2.5 px-4 font-medium">Kategori Base</th>
                <th className="py-2.5 px-4 font-medium text-right">Toleransi Maks. NPK</th>
                <th className="py-2.5 px-4 font-medium text-right">Harga NPK di Ambang</th>
                <th className="py-2.5 px-4 font-medium text-right">IKD-SP Hasil</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263548]">
              {filtered.map((r) => (
                <tr
                  key={r.village_id}
                  onClick={() => setSelectedId(r.village_id)}
                  className={`cursor-pointer transition-colors ${
                    selected?.village_id === r.village_id
                      ? 'bg-[#1B2939]'
                      : 'hover:bg-[#1B2939]/50'
                  }`}
                >
                  <td className="py-2.5 px-4 font-medium text-[#E8EEF5]">{r.village_name}</td>
                  <td className="py-2.5 px-4 text-[#91A1B3]">{r.kecamatan}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#E8EEF5]">
                    {formatScore(r.baseline_ikd_sp)}
                  </td>
                  <td className="py-2.5 px-4">
                    <CategoryBadge category={r.baseline_category} />
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#F2A43A]">
                    {r.max_increase_pct !== null ? `+${r.max_increase_pct}%` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#E8EEF5]">
                    {r.threshold_npk_price_idr_kg ? `${formatIdr(r.threshold_npk_price_idr_kg)}/kg` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#91A1B3]">
                    {formatScore(r.resulting_ikd_sp)}
                  </td>
                  <td className="py-2.5 px-4">
                    <ShockStatusTag status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
