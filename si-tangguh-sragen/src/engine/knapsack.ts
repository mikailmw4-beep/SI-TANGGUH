import {
  InterventionCatalogItem,
  OptimizationExcludedItem,
  OptimizationRequest,
  OptimizationResponse,
} from './types';

/**
 * Exact 0-1 Knapsack & Constrained Binary Integer Programming Solver.
 * Maximizes Z = sum(expected_impact_score * x_i)
 * Subject to:
 *   sum(total_cost_idr * x_i) <= available_budget_idr
 *   x_i in {0, 1}
 *   Optional geographic equity constraint: count_per_kecamatan <= max_interventions_per_kecamatan
 */
export function solveInterventionKnapsack(
  catalog: InterventionCatalogItem[],
  request: OptimizationRequest
): OptimizationResponse {
  const excluded: OptimizationExcludedItem[] = [];
  const eligible: InterventionCatalogItem[] = [];

  for (const item of catalog) {
    if (item.budget_year !== request.budget_year) {
      excluded.push({
        intervention: item,
        reason_code: 'BUDGET_YEAR_MISMATCH',
        reason_detail: `Tahun anggaran program (${item.budget_year}) berbeda dari tahun anggaran optimasi (${request.budget_year}).`,
      });
      continue;
    }

    if (
      request.selected_categories &&
      request.selected_categories.length > 0 &&
      !request.selected_categories.includes(item.category)
    ) {
      excluded.push({
        intervention: item,
        reason_code: 'CATEGORY_FILTERED',
        reason_detail: `Kategori "${item.category}" tidak termasuk dalam filter kategori terpilih.`,
      });
      continue;
    }

    if (
      item.cost_verification_status === 'MISSING' ||
      item.total_cost_idr === null ||
      item.total_cost_idr <= 0 ||
      item.expected_impact_score === null ||
      item.expected_impact_score <= 0
    ) {
      excluded.push({
        intervention: item,
        reason_code: 'MISSING_COST_OR_IMPACT',
        reason_detail:
          'Data biaya resmi atau estimasi dampak belum tersedia (null). Dikecualikan agar tidak mengarang angka biaya/dampak.',
      });
      continue;
    }

    if (
      item.cost_verification_status === 'PROVISIONAL_REFERENCE' &&
      !request.allow_provisional_costs
    ) {
      excluded.push({
        intervention: item,
        reason_code: 'UNVERIFIED_COST_EXCLUDED',
        reason_detail:
          'Biaya masih berstatus PROVISIONAL_REFERENCE dan opsi biaya provisional dinonaktifkan.',
      });
      continue;
    }

    eligible.push(item);
  }

  // Sort eligible items by impact-to-cost efficiency descending to tighten branch-and-bound pruning
  const sorted = [...eligible].sort((a, b) => {
    const ratioA = (a.expected_impact_score ?? 0) / (a.total_cost_idr ?? 1);
    const ratioB = (b.expected_impact_score ?? 0) / (b.total_cost_idr ?? 1);
    return ratioB - ratioA;
  });

  const budget = Math.max(0, request.available_budget_idr);
  const enforceEquity = request.enforce_kecamatan_equity;
  const maxPerKec = Math.max(1, request.max_interventions_per_kecamatan);

  let bestImpact = 0;
  let bestIndices: number[] = [];

  // Precompute suffix optimistic fractional upper bound helper
  function fractionalUpperBound(idx: number, remainingBudget: number): number {
    let bound = 0;
    let rem = remainingBudget;
    for (let i = idx; i < sorted.length && rem > 0; i++) {
      const cost = sorted[i].total_cost_idr!;
      const impact = sorted[i].expected_impact_score!;
      if (cost <= rem) {
        bound += impact;
        rem -= cost;
      } else {
        bound += impact * (rem / cost);
        break;
      }
    }
    return bound;
  }

  const currentSelection: number[] = [];
  const kecCounts: Record<string, number> = {};

  function branchAndBound(idx: number, currentCost: number, currentImpact: number) {
    if (currentImpact > bestImpact + 1e-9) {
      bestImpact = currentImpact;
      bestIndices = [...currentSelection];
    }
    if (idx >= sorted.length) return;

    const remBudget = budget - currentCost;
    if (currentImpact + fractionalUpperBound(idx, remBudget) <= bestImpact + 1e-9) {
      return;
    }

    const item = sorted[idx];
    const cost = item.total_cost_idr!;
    const impact = item.expected_impact_score!;
    const kec = item.kecamatan;
    const kecUsed = kecCounts[kec] ?? 0;

    // Branch 1: Include item i if budget and optional equity constraint allow
    if (currentCost + cost <= budget && (!enforceEquity || kecUsed < maxPerKec)) {
      currentSelection.push(idx);
      kecCounts[kec] = kecUsed + 1;
      branchAndBound(idx + 1, currentCost + cost, currentImpact + impact);
      kecCounts[kec] = kecUsed;
      currentSelection.pop();
    }

    // Branch 2: Exclude item i
    branchAndBound(idx + 1, currentCost, currentImpact);
  }

  branchAndBound(0, 0, 0);

  const selectedSet = new Set(bestIndices);
  const selected_interventions: InterventionCatalogItem[] = [];
  const selectedKecCounts: Record<string, number> = {};

  for (let i = 0; i < sorted.length; i++) {
    if (selectedSet.has(i)) {
      selected_interventions.push(sorted[i]);
      selectedKecCounts[sorted[i].kecamatan] = (selectedKecCounts[sorted[i].kecamatan] ?? 0) + 1;
    }
  }

  const totalAllocated = selected_interventions.reduce((s, it) => s + (it.total_cost_idr ?? 0), 0);

  for (let i = 0; i < sorted.length; i++) {
    if (selectedSet.has(i)) continue;
    const item = sorted[i];
    if (enforceEquity && (selectedKecCounts[item.kecamatan] ?? 0) >= maxPerKec) {
      excluded.push({
        intervention: item,
        reason_code: 'EQUITY_CAP_REACHED',
        reason_detail: `Batas pemerataan geografis tercapai untuk Kec. ${item.kecamatan} (maks. ${maxPerKec} intervensi).`,
      });
    } else if (totalAllocated + (item.total_cost_idr ?? 0) > budget) {
      excluded.push({
        intervention: item,
        reason_code: 'NOT_OPTIMAL_IN_KNAPSACK',
        reason_detail: `Sisa anggaran Rp ${(budget - totalAllocated).toLocaleString('id-ID')} tidak mencukupi atau kombinasi lain memberi rasio dampak-biaya lebih optimal.`,
      });
    } else {
      excluded.push({
        intervention: item,
        reason_code: 'NOT_OPTIMAL_IN_KNAPSACK',
        reason_detail: 'Kombinasi intervensi lain memberikan total dampak lebih tinggi.',
      });
    }
  }

  const kecMap: Record<
    string,
    { kecamatan: string; allocated_idr: number; interventions_count: number; total_impact: number }
  > = {};
  const villageSet = new Set<string>();
  let totalFarmers = 0;

  for (const item of selected_interventions) {
    villageSet.add(item.target_village_id);
    totalFarmers += item.estimated_beneficiary_farmers ?? 0;
    if (!kecMap[item.kecamatan]) {
      kecMap[item.kecamatan] = {
        kecamatan: item.kecamatan,
        allocated_idr: 0,
        interventions_count: 0,
        total_impact: 0,
      };
    }
    kecMap[item.kecamatan].allocated_idr += item.total_cost_idr ?? 0;
    kecMap[item.kecamatan].interventions_count += 1;
    kecMap[item.kecamatan].total_impact += item.expected_impact_score ?? 0;
  }

  return {
    solver_model: enforceEquity
      ? '0-1 Binary Integer Programming (Knapsack + Batas Pemerataan Kecamatan)'
      : '0-1 Knapsack (Maksimisasi Dampak di Bawah Batas Anggaran)',
    is_decision_support_only: true,
    request,
    available_budget_idr: budget,
    total_allocated_idr: totalAllocated,
    remaining_budget_idr: Math.max(0, budget - totalAllocated),
    budget_utilization_pct: budget > 0 ? Math.round((totalAllocated / budget) * 1000) / 10 : 0,
    total_expected_impact: Math.round(bestImpact * 1000) / 1000,
    covered_villages_count: villageSet.size,
    estimated_total_farmers_reached: totalFarmers,
    selected_interventions,
    excluded_interventions: excluded,
    kecamatan_allocation: Object.values(kecMap).sort((a, b) => b.allocated_idr - a.allocated_idr),
    disclaimer:
      'Hasil optimasi bersifat alat bantu keputusan (Decision Support), bukan instruksi belanja publik otomatis. Keputusan anggaran daerah tetap memerlukan verifikasi teknis OPD terkait, musrenbang, dan DPA APBD Kabupaten Sragen.',
  };
}
