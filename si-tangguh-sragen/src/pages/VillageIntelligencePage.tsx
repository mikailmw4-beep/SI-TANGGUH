import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../services/api';
import { INDICATOR_META, INDICATOR_ORDER } from '../engine/ahp';
import {
  AHPResult,
  ShockToleranceResult,
  SimulationResponse,
  VillageComputedResult,
} from '../engine/types';
import {
  CategoryBadge,
  DataStatusTag,
  ShockStatusTag,
  formatIdr,
  formatScore,
} from '../components/StatusLabel';

interface VillageIntelligencePageProps {
  villages: VillageComputedResult[];
  selectedVillageId: string;
  onSelectVillage: (id: string) => void;
  activeSimulation: SimulationResponse | null;
}

export const VillageIntelligencePage: React.FC<VillageIntelligencePageProps> = ({
  villages,
  selectedVillageId,
  onSelectVillage,
  activeSimulation,
}) => {
  const [detail, setDetail] = useState<{
    village: VillageComputedResult;
    shock_tolerance: ShockToleranceResult;
    ahp: AHPResult;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedVillageId) return;
    setLoading(true);
    apiClient
      .getVillageDetail(selectedVillageId)
      .then((res) => setDetail(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedVillageId]);

  const simVillage = activeSimulation?.villages.find((v) => v.village_id === selectedVillageId);

  const indicatorChartData = detail
    ? INDICATOR_ORDER.map((key) => ({
        indikator: key,
        nama: INDICATOR_META[key].nameId,
        normal: detail.village.normalized_indicators[key] ?? 0,
        kontribusi: detail.village.weighted_contributions[key] ?? 0,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#91A1B3] mb-1">
            <span>Profil Tunggal Kerentanan Desa</span>
            <span aria-hidden="true">·</span>
            <DataStatusTag status={detail?.village.data_status ?? 'SYNTHETIC / DEMO'} />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">
            Village Intelligence
          </h1>
          <p className="text-sm text-[#91A1B3] mt-1">
            Profil ekonomi pertanian, dekomposisi 5 indikator IKD-SP, toleransi guncangan harga
            pupuk, dan riwayat historis satu desa terpilih.
          </p>
        </div>

        <div className="w-full md:w-72">
          <label htmlFor="village-selector" className="block text-xs text-[#91A1B3] mb-1">
            Pilih Desa Kabupaten Sragen
          </label>
          <select
            id="village-selector"
            value={selectedVillageId}
            onChange={(e) => onSelectVillage(e.target.value)}
            className="w-full bg-[#162232] border border-[#263548] rounded px-3 py-2 text-xs text-[#E8EEF5]"
          >
            {villages.map((v) => (
              <option key={v.village_id} value={v.village_id}>
                {v.village_name} — Kec. {v.kecamatan}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !detail ? (
        <div className="bg-[#162232] border border-[#263548] rounded p-8 text-center text-sm text-[#91A1B3]">
          Memuat profil intelijen desa...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Identity & Core Score Banner */}
          <div className="bg-[#162232] border border-[#263548] rounded p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-[#37BFD4]">
                  Kode: {detail.village.administrative_code}
                </span>
                <span className="text-[#91A1B3]">·</span>
                <span className="text-xs text-[#91A1B3]">Tahun Data: {detail.village.data_year}</span>
                <span className="text-[#91A1B3]">·</span>
                <CategoryBadge category={detail.village.vulnerability_category} />
              </div>

              <h2 className="font-display text-2xl font-bold text-[#E8EEF5]">
                {detail.village.village_name}, Kec. {detail.village.kecamatan}
              </h2>

              <p className="text-xs text-[#91A1B3] leading-relaxed">
                {detail.village.analytical_summary}
              </p>

              <div className="text-[11px] font-mono text-[#91A1B3]">
                Koordinat Centroid (Demo): {detail.village.centroid[0].toFixed(4)},{' '}
                {detail.village.centroid[1].toFixed(4)}
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="bg-[#111A27] border border-[#263548] rounded p-3.5">
                <div className="text-xs text-[#91A1B3]">IKD-SP Baseline</div>
                <div className="font-mono text-2xl font-bold text-[#37BFD4] mt-1">
                  {detail.village.ikd_sp_score !== null
                    ? detail.village.ikd_sp_score.toFixed(3)
                    : 'INCOMPLETE'}
                </div>
                <div className="text-[11px] text-[#91A1B3] mt-1">
                  Status: {detail.village.completeness_status}
                </div>
              </div>

              <div className="bg-[#111A27] border border-[#263548] rounded p-3.5">
                <div className="text-xs text-[#91A1B3]">IKD-SP Simulasi Aktif</div>
                <div className="font-mono text-2xl font-bold text-[#F2A43A] mt-1">
                  {simVillage
                    ? formatScore(simVillage.ikd_sp_score)
                    : formatScore(detail.village.ikd_sp_score)}
                </div>
                <div className="text-[11px] text-[#91A1B3] mt-1">
                  {simVillage ? 'Berdasarkan skenario aktif' : 'Belum ada skenario aktif'}
                </div>
              </div>

              <div className="col-span-2 bg-[#111A27] border border-[#263548] rounded p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-[#91A1B3]">Fertilizer Shock Tolerance</div>
                  <div className="font-mono text-base font-bold text-[#E8EEF5] mt-0.5">
                    {detail.shock_tolerance.max_increase_pct !== null
                      ? `+${detail.shock_tolerance.max_increase_pct}%`
                      : 'Tidak Tersedia'}
                  </div>
                </div>
                <ShockStatusTag status={detail.shock_tolerance.status} />
              </div>
            </div>
          </div>

          {/* Agricultural Profile & 5 Indicators */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Profil Ekonomi Pertanian Desa
              </h3>
              <div className="divide-y divide-[#263548] text-xs">
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Harga Efektif NPK Petani</span>
                  <span className="font-mono text-[#F2A43A]">
                    {formatIdr(detail.village.effective_npk_price_idr_kg)}/kg
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">HET NPK Bersubsidi Acuan</span>
                  <span className="font-mono text-[#E8EEF5]">
                    {formatIdr(detail.village.npk_het_idr_kg)}/kg
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Harga Gabah Kering Panen (GKP)</span>
                  <span className="font-mono text-[#37BFD4]">
                    {formatIdr(detail.village.commodity_price_idr_kg)}/kg
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Biaya Pupuk per Ha (BP)</span>
                  <span className="font-mono text-[#E8EEF5]">
                    {formatIdr(detail.village.fertilizer_cost_idr_ha)}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Total Biaya Usahatani per Ha (BT)</span>
                  <span className="font-mono text-[#E8EEF5]">
                    {formatIdr(detail.village.total_farming_cost_idr_ha)}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Rumah Tangga Pertanian</span>
                  <span className="font-mono text-[#E8EEF5]">
                    {detail.village.farmer_households?.toLocaleString('id-ID') ?? '—'} KK
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#91A1B3]">Luas Baku Sawah (Demo)</span>
                  <span className="font-mono text-[#E8EEF5]">
                    {detail.village.paddy_area_ha?.toLocaleString('id-ID') ?? '—'} ha
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
                Skor 5 Indikator & Kontribusi AHP terhadap IKD-SP
              </h3>
              {detail.village.completeness_status === 'INCOMPLETE' ? (
                <div className="bg-[#E45D5D]/12 border border-[#E45D5D]/40 rounded p-4 text-xs text-[#E45D5D]">
                  Desa ini berstatus INCOMPLETE. Indikator kosong:{' '}
                  <span className="font-mono font-bold">
                    {detail.village.missing_indicators.join(', ')}
                  </span>
                  . Nilai yang hilang dipertahankan sebagai null tanpa imputasi.
                </div>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={indicatorChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                      <XAxis dataKey="indikator" stroke="#91A1B3" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 1]} stroke="#91A1B3" tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111A27',
                          borderColor: '#263548',
                          color: '#E8EEF5',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="normal" name="Skor Normalisasi (0–1)" fill="#37BFD4" />
                      <Bar dataKey="kontribusi" name="Kontribusi AHP (wi × Xij)" fill="#F2A43A" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Historical Profile (only if observations exist) */}
          <div className="bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Profil Historis IKD-SP (Berdasarkan Observasi Tersedia)
            </h3>
            {detail.village.historical_ikd_sp.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={[
                      ...detail.village.historical_ikd_sp,
                      ...(detail.village.ikd_sp_score !== null
                        ? [
                            {
                              year: detail.village.data_year,
                              ikd_sp: Number(detail.village.ikd_sp_score.toFixed(3)),
                            },
                          ]
                        : []),
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#263548" />
                    <XAxis dataKey="year" stroke="#91A1B3" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 1]} stroke="#91A1B3" tick={{ fontSize: 11 }} />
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
                      dataKey="ikd_sp"
                      name="IKD-SP"
                      stroke="#37BFD4"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#37BFD4' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="bg-[#111A27] border border-[#263548] rounded p-6 text-center text-xs text-[#91A1B3]">
                Observasi historis multi-tahun belum tersedia untuk desa ini pada dataset aktif.
                Grafik tren historis hanya ditampilkan ketika data observasi historis benar-benar
                tersedia.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
