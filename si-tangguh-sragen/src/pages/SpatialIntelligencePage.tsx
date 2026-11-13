import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Flame, Layers } from 'lucide-react';
import { MapLayerMode, SragenMap } from '../components/SragenMap';
import { CategoryBadge, DataStatusTag, formatIdr, formatScore } from '../components/StatusLabel';
import { INDICATOR_META } from '../engine/ahp';
import { SimulationResponse, VillageComputedResult } from '../engine/types';

interface SpatialIntelligencePageProps {
  baselineVillages: VillageComputedResult[];
  activeSimulation: SimulationResponse | null;
  kecamatans: string[];
  geojsonAvailable: boolean;
  geojsonNotice: string;
  onOpenVillage: (villageId: string) => void;
}

const LAYER_OPTIONS: Array<{ id: MapLayerMode; label: string; desc: string }> = [
  { id: 'IKD_SP', label: '1. IKD-SP Keseluruhan', desc: 'Indeks komposit WLC (5 indikator)' },
  { id: 'AR', label: '2. Keterjangkauan Pupuk (AR)', desc: 'Rasio harga pupuk / harga gabah' },
  { id: 'FB', label: '3. Beban Biaya Pupuk (FB)', desc: 'Proporsi biaya pupuk thd total biaya' },
  { id: 'AD', label: '4. Ketergantungan Pertanian (AD)', desc: 'Proporsi rumah tangga pertanian' },
  { id: 'SA', label: '5. Akses Pasokan (SA)', desc: 'Waktu tempuh jaringan jalan ke pengecer' },
  { id: 'EC', label: '6. Kapasitas Ekonomi (EC)', desc: 'Normalisasi terbalik kapasitas adaptif' },
];

