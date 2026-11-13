import { useCallback, useEffect, useState } from 'react';
import { AppShell, NavPageId } from './components/AppShell';
import { MarketOverviewPage } from './pages/MarketOverviewPage';
import { SpatialIntelligencePage } from './pages/SpatialIntelligencePage';
import { ScenarioSimulationPage } from './pages/ScenarioSimulationPage';
import { VulnerabilityAnalysisPage } from './pages/VulnerabilityAnalysisPage';
import { ShockTolerancePage } from './pages/ShockTolerancePage';
import { BudgetOptimizationPage } from './pages/BudgetOptimizationPage';
import { VillageIntelligencePage } from './pages/VillageIntelligencePage';
import { DataMethodologyPage } from './pages/DataMethodologyPage';
import { apiClient, OverviewResponse } from './services/api';
import {
  ShockToleranceResult,
  SimulationParams,
  SimulationResponse,
  VillageComputedResult,
} from './engine/types';

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [villages, setVillages] = useState<VillageComputedResult[]>([]);
  const [shockResults, setShockResults] = useState<ShockToleranceResult[]>([]);
  const [shockThreshold, setShockThreshold] = useState<number>(0.5);
  const [methodology, setMethodology] = useState<any>(null);
  const [selectedVillageId, setSelectedVillageId] = useState<string>('SRG-JNR-01');

  const [activeSimulation, setActiveSimulation] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simError, setSimError] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ov, vRes, shockRes, methRes] = await Promise.all([
        apiClient.getOverview(),
        apiClient.getVillages(),
        apiClient.getShockTolerance(),
        apiClient.getMethodology(),
      ]);
      setOverview(ov);
      setVillages(vRes.villages);
      setShockResults(shockRes.results);
      setShockThreshold(shockRes.high_threshold);
      setMethodology(methRes);
      if (vRes.villages.length > 0) {
        setSelectedVillageId((prev) =>
          vRes.villages.some((v) => v.village_id === prev) ? prev : vRes.villages[0].village_id
        );
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data SI-TANGGUH.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    apiClient.recordVisit(activePage).catch(() => {});
  }, [activePage]);

  const handleRunSimulation = async (params: SimulationParams) => {
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await apiClient.runSimulation(params);
      setActiveSimulation(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Gagal menghitung simulasi pasar.');
    } finally {
      setSimLoading(false);
    }
  };

  const handleResetSimulation = () => {
    setActiveSimulation(null);
    setSimError(null);
  };

  const handleOpenVillage = (villageId: string) => {
    setSelectedVillageId(villageId);
    setActivePage('village');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B111B] text-[#E8EEF5] p-6 space-y-4">
        <div className="max-w-[1440px] mx-auto space-y-4 animate-pulse">
          <div className="h-12 bg-[#162232] border border-[#263548] rounded" />
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-24 bg-[#162232] border border-[#263548] rounded" />
            ))}
          </div>
          <div className="h-[440px] bg-[#162232] border border-[#263548] rounded" />
        </div>
      </div>
    );
  }

  if (loadError || !overview || !methodology) {
    return (
      <div className="min-h-screen bg-[#0B111B] text-[#E8EEF5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#162232] border border-[#E45D5D]/50 rounded p-6 space-y-4 text-center">
          <h1 className="font-display text-lg font-bold text-[#E45D5D]">
            Koneksi Backend Terputus
          </h1>
          <p className="text-xs text-[#91A1B3]">
            {loadError ?? 'Data analitik SI-TANGGUH gagal dimuat dari API /api/v1.'}
          </p>
          <button
            type="button"
            onClick={loadInitialData}
            className="px-4 py-2 rounded text-xs font-semibold bg-[#37BFD4] text-[#0B111B]"
          >
            Muat Ulang Data
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      hasActiveSimulation={Boolean(activeSimulation)}
      simulationLabel={activeSimulation?.scenario_name}
      onResetSimulation={handleResetSimulation}
      lastUpdated={overview.metadata.last_updated}
    >
      {activePage === 'overview' && (
        <MarketOverviewPage
          overview={overview}
          baselineVillages={villages}
          activeSimulation={activeSimulation}
          onRunSimulation={handleRunSimulation}
          onResetSimulation={handleResetSimulation}
          onOpenVillage={handleOpenVillage}
          simLoading={simLoading}
        />
      )}

      {activePage === 'spatial' && (
        <SpatialIntelligencePage
          baselineVillages={villages}
          activeSimulation={activeSimulation}
          kecamatans={overview.kecamatans}
          geojsonAvailable={overview.metadata.geojson_available}
          geojsonNotice={overview.metadata.geojson_notice}
          onOpenVillage={handleOpenVillage}
        />
      )}

      {activePage === 'simulation' && (
        <ScenarioSimulationPage
          baselineVillages={villages}
          activeSimulation={activeSimulation}
          officialHetIdrKg={overview.metadata.official_npk_het_idr_kg}
          onRunSimulation={handleRunSimulation}
          onResetSimulation={handleResetSimulation}
          simLoading={simLoading}
          simError={simError}
        />
      )}

      {activePage === 'vulnerability' && <VulnerabilityAnalysisPage methodology={methodology} />}

      {activePage === 'tolerance' && (
        <ShockTolerancePage
          results={shockResults}
          highThreshold={shockThreshold}
          onOpenVillage={handleOpenVillage}
        />
      )}

      {activePage === 'optimization' && <BudgetOptimizationPage />}

      {activePage === 'village' && (
        <VillageIntelligencePage
          villages={villages}
          selectedVillageId={selectedVillageId}
          onSelectVillage={setSelectedVillageId}
          activeSimulation={activeSimulation}
        />
      )}

      {activePage === 'methodology' && <DataMethodologyPage />}
    </AppShell>
  );
}
