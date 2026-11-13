import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Gauge,
  Landmark,
  Map as MapIcon,
  Menu,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import { DataStatusTag } from './StatusLabel';

export type NavPageId =
  | 'overview'
  | 'spatial'
  | 'simulation'
  | 'vulnerability'
  | 'tolerance'
  | 'optimization'
  | 'village'
  | 'methodology';

export const NAV_ITEMS: Array<{
  id: NavPageId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'MARKET OVERVIEW', subtitle: 'Ringkasan Eksekutif', icon: Activity },
  { id: 'spatial', label: 'SPATIAL INTELLIGENCE', subtitle: 'Peta & Heatmap Desa', icon: MapIcon },
  { id: 'simulation', label: 'SCENARIO SIMULATION', subtitle: 'Simulasi Guncangan NPK', icon: Sliders },
  { id: 'vulnerability', label: 'VULNERABILITY ANALYSIS', subtitle: 'AHP, WLC & 5 Indikator', icon: BarChart3 },
  { id: 'tolerance', label: 'SHOCK TOLERANCE', subtitle: 'Batas Toleransi Harga', icon: Gauge },
  { id: 'optimization', label: 'BUDGET OPTIMIZATION', subtitle: '0-1 Knapsack APBD', icon: Landmark },
  { id: 'village', label: 'VILLAGE INTELLIGENCE', subtitle: 'Profil Kerentanan Desa', icon: Compass },
  { id: 'methodology', label: 'DATA & METHODOLOGY', subtitle: 'Sumber & Validasi CSV', icon: BookOpen },
];

interface AppShellProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  hasActiveSimulation: boolean;
  simulationLabel?: string;
  onResetSimulation: () => void;
  lastUpdated: string;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  hasActiveSimulation,
  simulationLabel,
  onResetSimulation,
  lastUpdated,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleSelectPage = (id: NavPageId) => {
    onNavigate(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0B111B] text-[#E8EEF5] flex flex-col lg:flex-row">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#111A27] border-r border-[#263548] min-h-screen sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-[#263548]">
          <div className="font-display text-lg font-bold tracking-tight text-[#E8EEF5]">
            SI-TANGGUH
          </div>
          <div className="text-xs text-[#91A1B3] mt-0.5">Kabupaten Sragen · IKD-SP</div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-left transition-colors ${
                  active
                    ? 'bg-[#1B2939] text-[#E8EEF5] border border-[#37BFD4]/40'
                    : 'text-[#91A1B3] hover:text-[#E8EEF5] hover:bg-[#162232] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#37BFD4]' : 'text-[#91A1B3]'}`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold tracking-wide truncate">{item.label}</div>
                  <div className="text-[11px] text-[#91A1B3] truncate">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#263548] space-y-2 text-xs text-[#91A1B3]">
          <div className="flex items-center justify-between gap-2">
            <span>Status Data</span>
            <DataStatusTag status="SYNTHETIC / DEMO" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Pembaruan</span>
            <span className="font-mono text-[#E8EEF5]">{lastUpdated}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[1000] lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#111A27] border-r border-[#263548] h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-4 border-b border-[#263548]">
              <div>
                <div className="font-display text-base font-bold text-[#E8EEF5]">SI-TANGGUH</div>
                <div className="text-xs text-[#91A1B3]">Kabupaten Sragen</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Tutup menu navigasi"
                className="p-2 rounded text-[#91A1B3] hover:text-[#E8EEF5] hover:bg-[#1B2939]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded text-left ${
                      active
                        ? 'bg-[#1B2939] text-[#E8EEF5] border border-[#37BFD4]/40'
                        : 'text-[#91A1B3] hover:bg-[#162232]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#37BFD4]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-[#91A1B3] truncate">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-[500] bg-[#111A27]/95 backdrop-blur-sm border-b border-[#263548] px-4 lg:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded border border-[#263548] text-[#E8EEF5] hover:bg-[#1B2939]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-mono text-[#37BFD4] truncate">
                SI-TANGGUH SRAGEN / {currentItem.label}
              </div>
              <div className="text-xs text-[#91A1B3] hidden sm:block truncate">
                Understanding Vulnerability. Simulating Resilience.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasActiveSimulation && (
              <button
                type="button"
                onClick={onResetSimulation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#F2A43A]/15 text-[#F2A43A] border border-[#F2A43A]/40 hover:bg-[#F2A43A]/25 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Simulasi</span>
              </button>
            )}
            {activePage !== 'simulation' && (
              <button
                type="button"
                onClick={() => onNavigate('simulation')}
                className="px-3.5 py-1.5 rounded text-xs font-semibold bg-[#F2A43A] text-[#0B111B] hover:bg-[#f5b459] transition-colors whitespace-nowrap shrink-0"
              >
                Simulasi Pasar
              </button>
            )}
          </div>
        </header>

        {/* Active Simulation vs Baseline Guard Banner */}
        {hasActiveSimulation && (
          <div className="bg-[#F2A43A]/10 border-b border-[#F2A43A]/35 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-[#E8EEF5]">
              <span className="font-mono font-bold text-[#F2A43A] mr-2">MODE SIMULASI</span>
              <span>
                Menampilkan proyeksi skenario sementara ({simulationLabel ?? 'Custom'}). Data
                baseline resmi tidak diubah.
              </span>
            </div>
            <button
              type="button"
              onClick={onResetSimulation}
              className="text-[#F2A43A] underline hover:no-underline font-medium"
            >
              Kembali ke Baseline
            </button>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
