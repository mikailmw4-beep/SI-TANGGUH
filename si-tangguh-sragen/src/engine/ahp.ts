import { AHPResult, AHPWeights, IndicatorKey } from './types';

export const INDICATOR_ORDER: IndicatorKey[] = ['AR', 'FB', 'AD', 'SA', 'EC'];

export const INDICATOR_META: Record<
  IndicatorKey,
  { nameId: string; nameEn: string; formula: string; direction: 'positive' | 'inverse'; unit: string }
> = {
  AR: {
    nameId: 'Keterjangkauan Pupuk',
    nameEn: 'Fertilizer Affordability',
    formula: 'AR = HP / HK',
    direction: 'positive',
    unit: 'rasio',
  },
  FB: {
    nameId: 'Beban Biaya Pupuk',
    nameEn: 'Fertilizer Cost Burden',
    formula: 'FB = (BP / BT) × 100%',
    direction: 'positive',
    unit: '%',
  },
  AD: {
    nameId: 'Ketergantungan Pertanian',
    nameEn: 'Agricultural Dependency',
    formula: 'Proporsi RT/unit ekonomi sektor pertanian',
    direction: 'positive',
    unit: '%',
  },
  SA: {
    nameId: 'Keterbatasan Akses Pasokan',
    nameEn: 'Supply Accessibility',
    formula: 'Waktu tempuh jaringan jalan ke pengecer terdekat',
    direction: 'positive',
    unit: 'menit',
  },
  EC: {
    nameId: 'Kapasitas Ekonomi Masyarakat',
    nameEn: 'Economic Capacity',
    formula: 'Indeks kapasitas adaptif sosial-ekonomi desa',
    direction: 'inverse',
    unit: 'indeks',
  },
};

/**
 * Saaty Random Consistency Index (RI) lookup table for matrix sizes 1..10.
 * For n = 5 indicators, RI = 1.12.
 */
const SAATY_RI: Record<number, number> = {
  1: 0.0,
  2: 0.0,
  3: 0.58,
  4: 0.9,
  5: 1.12,
  6: 1.24,
  7: 1.32,
  8: 1.41,
  9: 1.45,
  10: 1.49,
};

/**
 * PROVISIONAL DEMO MATRIX — NOT VALIDATED EXPERT RESEARCH WEIGHTS.
 * Used strictly in DEMO MODE until domain experts in Kabupaten Sragen
 * complete official AHP pairwise questionnaires.
 * Order: [AR, FB, AD, SA, EC]
 */
export const DEFAULT_PROVISIONAL_AHP_MATRIX: number[][] = [
  [1, 1, 2, 3, 2],
  [1, 1, 2, 3, 2],
  [0.5, 0.5, 1, 2, 1],
  [1 / 3, 1 / 3, 0.5, 1, 0.5],
  [0.5, 0.5, 1, 2, 1],
];

export function calculateAHP(matrix: number[][]): AHPResult {
  const n = INDICATOR_ORDER.length;
  const warnings: string[] = [];

  if (!Array.isArray(matrix) || matrix.length !== n || matrix.some((r) => !Array.isArray(r) || r.length !== n)) {
    throw new Error(`Matriks AHP harus berukuran ${n}x${n} sesuai 5 indikator IKD-SP.`);
  }

  let isValidReciprocal = true;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const val = matrix[i][j];
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
        throw new Error(`Nilai perbandingan berpasangan pada (${i + 1}, ${j + 1}) harus bilangan positif.`);
      }
      if (i === j && Math.abs(val - 1) > 1e-6) {
        isValidReciprocal = false;
        warnings.push(`Diagonal utama (${i + 1}, ${i + 1}) harus bernilai 1.`);
      }
      if (i < j) {
        const reciprocal = matrix[j][i];
        if (Math.abs(val * reciprocal - 1) > 0.05) {
          isValidReciprocal = false;
          warnings.push(
            `Pasangan (${INDICATOR_ORDER[i]}, ${INDICATOR_ORDER[j]}) tidak resiprokal: ${val.toFixed(3)} × ${reciprocal.toFixed(3)} ≠ 1.`
          );
        }
      }
    }
  }

  // Geometric mean per row (Saaty log-least-squares / robust eigenvector approximation)
  const geoMeans = matrix.map((row) => {
    const prod = row.reduce((acc, v) => acc * v, 1);
    return Math.pow(prod, 1 / n);
  });
  const geoSum = geoMeans.reduce((acc, v) => acc + v, 0);
  const weightVector = geoMeans.map((v) => v / geoSum);

  // Principal eigenvalue: lambdaMax = (1/n) * sum((A * w)_i / w_i)
  let lambdaSum = 0;
  for (let i = 0; i < n; i++) {
    let awi = 0;
    for (let j = 0; j < n; j++) {
      awi += matrix[i][j] * weightVector[j];
    }
    lambdaSum += awi / weightVector[i];
  }
  const lambdaMax = lambdaSum / n;
  const ci = n > 1 ? Math.max(0, (lambdaMax - n) / (n - 1)) : 0;
  const ri = SAATY_RI[n] ?? 1.12;
  const cr = ri > 0 ? ci / ri : 0;
  const isConsistent = cr < 0.1 && isValidReciprocal;

  if (cr >= 0.1) {
    warnings.push(
      `Consistency Ratio (CR = ${(cr * 100).toFixed(2)}%) melebihi batas toleransi 10% (0.10). Matriks perbandingan berpasangan tidak konsisten.`
    );
  }

  const weights: AHPWeights = {
    AR: weightVector[0],
    FB: weightVector[1],
    AD: weightVector[2],
    SA: weightVector[3],
    EC: weightVector[4],
  };

  return {
    matrix,
    indicators: INDICATOR_ORDER,
    weights,
    lambdaMax,
    ci,
    ri,
    cr,
    isConsistent,
    isValidReciprocal,
    warnings,
    modeLabel: 'PROVISIONAL',
  };
}
