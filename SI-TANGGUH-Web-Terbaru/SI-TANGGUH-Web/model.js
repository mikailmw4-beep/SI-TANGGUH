/* SI-TANGGUH model engine. Formulas ported from the supplied sitangguh.py pilot. */
(() => {
  'use strict';

  const DEFAULT_PARAMS = Object.freeze({
    yieldPadi: 6.56,
    yieldJagung: 5.93,
    hp: 4139,
    hkPadi: 8000,
    hkJagung: 5500,
    fbPadiIrigasi: 10.59 / 100,
    fbPadiTadah: 11.68 / 100,
    fbJagung: 10.97 / 100,
  });
  const INDICATORS = ['AR', 'FB', 'DEPENDENSI', 'GAP_SUBSIDI', 'KEMISKINAN'];
  const INDICATOR_LABELS = [
    'Tekanan biaya pupuk · keterjangkauan (AR)',
    'Tekanan biaya pupuk · beban biaya (FB)',
    'Ketergantungan pertanian (proksi)',
    'Akses pasokan (proksi cakupan subsidi)',
    'Kapasitas ekonomi (proksi kemiskinan)',
  ];
  // Matriks AHP 4 x 4 dari penilaian peneliti berbasis literatur (tanpa kuesioner):
  // urutan Tekanan, Ketergantungan, Akses, Kapasitas. Bobot Tekanan dibagi dua ke AR dan FB.
  const DEFAULT_AHP_MATRIX = Object.freeze([
    [1, 3, 3, 2], [1 / 3, 1, 1, 1 / 2], [1 / 3, 1, 1, 1 / 2], [1 / 2, 2, 2, 1],
  ]);
  const expandWeights = w4 => [w4[0] / 2, w4[0] / 2, w4[1], w4[2], w4[3]];
  const DEFAULT_WEIGHTS = Object.freeze(expandWeights(ahpWeights(DEFAULT_AHP_MATRIX).weights));
  const DEFAULT_AHP_CR = ahpWeights(DEFAULT_AHP_MATRIX).cr;

  function minMax(value, low, high) {
    if (value == null || !Number.isFinite(Number(value))) return null;
    if (!Number.isFinite(high - low) || Math.abs(high - low) < 1e-12) return 0;
    return Math.max(0, Math.min(1, (Number(value) - low) / (high - low)));
  }

  function uniqueDistrictRows(data) {
    const result = new Map();
    data.forEach(row => {
      if (!result.has(row.kecamatan)) result.set(row.kecamatan, row);
    });
    return [...result.values()];
  }

  function districtEstimates(districtRows, shock, params) {
    const out = new Map();
    districtRows.forEach(row => {
      const shareJagung = Number(row.shareJagung || 0);
      const shareTadah = Number(row.shareTadah || 0);
      const adjust = base => base * (1 + shock) / (1 + shock * base);
      const fbPadi = (1 - shareTadah) * adjust(params.fbPadiIrigasi)
        + shareTadah * adjust(params.fbPadiTadah);
      const fbJagung = adjust(params.fbJagung);
      const fbRaw = (1 - shareJagung) * fbPadi + shareJagung * fbJagung;
      const arRaw = (
        (1 - shareJagung) * params.hp / params.hkPadi
        + shareJagung * params.hp / params.hkJagung
      ) * (1 + shock);
      out.set(row.kecamatan, { arRaw, fbRaw });
    });
    return out;
  }

  function computeDataset(sourceRows, paramsInput = {}, weightsInput = DEFAULT_WEIGHTS, threshold = 0.66) {
    if (!Array.isArray(sourceRows) || !sourceRows.length) throw new Error('Data desa tidak tersedia.');
    if (!(threshold >= 0.30 && threshold <= 0.90)) throw new Error('Ambang kategori harus berada pada 0,30 sampai 0,90.');
    const params = { ...DEFAULT_PARAMS, ...paramsInput };
    ['hp', 'hkPadi', 'hkJagung', 'fbPadiIrigasi', 'fbPadiTadah', 'fbJagung'].forEach(k => {
      if (!(Number(params[k]) > 0) || !Number.isFinite(Number(params[k]))) throw new Error(`Parameter ${k} harus lebih besar dari nol.`);
    });
    if (!(params.yieldPadi > 0 && params.yieldJagung > 0)) throw new Error('Produktivitas harus lebih besar dari nol.');

    const w5 = Array.isArray(weightsInput) ? weightsInput.map(Number) : DEFAULT_WEIGHTS.slice();
    if (w5.length !== 5 || w5.some(v => !Number.isFinite(v) || v < 0) || w5.reduce((a, b) => a + b, 0) <= 0) {
      throw new Error('Bobot harus berisi lima angka non-negatif dengan jumlah positif.');
    }
    const w5sum = w5.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 5; i++) w5[i] /= w5sum;
    const w4raw = [w5[0], w5[1], w5[2], w5[4]];
    const w4sum = w4raw.reduce((a, b) => a + b, 0);
    const w4 = w4sum > 0 ? w4raw.map(v => v / w4sum) : [0.25, 0.25, 0.25, 0.25];

    const districtRows = uniqueDistrictRows(sourceRows);
    // Anchor normalization bounds to the published pilot defaults. This keeps each
    // user-edited price/cost parameter meaningful instead of rescaling the benchmark
    // together with the input (which would cancel common price changes).
    const reference0 = districtEstimates(districtRows, 0, DEFAULT_PARAMS);
    const reference100 = districtEstimates(districtRows, 1, DEFAULT_PARAMS);
    const arLow = Math.min(...[...reference0.values()].map(x => x.arRaw));
    const arHigh = Math.max(...[...reference100.values()].map(x => x.arRaw));
    const fbLow = Math.min(...[...reference0.values()].map(x => x.fbRaw));
    const fbHigh = Math.max(...[...reference100.values()].map(x => x.fbRaw));

    const depValues = sourceRows.map(r => Number(r.dependensiRaw)).filter(Number.isFinite);
    const ecoValues = sourceRows.map(r => Number(r.kemiskinanRaw)).filter(Number.isFinite);
    const gapValues = sourceRows.map(r => r.gapRaw).filter(v => v != null && Number.isFinite(Number(v))).map(Number);
    const depLow = Math.min(...depValues), depHigh = Math.max(...depValues);
    const ecoLow = Math.min(...ecoValues), ecoHigh = Math.max(...ecoValues);
    const gapLow = gapValues.length ? Math.min(...gapValues) : 0;
    const gapHigh = gapValues.length ? Math.max(...gapValues) : 0;

    const rowParts = sourceRows.map(row => ({
      ...row,
      dependensi: minMax(row.dependensiRaw, depLow, depHigh),
      kemiskinan: minMax(row.kemiskinanRaw, ecoLow, ecoHigh),
      gap: row.gapRaw == null ? null : minMax(row.gapRaw, gapLow, gapHigh),
    }));
    const scoresByShock4 = Array.from({ length: 201 }, () => new Array(sourceRows.length).fill(null));
    const scoresByShock5 = Array.from({ length: 201 }, () => new Array(sourceRows.length).fill(null));
    const shockComponents = [];

    for (let step = 0; step <= 200; step++) {
      const shock = step / 100;
      const districts = districtEstimates(districtRows, shock, params);
      const components = rowParts.map(row => {
        const district = districts.get(row.kecamatan);
        const ar = minMax(district?.arRaw, arLow, arHigh);
        const fb = minMax(district?.fbRaw, fbLow, fbHigh);
        const four = [ar, fb, row.dependensi, row.kemiskinan];
        const five = [ar, fb, row.dependensi, row.gap, row.kemiskinan];
        const score4 = four.every(v => v != null) ? four.reduce((sum, v, i) => sum + v * w4[i], 0) : null;
        const avail5 = five.map(v => v != null);
        const wsum5 = w5.reduce((sum, w, i) => sum + (avail5[i] ? w : 0), 0);
        const score5 = (avail5[0] && avail5[1] && avail5[2] && avail5[4] && wsum5 > 0) ? five.reduce((sum, v, i) => sum + (avail5[i] ? v * w5[i] : 0), 0) / wsum5 : null;
        return { ar, fb, score4, score5 };
      });
      shockComponents.push(components);
      components.forEach((c, i) => {
        scoresByShock4[step][i] = c.score4;
        scoresByShock5[step][i] = c.score5;
      });
    }

    const shocks = [10, 20, 30, 50, 100];
    return rowParts.map((row, i) => {
      const base = shockComponents[0][i];
      const fst = (matrix) => {
        const baseline = matrix[0][i];
        if (baseline == null) return { value: null, status: 'Data indikator tidak lengkap' };
        if (baseline > threshold) return { value: 0, status: 'Sudah melewati ambang pada kondisi dasar' };
        for (let step = 1; step <= 200; step++) {
          const score = matrix[step][i];
          if (score != null && score > threshold) {
            return { value: step, status: `Ambang pertama kali terlampaui pada +${step}%` };
          }
        }
        return { value: null, status: 'Tidak melewati ambang hingga +200%' };
      };
      const f4 = fst(scoresByShock4), f5 = fst(scoresByShock5);
      const shock4 = {}, shock5 = {};
      shocks.forEach(p => {
        shock4[String(p)] = scoresByShock4[p][i];
        shock5[String(p)] = scoresByShock5[p][i];
      });
      return {
        ...row,
        ar: base.ar,
        fb: base.fb,
        ikd4: scoresByShock4[0][i],
        ikd5: scoresByShock5[0][i],
        shock4,
        shock5,
        fst4: f4.value,
        fst4Status: f4.status,
        fst5: f5.value,
        fst5Status: f5.status,
        weightAR: w5[0],
        weightFB: w5[1],
        weightDependensi: w5[2],
        weightGap: w5[3],
        weightKemiskinan: w5[4],
        weightAR4: w4[0],
        weightFB4: w4[1],
        weightDependensi4: w4[2],
        weightKemiskinan4: w4[3],
        threshold,
      };
    });
  }

  function validateMatrix(matrix) {
    if (!Array.isArray(matrix) || matrix.length !== 4 || matrix.some(row => !Array.isArray(row) || row.length !== 4)) {
      throw new Error('Matriks AHP harus berukuran 4 × 4 (Tekanan, Ketergantungan, Akses, Kapasitas).');
    }
    const m = matrix.map(row => row.map(Number));
    if (m.some(row => row.some(v => !Number.isFinite(v) || v <= 0))) throw new Error('Semua elemen matriks AHP harus berupa angka positif.');
    for (let i = 0; i < 4; i++) {
      if (Math.abs(m[i][i] - 1) > 1e-6) throw new Error('Diagonal matriks AHP harus bernilai 1.');
      for (let j = i + 1; j < 4; j++) {
        if (Math.abs(m[i][j] * m[j][i] - 1) > 1e-5) throw new Error('Matriks AHP harus resiprokal: a(i,j) = 1/a(j,i).');
      }
    }
    return m;
  }

  function ahpWeights(matrix) {
    const m = validateMatrix(matrix);
    const n = m.length;
    let vector = new Array(n).fill(1 / n);
    for (let iteration = 0; iteration < 10000; iteration++) {
      const product = m.map(row => row.reduce((sum, value, j) => sum + value * vector[j], 0));
      const total = product.reduce((a, b) => a + b, 0);
      const next = product.map(value => value / total);
      const delta = Math.max(...next.map((value, i) => Math.abs(value - vector[i])));
      vector = next;
      if (delta < 1e-13) break;
    }
    const av = m.map(row => row.reduce((sum, value, j) => sum + value * vector[j], 0));
    const lambdaMax = av.reduce((sum, value, i) => sum + value / vector[i], 0) / n;
    const ci = Math.max(0, (lambdaMax - n) / (n - 1));
    const cr = ci / ({ 3: 0.58, 4: 0.90, 5: 1.12 }[n] || 1.12);
    return { weights: vector, lambdaMax, ci, cr };
  }

  function parseCSVMatrix(text) {
    const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const matrix = lines.map(line => line.split(/[;,\t]/).map(cell => Number(cell.trim())));
    return validateMatrix(matrix);
  }

  function aggregateAHP(matrices) {
    if (!Array.isArray(matrices) || !matrices.length) throw new Error('Unggah minimal satu matriks AHP.');
    const results = matrices.map(matrix => ahpWeights(matrix));
    const aggregate = Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => {
      const logs = matrices.map(matrix => Math.log(Number(matrix[i][j])));
      return Math.exp(logs.reduce((a, b) => a + b, 0) / logs.length);
    }));
    const combined = ahpWeights(aggregate);
    if (results.some(item => item.cr >= 0.10) || combined.cr >= 0.10) {
      throw new Error(`Rasio konsistensi (CR) minimal satu matriks atau agregat ≥ 0,10. CR agregat: ${combined.cr.toFixed(3)}. Bobot sama rata tetap digunakan.`);
    }
    return { ...combined, weights4: combined.weights, weights: expandWeights(combined.weights), individual: results, count: matrices.length };
  }

  window.SI_TANGGUH_MODEL = {
    DEFAULT_PARAMS,
    DEFAULT_WEIGHTS,
    DEFAULT_AHP_MATRIX,
    DEFAULT_AHP_CR,
    expandWeights,
    INDICATORS,
    INDICATOR_LABELS,
    computeDataset,
    validateMatrix,
    ahpWeights,
    parseCSVMatrix,
    aggregateAHP,
  };
})();