export const SpatialIntelligencePage: React.FC<SpatialIntelligencePageProps> = ({
  baselineVillages,
  activeSimulation,
  kecamatans,
  geojsonAvailable,
  geojsonNotice,
  onOpenVillage,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('IKD_SP');
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [viewSource, setViewSource] = useState<'BASELINE' | 'SIMULATION'>(
    activeSimulation ? 'SIMULATION' : 'BASELINE'
  );
  const [kecamatanFilter, setKecamatanFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedVillageId, setSelectedVillageId] = useState<string | null>(
    baselineVillages[0]?.village_id ?? null
  );

  useEffect(() => {
    setViewSource(activeSimulation ? 'SIMULATION' : 'BASELINE');
  }, [activeSimulation]);

  const activeList =
    viewSource === 'SIMULATION' && activeSimulation ? activeSimulation.villages : baselineVillages;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeList.filter((v) => {
      if (kecamatanFilter !== 'ALL' && v.kecamatan !== kecamatanFilter) return false;
      if (
        q &&
        !v.village_name.toLowerCase().includes(q) &&
        !v.kecamatan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeList, kecamatanFilter, searchQuery]);

  const selectedVillage = useMemo(
    () => activeList.find((v) => v.village_id === selectedVillageId) ?? filtered[0] ?? null,
    [activeList, filtered, selectedVillageId]
  );

  const selectedBaseline = useMemo(
    () => baselineVillages.find((v) => v.village_id === selectedVillage?.village_id) ?? null,
    [baselineVillages, selectedVillage]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#263548] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#91A1B3] mb-1">
            <span>Analisis Geospasial Tingkat Desa</span>
            <span aria-hidden="true">·</span>
            <DataStatusTag status="SYNTHETIC / DEMO" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">Spatial Intelligence</h1>
          <p className="text-sm text-[#91A1B3] mt-1">
            Eksplorasi sebaran spasial IKD-SP, lima lapisan indikator penyusun, dan lapisan kepadatan
            heatmap di Kabupaten Sragen.
          </p>
        </div>

        {/* Baseline vs Simulation map comparison toggle */}
        <div className="flex items-center gap-1 p-1 bg-[#111A27] border border-[#263548] rounded shrink-0">
          <button
            type="button"
            onClick={() => setViewSource('BASELINE')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
              viewSource === 'BASELINE'
                ? 'bg-[#1B2939] text-[#37BFD4] border border-[#37BFD4]/40'
                : 'text-[#91A1B3] hover:text-[#E8EEF5]'
            }`}
          >
            Peta Baseline
          </button>
          <button
            type="button"
            disabled={!activeSimulation}
            onClick={() => setViewSource('SIMULATION')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors disabled:opacity-40 ${
              viewSource === 'SIMULATION' && activeSimulation
                ? 'bg-[#1B2939] text-[#F2A43A] border border-[#F2A43A]/40'
                : 'text-[#91A1B3] hover:text-[#E8EEF5]'
            }`}
          >
            {activeSimulation ? 'Peta Simulasi' : 'Simulasi (Belum Dijalankan)'}
          </button>
        </div>
      </div>

      {/* GeoJSON Limitation Transparency Notice */}
      {!geojsonAvailable && (
        <div className="bg-[#162232] border border-[#E4BD56]/40 rounded p-3.5 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-[#E4BD56] shrink-0 mt-0.5" />
          <div className="text-[#E8EEF5]">
            <span className="font-semibold text-[#E4BD56] mr-1.5">
              Keterbatasan Data Batas Wilayah (GeoJSON):
            </span>
            <span className="text-[#91A1B3]">{geojsonNotice}</span>
          </div>
        </div>
      )}

      {/* Layer Switcher & Filter Toolbar */}
      <div className="bg-[#162232] border border-[#263548] rounded p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E8EEF5]">
            <Layers className="w-4 h-4 text-[#37BFD4]" />
            <span>Pilih Lapisan Analisis Spasial</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari desa atau kecamatan..."
              aria-label="Cari desa atau kecamatan"
              className="bg-[#111A27] border border-[#263548] rounded px-3 py-1.5 text-xs text-[#E8EEF5] placeholder:text-[#91A1B3]/60"
            />
            <select
              value={kecamatanFilter}
              onChange={(e) => setKecamatanFilter(e.target.value)}
              aria-label="Filter kecamatan peta"
              className="bg-[#111A27] border border-[#263548] rounded px-2.5 py-1.5 text-xs text-[#E8EEF5]"
            >
              <option value="ALL">Semua Kecamatan</option>
              {kecamatans.map((k) => (
                <option key={k} value={k}>
                  Kec. {k}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowHeatmap((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border ${
                showHeatmap
                  ? 'bg-[#F2A43A]/20 text-[#F2A43A] border-[#F2A43A]/50'
                  : 'bg-[#111A27] text-[#91A1B3] border-[#263548]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{showHeatmap ? 'Heatmap Aktif' : 'Heatmap Nonaktif'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
          {LAYER_OPTIONS.map((layer) => {
            const active = layerMode === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setLayerMode(layer.id)}
                className={`p-2.5 rounded border text-left transition-colors ${
                  active
                    ? 'bg-[#1B2939] border-[#37BFD4] text-[#E8EEF5]'
                    : 'bg-[#111A27] border-[#263548] text-[#91A1B3] hover:text-[#E8EEF5]'
                }`}
              >
                <div className="text-xs font-semibold truncate">{layer.label}</div>
                <div className="text-[11px] text-[#91A1B3] truncate mt-0.5">{layer.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Map + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8">
          <SragenMap
            features={filtered}
            layerMode={layerMode}
            showHeatmap={showHeatmap}
            selectedVillageId={selectedVillageId}
            onSelectVillage={(id) => setSelectedVillageId(id)}
            heightClass="h-[540px]"
            isSimulationView={viewSource === 'SIMULATION' && Boolean(activeSimulation)}
          />
        </div>

        <div className="xl:col-span-4 bg-[#162232] border border-[#263548] rounded p-4 space-y-4">
          {selectedVillage ? (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-[#263548] pb-3">
                <div>
                  <div className="text-xs font-mono text-[#37BFD4]">
                    {selectedVillage.administrative_code}
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#E8EEF5]">
                    {selectedVillage.village_name}
                  </h2>
                  <div className="text-xs text-[#91A1B3]">Kec. {selectedVillage.kecamatan}</div>
                </div>
                <CategoryBadge category={selectedVillage.vulnerability_category} />
              </div>

              {activeSimulation && selectedBaseline && (
                <div className="bg-[#111A27] border border-[#263548] rounded p-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[#91A1B3]">IKD-SP Baseline</div>
                    <div className="font-mono text-base font-bold text-[#E8EEF5]">
                      {formatScore(selectedBaseline.ikd_sp_score)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#91A1B3]">IKD-SP Simulasi</div>
                    <div className="font-mono text-base font-bold text-[#F2A43A]">
                      {formatScore(
                        activeSimulation.villages.find(
                          (x) => x.village_id === selectedVillage.village_id
                        )?.ikd_sp_score
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <div className="font-semibold text-[#E8EEF5]">Rincian Lapisan Indikator</div>
                {(['AR', 'FB', 'AD', 'SA', 'EC'] as const).map((k) => (
                  <div
                    key={k}
                    className={`flex items-center justify-between p-2 rounded border ${
                      layerMode === k
                        ? 'bg-[#1B2939] border-[#37BFD4]/50'
                        : 'bg-[#111A27] border-[#263548]'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[#E8EEF5]">
                        {k} · {INDICATOR_META[k].nameId}
                      </div>
                      <div className="text-[11px] text-[#91A1B3] font-mono">
                        Mentah:{' '}
                        {selectedVillage.raw_indicators[k] !== null
                          ? `${selectedVillage.raw_indicators[k]!.toFixed(2)} ${INDICATOR_META[k].unit}`
                          : 'null'}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#37BFD4]">
                      {formatScore(selectedVillage.normalized_indicators[k])}
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-xs text-[#91A1B3] leading-relaxed">
                <div>
                  NPK Efektif:{' '}
                  <span className="font-mono text-[#E8EEF5]">
                    {formatIdr(selectedVillage.effective_npk_price_idr_kg)}/kg
                  </span>
                </div>
                <div>
                  Harga GKP:{' '}
                  <span className="font-mono text-[#E8EEF5]">
                    {formatIdr(selectedVillage.commodity_price_idr_kg)}/kg
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenVillage(selectedVillage.village_id)}
                className="w-full py-2 rounded text-xs font-semibold bg-[#37BFD4] text-[#0B111B] hover:bg-[#4cd0e4] transition-colors"
              >
                Buka Profil Lengkap Desa
              </button>
            </>
          ) : (
            <div className="text-sm text-[#91A1B3] py-12 text-center">
              Pilih desa pada peta atau sesuaikan filter untuk melihat informasi spasial.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
