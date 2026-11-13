import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { CATEGORY_COLORS, CATEGORY_LABELS_ID } from '../engine/ikdSp';
import { IndicatorKey, IndicatorValues, VulnerabilityCategory } from '../engine/types';

export type MapLayerMode = 'IKD_SP' | IndicatorKey;

export interface MapVillageFeature {
  village_id: string;
  village_name: string;
  kecamatan: string;
  administrative_code: string;
  centroid: [number, number];
  ikd_sp_score: number | null;
  vulnerability_category: VulnerabilityCategory;
  completeness_status: 'COMPLETE' | 'INCOMPLETE';
  missing_indicators: string[];
  normalized_indicators: IndicatorValues;
  raw_indicators: IndicatorValues;
  analytical_summary: string;
}

interface SragenMapProps {
  features: MapVillageFeature[];
  layerMode: MapLayerMode;
  showHeatmap: boolean;
  selectedVillageId: string | null;
  onSelectVillage: (villageId: string) => void;
  heightClass?: string;
  isSimulationView?: boolean;
}

function getContinuousColor(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '#64748B';
  if (val < 0.25) return '#36B37E';
  if (val < 0.5) return '#E4BD56';
  if (val < 0.75) return '#F2A43A';
  return '#E45D5D';
}

function getFeatureValue(f: MapVillageFeature, layerMode: MapLayerMode): number | null {
  if (layerMode === 'IKD_SP') return f.ikd_sp_score;
  return f.normalized_indicators[layerMode] ?? null;
}

export const SragenMap: React.FC<SragenMapProps> = ({
  features,
  layerMode,
  showHeatmap,
  selectedVillageId,
  onSelectVillage,
  heightClass = 'h-[440px]',
  isSimulationView = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const heatGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-7.415, 110.98],
      zoom: 11,
      minZoom: 10,
      maxZoom: 15,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(map);

    heatGroupRef.current = L.layerGroup().addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      heatGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = layerGroupRef.current;
    const heatLayer = heatGroupRef.current;
    if (!map || !markersLayer || !heatLayer) return;

    markersLayer.clearLayers();
    heatLayer.clearLayers();

    for (const f of features) {
      const val = getFeatureValue(f, layerMode);
      const color =
        layerMode === 'IKD_SP'
          ? CATEGORY_COLORS[f.vulnerability_category]
          : getContinuousColor(val);

      if (showHeatmap && val !== null && Number.isFinite(val)) {
        // Multi-ring radial heat plume representing spatial density intensity
        const rings = [
          { radius: 2800 + val * 1600, opacity: 0.12 + val * 0.14 },
          { radius: 1700 + val * 1000, opacity: 0.16 + val * 0.18 },
        ];
        for (const r of rings) {
          L.circle(f.centroid, {
            radius: r.radius,
            color: 'transparent',
            fillColor: color,
            fillOpacity: r.opacity,
            interactive: false,
          }).addTo(heatLayer);
        }
      }

      const isSelected = f.village_id === selectedVillageId;
      const radius = isSelected ? 11 : val !== null ? 7 + val * 3.5 : 6;

      const marker = L.circleMarker(f.centroid, {
        radius,
        color: isSelected ? '#37BFD4' : '#0B111B',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: f.completeness_status === 'INCOMPLETE' ? 0.55 : 0.9,
      });

      const scoreText =
        val !== null
          ? val.toFixed(3)
          : `INCOMPLETE (${f.missing_indicators.join(', ') || 'null'})`;
      const catLabel = CATEGORY_LABELS_ID[f.vulnerability_category];

      marker.bindTooltip(
        `<div style="min-width:170px;font-size:12px;line-height:1.4">
          <div style="font-weight:700;color:#E8EEF5">${f.village_name}</div>
          <div style="color:#91A1B3;margin-bottom:4px">Kec. ${f.kecamatan} · ${f.administrative_code}</div>
          <div style="display:flex;justify-content:space-between;gap:12px">
            <span style="color:#91A1B3">${layerMode === 'IKD_SP' ? 'IKD-SP' : layerMode}:</span>
            <span style="font-family:monospace;font-weight:600;color:${color}">${scoreText}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px">
            <span style="color:#91A1B3">Kategori:</span>
            <span style="font-weight:600;color:${color}">${catLabel}</span>
          </div>
        </div>`,
        { direction: 'top', opacity: 0.96 }
      );

      marker.on('click', () => {
        onSelectVillage(f.village_id);
      });

      marker.addTo(markersLayer);
    }
  }, [features, layerMode, showHeatmap, selectedVillageId, onSelectVillage]);

  return (
    <div className="relative w-full rounded border border-[#263548] overflow-hidden bg-[#0B111B]">
      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        data-testid="sragen-leaflet-map"
        aria-label="Peta kerentanan sektor pertanian Kabupaten Sragen"
      />

      {/* Map Context Banner (top-right, non-intrusive) */}
      <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-col items-end gap-1.5">
        <div className="bg-[#0B111B]/90 border border-[#263548] px-2.5 py-1.5 rounded text-[11px] text-[#91A1B3]">
          <span className="font-mono font-semibold text-[#F2A43A]">
            {isSimulationView ? 'SIMULASI AKTIF' : 'BASELINE'}
          </span>
          <span className="mx-1.5">·</span>
          <span>Centroid Sintetik (GeoJSON batas desa resmi belum terpasang)</span>
        </div>
      </div>

      {/* Legend (bottom-left) */}
      <div className="absolute bottom-3 left-3 z-[400] bg-[#0B111B]/92 border border-[#263548] px-3 py-2 rounded text-[11px]">
        <div className="font-medium text-[#E8EEF5] mb-1.5">
          Legenda {layerMode === 'IKD_SP' ? 'IKD-SP (Provisional)' : `Indikator ${layerMode} (0–1)`}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 text-[#91A1B3]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#36B37E]" />
            <span>Rendah (&lt;0.25)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#E4BD56]" />
            <span>Sedang (0.25–0.50)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#F2A43A]" />
            <span>Tinggi (0.50–0.75)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#E45D5D]" />
            <span>Sangat Tinggi (≥0.75)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#64748B]" />
            <span>Data Tidak Lengkap</span>
          </div>
        </div>
      </div>
    </div>
  );
};
