(() => {
  'use strict';

  const DATA = Array.isArray(window.SI_TANGGUH_DATA) ? window.SI_TANGGUH_DATA : [];
  const STORAGE_KEYS = { data: 'sitangguh.data.v1', dataMeta: 'sitangguh.dataMeta.v1', scenarios: 'sitangguh.scenarios.v1', kiosks: 'sitangguh.kiosks.v1' };
  const readLocalJSON = (key, fallback) => { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; } catch (_) { return fallback; } };
  const writeLocalJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };
  let BASE_DATA = DATA.map(row => ({ ...row }));
  let dataMeta = { source: 'Dataset bawaan SI-TANGGUH', importedAt: null, filename: '', rows: BASE_DATA.length, note: 'Baseline paket SI-TANGGUH Tahap 4' };
  const persistedData = readLocalJSON(STORAGE_KEYS.data, null);
  if (Array.isArray(persistedData) && persistedData.length === DATA.length && validateBaseDataset(persistedData, false).valid) BASE_DATA = persistedData;
  const persistedMeta = readLocalJSON(STORAGE_KEYS.dataMeta, null);
  if (persistedMeta && typeof persistedMeta === 'object') dataMeta = { ...dataMeta, ...persistedMeta, rows: BASE_DATA.length };
  const MODEL = window.SI_TANGGUH_MODEL;
  let CURRENT_DATA = [];
  const SHOCKS = [0, 10, 20, 30, 50, 100];
  const $ = (id) => document.getElementById(id);
  const fmt = (n, digits = 3) => Number.isFinite(Number(n)) ? Number(n).toFixed(digits).replace('.', ',') : '—';
  const fmtInt = (n) => Math.round(n).toLocaleString('id-ID');
  const fmtPct = (n, digits = 1) => Number.isFinite(Number(n)) ? `${Number(n).toFixed(digits).replace('.', ',')}%` : '—';
  function normName(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''); }
  const safe = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const selectedShockFromIndex = (value) => SHOCKS[Math.max(0, Math.min(SHOCKS.length - 1, Number(value) || 0))];
  const AHP_DEFAULT_STATUS = 'AHP berbasis literatur aktif · CR 0,004 · Tekanan 45,5% · Ketergantungan 14,1% · Akses 14,1% · Kapasitas 26,3%. Menunggu tinjauan pembimbing.';
  const state = { model: 5, threshold: 0.66, shock: 30, coverageUplift: 10, compareShock: 50, compareCoverage: 10, sensitivityWeights5: [23,23,14,14,26], page: 'map', mapMetric: 'ikd', mapLevel: 'village', selectedDistrict: '', selectedVillageKey: null, params: { ...((MODEL && MODEL.DEFAULT_PARAMS) || {}) }, weights5: (MODEL && MODEL.DEFAULT_WEIGHTS ? MODEL.DEFAULT_WEIGHTS.slice() : [0.2,0.2,0.2,0.2,0.2]), ahpMode: 'AHP', ahpStatus: AHP_DEFAULT_STATUS, ahpCR: (MODEL && MODEL.DEFAULT_AHP_CR) || 0.004, ahpCount: 1 };
  const charts = {};
  let comparisonRowsCache = [], priorityRowsCache = [], sensitivityRowsCache = [];
  let map = null, districtLayer = null, regencyLayer = null, villageLayer = null, kioskLayer = null, mapLayerControl = null, mapBounds = null, mapReady = false;
  const initialKiosks = readLocalJSON(STORAGE_KEYS.kiosks, []);
  const initialScenarios = readLocalJSON(STORAGE_KEYS.scenarios, []);
  let kioskRecords = (Array.isArray(initialKiosks) ? initialKiosks : []).filter(k => Number.isFinite(Number(k.latitude)) && Number(k.latitude) >= -90 && Number(k.latitude) <= 90 && Number.isFinite(Number(k.longitude)) && Number(k.longitude) >= -180 && Number(k.longitude) <= 180), villageSpatialFeatures = [], spatialAccessRowsCache = [];
  let savedScenarios = (Array.isArray(initialScenarios) ? initialScenarios : []).filter(item => item && item.id && item.config);
  let operationsRowsCache = [];
  const mapMetricMeta = {
    ikd: { label: 'IKD-SP', title: 'Kerentanan IKD-SP', unit: '', reverse: false },
    ikp: { label: 'IKP FSVA', title: 'Ketahanan pangan IKP FSVA', unit: ' poin', reverse: true },
    coverageGap: { label: 'Akses pasokan (proksi cakupan subsidi)', title: 'Akses pasokan (proksi cakupan subsidi)', unit: '%', reverse: false },
    fst: { label: 'FST', title: 'Toleransi terhadap guncangan harga pupuk', unit: '%', reverse: true },
  };

  if (!DATA.length || !MODEL) {
    document.body.innerHTML = '<main style="font-family:Arial;padding:32px"><h1>Data SI-TANGGUH tidak ditemukan</h1><p>Pastikan file <code>data.js</code> dan <code>model.js</code> berada satu folder dengan <code>index.html</code>.</p></main>';
    return;
  }

  const getScore = (row, shock = state.shock, model = state.model) => {
    const base = model === 5 ? row.ikd5 : row.ikd4;
    if (shock === 0) return base;
    return row[`shock${model}`]?.[String(shock)] ?? null;
  };
  const getCategory = (score) => {
    if (score == null || !Number.isFinite(Number(score))) return 'NA';
    if (score > state.threshold) return 'Tinggi';
    if (score > 0.33) return 'Sedang';
    return 'Rendah';
  };
  const getFst = (row, model = state.model) => model === 5 ? row.fst5 : row.fst4;
  const getFstStatus = (row, model = state.model) => model === 5 ? row.fst5Status : row.fst4Status;
  const activeRows = () => CURRENT_DATA.filter(r => (state.model === 5 ? r.ikd5 != null : r.ikd4 != null));
  const mean = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const scoreValues = (rows, shock = state.shock) => rows.map(r => getScore(r, shock)).filter(v => v != null && Number.isFinite(Number(v))).map(Number);
  const scenarioLabels = (p) => p === 0 ? 'Dasar' : `+${p}%`;
  const scenarioKey = (shock) => shock === 0 ? `ikd${state.model}` : `shock${state.model}`;

  function aggregateDistricts(rows = activeRows(), shock = state.shock) {
    const groups = new Map();
    rows.forEach(row => {
      const score = getScore(row, shock);
      if (score == null) return;
      if (!groups.has(row.kecamatan)) groups.set(row.kecamatan, []);
      groups.get(row.kecamatan).push({ row, score: Number(score) });
    });
    return [...groups.entries()].map(([name, items]) => {
      const scores = items.map(x => x.score);
      const cats = items.map(x => getCategory(x.score));
      const fsts = items.map(x => getFst(x.row)).filter(x => x != null).map(Number);
      return {
        name, mean: mean(scores), count: items.length,
        low: cats.filter(x => x === 'Rendah').length,
        medium: cats.filter(x => x === 'Sedang').length,
        high: cats.filter(x => x === 'Tinggi').length,
        meanFst: fsts.length ? mean(fsts) : null,
      };
    }).sort((a, b) => b.mean - a.mean);
  }

  function categoryClass(category) {
    return category === 'Tinggi' ? 'high' : category === 'Sedang' ? 'medium' : 'low';
  }
  function riskPill(category) {
    return `<span class="risk-pill risk-${categoryClass(category)}">${category.toUpperCase()}</span>`;
  }
  function setText(id, value) { const el = $(id); if (el) el.textContent = value; }

  function renderOverview() {
    const rows = activeRows();
    const scores = scoreValues(rows, 0);
    const scenarioScores = scoreValues(rows, state.shock);
    const high = scenarioScores.filter(v => v > state.threshold).length;
    const mediumCount = scenarioScores.filter(v => v > 0.33 && v <= state.threshold).length;
    const lowCount = scenarioScores.filter(v => v <= 0.33).length;
    const baseMean = mean(scores), scenarioMean = mean(scenarioScores);
    setText('kpiVillages', fmtInt(rows.length));
    setText('kpiMean', fmt(baseMean));
    setText('kpiMeanFoot', 'Nilai kondisi dasar');
    setText('kpiScenario', fmt(scenarioMean));
    setText('kpiScenarioFoot', `Pada kenaikan ${scenarioLabels(state.shock)}`);
    setText('kpiHigh', fmtInt(high));
    setText('kpiHighFoot', `Ambang > ${fmt(state.threshold, 2)}`);
    setText('overviewScenario', state.shock === 0 ? 'Kondisi dasar' : `Kenaikan +${state.shock}%`);
    setText('overviewModel', `IKD-SP · ${state.model === 5 ? 4 : 3} indikator`);
    setText('donutTotal', fmtInt(rows.length));
    const counts = [lowCount, mediumCount, high];
    const categoryColors = ['#8DB36B', '#E3B23C', '#D2603A'];
    setHTML('categoryLegend', ['Rendah', 'Sedang', 'Tinggi'].map((label, i) => `<div class="legend-item"><i class="legend-dot" style="background:${categoryColors[i]}"></i>${label} <b>${counts[i]}</b></div>`).join(''));
    createChart('categoryChart', {
      type: 'doughnut', data: { labels: ['Rendah', 'Sedang', 'Tinggi'], datasets: [{ data: counts, backgroundColor: categoryColors, borderWidth: 0, hoverOffset: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '74%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.label}: ${fmtInt(c.raw)} desa` } } } }
    });
    const scenarioAverages = SHOCKS.map(p => mean(scoreValues(rows, p)));
    createChart('scenarioChart', {
      type: 'line', data: { labels: SHOCKS.map(scenarioLabels), datasets: [{ data: scenarioAverages, borderColor: '#1B92E2', backgroundColor: 'rgba(27,146,226,.10)', fill: true, tension: .34, borderWidth: 2.5, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: '#1B92E2', pointBorderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `Rata-rata IKD-SP: ${fmt(c.raw)}` } } }, scales: { x: { grid: { display: false }, ticks: { color: '#93a0ae', font: { size: 9 } } }, y: { min: 0, max: 1, grid: { color: '#edf1f4' }, ticks: { color: '#93a0ae', font: { size: 8 }, callback: v => Number(v).toFixed(1).replace('.', ',') } } } }
    });
    const top = rows.slice().sort((a, b) => Number(getScore(b) ?? -1) - Number(getScore(a) ?? -1)).slice(0, 9);
    setHTML('topVillageBody', top.map((r, i) => {
      const score = getScore(r), fst = getFst(r);
      return `<tr><td>${String(i + 1).padStart(2, '0')}</td><td><div class="village-name">${safe(r.desa)}</div><div class="district-name">${safe(r.kecamatan)}</div></td><td class="num-cell">${fmt(score)}</td><td>${riskPill(getCategory(score))}</td><td class="num-cell">${fst == null ? (getFstStatus(r).includes('Tidak melewati') ? '>100%' : '—') : `+${fmt(fst, 0)}%`}</td></tr>`;
    }).join(''));
    const district = aggregateDistricts(rows).slice(0, 6);
    const max = Math.max(...district.map(d => d.mean), 0.001);
    setHTML('districtBars', district.map(d => `<div class="district-bar-item"><span class="district-bar-name">${safe(d.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${(d.mean / max * 100).toFixed(1)}%"></div></div><span class="district-bar-value">${fmt(d.mean)}</span></div>`).join(''));
  }

  function setHTML(id, html) { const el = $(id); if (el) el.innerHTML = html; }

  function createChart(id, config) {
    const canvas = $(id);
    if (!canvas || !window.Chart) return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(canvas, config);
  }

  function syncModelControls() {
    setText('modelHelp', state.model === 4 ? 'Seluruh 208 desa/kelurahan' : 'Desa dengan catatan cakupan subsidi ST2023');
    setText('thresholdLabel', fmt(state.threshold, 2));
    setText('shockLabel', state.shock === 0 ? 'Dasar' : `+${state.shock}%`);
    $('modelSelect').value = String(state.model);
    $('thresholdInput').value = String(state.threshold);
    const index = SHOCKS.indexOf(state.shock);
    $('shockInput').value = String(index < 0 ? 0 : index);
    $('simShockInput').value = String(index < 0 ? 0 : index);
    setText('simShockBig', state.shock === 0 ? 'Kondisi dasar' : `+${state.shock}%`);
    setText('simScenarioTitle', state.shock === 0 ? 'Kondisi dasar' : `+${state.shock}%`);
    setText('simShockBig', state.shock === 0 ? 'Dasar' : `+${state.shock}%`);
    document.querySelectorAll('[data-shock]').forEach(btn => btn.classList.toggle('selected', Number(btn.dataset.shock) === state.shock));
    document.querySelectorAll('[data-shock]').forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.shock) === state.shock)));
    document.querySelectorAll('.shock-pills button').forEach(btn => btn.textContent = btn.dataset.shock === '0' ? 'Dasar' : btn.dataset.shock);
  }

  function indicatorInfo(row) {
    const items = [
      { key: 'ar', label: 'Keterjangkauan pupuk (AR)', description: 'harga input dibanding nilai jual komoditas', recommendation: 'Evaluasi sensitivitas harga input terhadap nilai jual hasil panen.' },
      { key: 'fb', label: 'Beban biaya pupuk (FB)', description: 'porsi biaya pupuk dalam biaya usaha tani', recommendation: 'Evaluasi efisiensi input dan struktur biaya produksi usaha tani.' },
      { key: 'dependensi', label: 'Ketergantungan pertanian (proksi)', description: 'proksi ketergantungan pada sektor pertanian', recommendation: 'Pertimbangkan diversifikasi sumber pendapatan dan penguatan usaha non-pertanian.' },
      { key: 'gap', label: 'Akses pasokan (proksi cakupan subsidi)', description: 'proksi rumah tangga pengguna pupuk yang belum tercakup subsidi', recommendation: 'Evaluasi jangkauan program dan ketepatan sasaran penerima subsidi.' },
      { key: 'kemiskinan', label: 'Kapasitas ekonomi (proksi kemiskinan)', description: 'proksi rasio penduduk miskin Desil 1', recommendation: 'Pertimbangkan penguatan kapasitas ekonomi dan akses sumber pendapatan alternatif.' },
    ].filter(x => x.key !== 'gap' || (state.model === 5 && row.gap != null));
    return items.filter(x => row[x.key] != null).map(x => ({ ...x, value: Number(row[x.key]) }));
  }

  function renderProfile() {
    const rows = activeRows();
    const districtList = [...new Set(rows.map(r => r.kecamatan))].sort((a, b) => a.localeCompare(b, 'id'));
    const districtSelect = $('districtSelect');
    if (!districtSelect) return;
    const options = ['<option value="">Seluruh Kabupaten Sragen</option>', ...districtList.map(d => `<option value="${safe(d)}">${safe(d)}</option>`)].join('');
    if (districtSelect.dataset.built !== 'yes') { districtSelect.innerHTML = options; districtSelect.dataset.built = 'yes'; }
    districtSelect.value = state.selectedDistrict;
    const villageRows = rows.filter(r => !state.selectedDistrict || r.kecamatan === state.selectedDistrict);
    const sortedVillages = villageRows.slice().sort((a, b) => Number(getScore(b) ?? -1) - Number(getScore(a) ?? -1));
    let selected = sortedVillages.find(r => `${normName(r.kecamatan)}|${normName(r.desa)}` === state.selectedVillageKey);
    if (!selected) selected = sortedVillages[0];
    if (selected) state.selectedVillageKey = `${normName(selected.kecamatan)}|${normName(selected.desa)}`;
    const villageSelect = $('villageSelect');
    villageSelect.innerHTML = sortedVillages.map(r => `<option value="${normName(r.kecamatan)}|${normName(r.desa)}">${safe(r.desa)}</option>`).join('');
    if (selected) villageSelect.value = `${normName(selected.kecamatan)}|${normName(selected.desa)}`;
    if (!selected) return;
    const score = getScore(selected), category = getCategory(score), fst = getFst(selected);
    setText('profileScore', fmt(score));
    setText('profileCategory', category.toUpperCase());
    $('profileCategory').className = `category-badge ${categoryClass(category)}`;
    setText('profileFst', fst == null ? (getFstStatus(selected).includes('Tidak melewati') ? '>+200%' : '—') : `+${fmt(fst, 0)}%`);
    setText('profileCoverage', selected.coverage == null ? 'Tidak tersedia' : fmtPct(selected.coverage * 100, 0));
    const indicators = indicatorInfo(selected);
    const driver = indicators.slice().sort((a, b) => b.value - a.value)[0];
    setHTML('indicatorBars', indicators.map(it => `<div class="indicator-item"><div class="indicator-top"><span>${it.label}</span><strong>${fmt(it.value, 2)}</strong></div><div class="indicator-track"><div class="indicator-fill" style="width:${Math.max(0, Math.min(100, it.value * 100))}%"></div></div></div>`).join(''));
    setText('insightTitle', driver ? `Faktor relatif tertinggi: ${driver.label}` : 'Faktor dominan');
    setText('insightText', driver ? driver.recommendation : 'Indikator belum tersedia untuk profil yang dipilih.');
    renderDistrictStats(state.selectedDistrict);
    if (mapReady) renderSpatialAccess();
  }

  function renderDistrictStats(name) {
    const rows = activeRows();
    const allStats = aggregateDistricts(rows).reduce((acc, item) => { acc[item.name] = item; return acc; }, {});
    const stats = name ? allStats[name] : null;
    setText('districtTitle', name ? `Kecamatan ${name}` : 'Seluruh Kabupaten Sragen');
    const vals = stats ? [
      ['Rata-rata IKD-SP', fmt(stats.mean)], ['Desa dianalisis', fmtInt(stats.count)], ['Kategori tinggi', fmtInt(stats.high)], ['Rata-rata FST', stats.meanFst == null ? '—' : fmtPct(stats.meanFst, 0)]
    ] : [
      ['Kecamatan', fmtInt(Object.keys(allStats).length)], ['Desa dianalisis', fmtInt(rows.length)], ['Kategori tinggi', fmtInt(rows.filter(r => getCategory(getScore(r)) === 'Tinggi').length)], ['Rata-rata IKD-SP', fmt(mean(scoreValues(rows)))]
    ];
    setHTML('districtStats', vals.map(v => `<div class="district-stat"><span>${v[0]}</span><strong>${v[1]}</strong></div>`).join(''));
  }

  function setSelectedDistrict(name, zoom = false) {
    state.selectedDistrict = name || '';
    state.selectedVillageKey = null;
    renderProfile();
    if (zoom && districtLayer && map) {
      let target = null;
      districtLayer.eachLayer(layer => {
        if (normName(featureDistrictName(layer.feature)) === normName(name)) target = layer;
      });
      if (target) map.fitBounds(target.getBounds().pad(0.14), { maxZoom: 13 });
    }
    if (districtLayer) updateMapStyles();
  }

  function mapMetricValue(row) {
    if (!row) return null;
    if (state.mapMetric === 'ikd') return getScore(row, state.shock);
    if (state.mapMetric === 'ikp') return row.ikp == null ? null : Number(row.ikp);
    if (state.mapMetric === 'coverageGap') return row.coverage == null ? null : (1 - Number(row.coverage)) * 100;
    if (state.mapMetric === 'fst') {
      const fst = getFst(row);
      if (fst != null) return Number(fst);
      // Right-censored: the model did not cross the high-risk threshold up to +100% price shock.
      return String(getFstStatus(row) || '').includes('Tidak melewati') ? 200 : null;
    }
    return null;
  }

  function mapRiskValue(value) {
    const meta = mapMetricMeta[state.mapMetric] || mapMetricMeta.ikd;
    return meta.reverse ? -Number(value) : Number(value);
  }

  function mapMetricText(value) {
    if (value == null || !Number.isFinite(Number(value))) return 'Tidak tersedia';
    const meta = mapMetricMeta[state.mapMetric] || mapMetricMeta.ikd;
    if (state.mapMetric === 'ikd') return fmt(value);
    if (state.mapMetric === 'fst' && Number(value) >= 200) return '≥200%';
    return `${fmt(value, state.mapMetric === 'ikp' ? 2 : 1)}${meta.unit}`;
  }

  function featureDistrictName(feature) {
    const p = feature?.properties || {};
    return p.WADMKC || p.wadmkc || p.NAMOBJ || p.namobj || 'Kecamatan';
  }

  function featureKecamatanName(feature) {
    const p = feature?.properties || {};
    return p.WADMKC || p.wadmkc || p.WIADKC || p.wiadkc || '';
  }

  function featureVillageName(feature) {
    const p = feature?.properties || {};
    return p.WADMKD || p.wadmkd || p.NAMOBJ || p.namobj || '';
  }

  function featureVillageKey(feature) {
    return `${normName(featureKecamatanName(feature))}|${normName(featureVillageName(feature))}`;
  }

  function rowLookup() {
    return new Map(CURRENT_DATA.map(row => [`${normName(row.kecamatan)}|${normName(row.desa)}`, row]));
  }

  function buildVillageFeatureIndex() {
    if (!villageLayer) return;
    const lookup = rowLookup();
    const next = [];
    villageLayer.eachLayer(layer => {
      if (!layer.feature || !layer.getBounds) return;
      const key = featureVillageKey(layer.feature);
      const bounds = layer.getBounds();
      if (!bounds || !bounds.isValid()) return;
      next.push({ layer, feature: layer.feature, key, row: lookup.get(key) || null, center: bounds.getCenter() });
    });
    villageSpatialFeatures = next;
    const matched = next.filter(item => item.row && item.row.ikd4 != null).length;
    setText('mapBoundaryCount', `${fmtInt(next.length)} poligon desa`);
    setText('spatialJoinStatus', `${fmtInt(matched)} dari ${fmtInt(next.length)} poligon memiliki pasangan data IKD-SP berdasarkan kecamatan + desa. Pencocokan nama belum sama dengan verifikasi kode wilayah.`);
    setText('spatialMatchedCount', `${fmtInt(matched)} / ${fmtInt(next.length)}`);
    renderSpatialAccess();
    updateMapStyles();
  }

  function renderMap() {
    if (!map) initMap();
    if (map) setTimeout(() => map.invalidateSize(), 100);
    renderProfile();
    updateMapStyles();
    renderSpatialAccess();
  }

  function updateMapLegend(values) {
    const meta = mapMetricMeta[state.mapMetric] || mapMetricMeta.ikd;
    setText('mapLegendLabel', 'Kerentanan relatif lebih rendah');
    setText('mapLegendHigh', 'Kerentanan relatif lebih tinggi');
    setText('mapLegendNote', `${fmtInt(values.length)} unit dengan data · kuantil relatif`);
    setText('mapMetricKicker', state.mapLevel === 'village' ? 'CHOROPLETH DESA / KELURAHAN' : 'CHOROPLETH KECAMATAN');
    setText('mapMetricTitle', `${meta.title} Kabupaten Sragen`);
    const shockText = state.mapMetric === 'ikd' && state.shock > 0 ? ` · skenario harga +${state.shock}%` : '';
    const fstNote = state.mapMetric === 'fst' ? ' Desa yang tidak melewati ambang hingga +200% ditampilkan sebagai ≥200% (nilai batas bawah/tersensor kanan).' : '';
    setText('mapReadingNote', `Layer ${meta.label}${shockText}. Hijau menunjukkan kerentanan relatif lebih rendah dan merah menunjukkan kerentanan relatif lebih tinggi. Untuk IKP dan FST, nilai lebih rendah dipetakan sebagai kerentanan lebih tinggi. Area abu-abu menandakan nilai tidak tersedia.${fstNote}`);
  }

  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  const mapColors = ['#8DB36B', '#B8C05A', '#E3B23C', '#E08A3A', '#D2603A'];
  function colorForRisk(value, breaks) {
    if (value == null || !Number.isFinite(Number(value))) return '#dce3e8';
    if (value <= breaks[0]) return mapColors[0];
    if (value <= breaks[1]) return mapColors[1];
    if (value <= breaks[2]) return mapColors[2];
    if (value <= breaks[3]) return mapColors[3];
    return mapColors[4];
  }

  function mapValuesForActiveLayer() {
    if (state.mapLevel === 'village') {
      return villageSpatialFeatures.map(item => mapMetricValue(item.row)).filter(v => v != null && Number.isFinite(Number(v))).map(mapRiskValue).sort((a, b) => a - b);
    }
    const groups = new Map();
    activeRows().forEach(row => {
      const value = mapMetricValue(row);
      if (value == null || !Number.isFinite(Number(value))) return;
      if (!groups.has(row.kecamatan)) groups.set(row.kecamatan, []);
      groups.get(row.kecamatan).push(Number(value));
    });
    return [...groups.values()].map(values => mean(values)).map(mapRiskValue).sort((a, b) => a - b);
  }

  function updateMapStyles() {
    if (!districtLayer) return;
    const values = mapValuesForActiveLayer();
    const breaks = [quantile(values, .2), quantile(values, .4), quantile(values, .6), quantile(values, .8)];
    updateMapLegend(values);
    const aggregateRows = activeRows().reduce((groups, row) => {
      const value = mapMetricValue(row), key = normName(row.kecamatan);
      if (value == null || !Number.isFinite(Number(value))) return groups;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(Number(value));
      return groups;
    }, new Map());
    const districtMeans = new Map([...aggregateRows.entries()].map(([key, vals]) => [key, mean(vals)]));

    districtLayer.setStyle(feature => {
      const name = featureDistrictName(feature);
      const metric = districtMeans.get(normName(name));
      const selected = state.selectedDistrict && normName(name) === normName(state.selectedDistrict);
      const fill = state.mapLevel === 'district' && metric != null ? colorForRisk(mapRiskValue(metric), breaks) : 'transparent';
      return { color: selected ? '#153d4d' : '#526878', weight: selected ? 2.8 : 1.35, opacity: .98, fillColor: fill, fillOpacity: state.mapLevel === 'district' && metric != null ? .78 : 0 };
    });
    districtLayer.eachLayer(layer => {
      const name = featureDistrictName(layer.feature), metric = districtMeans.get(normName(name));
      const html = `<div class="map-popup-title">Kecamatan ${safe(name)}</div><div>${safe((mapMetricMeta[state.mapMetric] || mapMetricMeta.ikd).label)} rata-rata</div><div class="map-popup-metric">${mapMetricText(metric)}</div><div>${fmtInt((aggregateRows.get(normName(name)) || []).length)} desa memiliki data</div>`;
      if (layer.getPopup()) layer.setPopupContent(html); else layer.bindPopup(html);
    });

    if (villageLayer) {
      villageLayer.setStyle(feature => {
        const row = rowLookup().get(featureVillageKey(feature));
        const value = mapMetricValue(row);
        const selected = state.selectedVillageKey && featureVillageKey(feature) === state.selectedVillageKey;
        return { color: selected ? '#123b4d' : '#ffffff', weight: selected ? 2.3 : .7, opacity: 1, fillColor: colorForRisk(value == null ? null : mapRiskValue(value), breaks), fillOpacity: value == null ? .18 : (selected ? .94 : .82) };
      });
      villageLayer.eachLayer(layer => {
        const row = rowLookup().get(featureVillageKey(layer.feature));
        const village = featureVillageName(layer.feature), district = featureKecamatanName(layer.feature);
        const value = mapMetricValue(row);
        const detail = row ? `<div>${safe((mapMetricMeta[state.mapMetric] || mapMetricMeta.ikd).label)}: <b>${mapMetricText(value)}</b></div><div>IKD-SP dasar: ${fmt(state.model === 5 ? row.ikd5 : row.ikd4)}</div>` : '<div>Data indeks tidak tersedia atau belum cocok pada unit ini.</div>';
        const kiosk = row && kioskRecords.length ? nearestKioskForFeature(layer) : null;
        const access = kiosk ? `<div>Kios terdekat: ${safe(kiosk.kiosk.name)} · ${fmt(kiosk.distance, 1)} km (garis lurus)</div>` : '';
        const html = `<div class="map-popup-title">${safe(village)}</div><div>${safe(district)}</div>${detail}${access}`;
        if (layer.getPopup()) layer.setPopupContent(html); else layer.bindPopup(html);
      });
    }

    if (state.mapLevel === 'village') {
      if (villageLayer && map && !map.hasLayer(villageLayer)) villageLayer.addTo(map);
    } else if (villageLayer && map && map.hasLayer(villageLayer)) {
      map.removeLayer(villageLayer);
    }
  }

  function haversineKm(aLat, aLon, bLat, bLon) {
    const rad = value => Number(value) * Math.PI / 180;
    const dLat = rad(bLat - aLat), dLon = rad(bLon - aLon);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function nearestKioskForFeature(layerOrItem) {
    if (!kioskRecords.length) return null;
    const center = layerOrItem.center || (layerOrItem.getBounds ? layerOrItem.getBounds().getCenter() : null);
    if (!center) return null;
    let best = null;
    kioskRecords.forEach(kiosk => {
      const distance = haversineKm(center.lat, center.lng, kiosk.latitude, kiosk.longitude);
      if (!best || distance < best.distance) best = { kiosk, distance };
    });
    return best;
  }

  function renderSpatialAccess() {
    setText('spatialKioskCount', fmtInt(kioskRecords.length));
    const matched = villageSpatialFeatures.filter(item => mapMetricValue(item.row) != null);
    const accessRows = kioskRecords.length ? villageSpatialFeatures.map(item => {
      const nearest = nearestKioskForFeature(item);
      return { kecamatan: featureKecamatanName(item.feature), desa: featureVillageName(item.feature), key: item.key, kiosk: nearest?.kiosk?.name || '', distance: nearest?.distance ?? null, ikd: item.row ? (state.model === 5 ? item.row.ikd5 : item.row.ikd4) : null, centerLat: item.center.lat, centerLon: item.center.lng, kioskLat: nearest?.kiosk?.latitude ?? null, kioskLon: nearest?.kiosk?.longitude ?? null, kioskSource: nearest?.kiosk?.source || '', kioskVerified: nearest?.kiosk?.verified || '', row: item.row };
    }).filter(item => item.distance != null).sort((a, b) => b.distance - a.distance) : [];
    spatialAccessRowsCache = accessRows;
    const distances = accessRows.map(item => item.distance);
    setText('spatialMatchedCount', `${fmtInt(matched.length)} / ${fmtInt(villageSpatialFeatures.length)}`);
    setText('spatialMeanDistance', distances.length ? `${fmt(mean(distances), 1)} km` : '—');
    setText('spatialMaxDistance', distances.length ? `${fmt(Math.max(...distances), 1)} km` : '—');
    setText('kioskLayerStatus', kioskRecords.length ? `${fmtInt(kioskRecords.length)} titik dimuat` : 'Belum diimpor');
    $('kioskLayerStatus')?.classList.toggle('quality-good', kioskRecords.length > 0);
    $('kioskLayerStatus')?.classList.toggle('quality-pending', !kioskRecords.length);
    if (kioskRecords.length) {
      setText('kioskImportStatus', `${fmtInt(kioskRecords.length)} lokasi kios berhasil dimuat. Jarak dihitung terhadap titik pusat pendekatan poligon desa.`);
      setText('spatialTableNote', `${fmtInt(accessRows.length)} desa dengan hasil jarak`);
      setHTML('spatialAccessTableBody', accessRows.slice(0, 12).map(item => `<tr><td><b>${safe(item.desa)}</b></td><td>${safe(item.kecamatan)}</td><td>${safe(item.kiosk)}</td><td class="num-cell">${fmt(item.distance, 1)} km</td><td class="num-cell">${fmt(item.ikd)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty-cell">Tidak ada pasangan lokasi untuk dihitung.</td></tr>');
    } else {
      setText('kioskImportStatus', 'Belum ada koordinat kios yang dimuat. Data aksesibilitas akan aktif setelah CSV berisi nama, lintang, bujur, dan sumber.');
      setText('spatialTableNote', 'Aktif setelah koordinat kios dimuat');
      setHTML('spatialAccessTableBody', '<tr><td colspan="5" class="empty-cell">Impor koordinat kios pupuk untuk menghitung profil aksesibilitas.</td></tr>');
    }

    const selectedKey = state.selectedVillageKey;
    const selectedSpatial = selectedKey ? villageSpatialFeatures.find(item => item.key === selectedKey) : null;
    const nearest = selectedSpatial && kioskRecords.length ? nearestKioskForFeature(selectedSpatial) : null;
    setText('profileNearestKiosk', nearest ? `${fmt(nearest.distance, 1)} km` : (kioskRecords.length ? '—' : 'Belum tersedia'));
    if (nearest && $('profileNearestKiosk')) $('profileNearestKiosk').title = nearest.kiosk.name;
  }

  function parseCSVRows(text) {
    const rows = []; let row = [], field = '', quoted = false;
    const input = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = input.split(/\r?\n/, 1)[0] || '';
    const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
    for (let i = 0; i < input.length; i++) {
      const char = input[i], next = input[i + 1];
      if (char === '"' && quoted && next === '"') { field += '"'; i++; }
      else if (char === '"') quoted = !quoted;
      else if (char === delimiter && !quoted) { row.push(field); field = ''; }
      else if ((char === '\n' || char === '\r') && !quoted) {
        if (char === '\r' && next === '\n') i++;
        row.push(field); field = '';
        if (row.some(cell => String(cell).trim())) rows.push(row);
        row = [];
      } else field += char;
    }
    row.push(field);
    if (row.some(cell => String(cell).trim())) rows.push(row);
    return rows;
  }

  function parseKioskCSV(text) {
    const rows = parseCSVRows(text);
    if (rows.length < 2) throw new Error('CSV belum memiliki baris lokasi kios.');
    const headers = rows[0].map(value => normName(value));
    const column = names => headers.findIndex(name => names.includes(name));
    const nameCol = column(['namakios','nama','name','namatoko','namadistributor']);
    const latCol = column(['latitude','lat','lintang']);
    const lonCol = column(['longitude','lon','lng','bujur']);
    const kecCol = column(['kecamatan']);
    const desaCol = column(['desa','kelurahan']);
    const sourceCol = column(['sumber','source','referensi']);
    const dateCol = column(['tanggalverifikasi','tanggal','date','lastverified']);
    if (latCol < 0 || lonCol < 0) throw new Error('Kolom latitude dan longitude wajib tersedia.');
    const parsed = rows.slice(1).map((cells, index) => {
      const latitude = Number(String(cells[latCol] || '').trim().replace(',', '.'));
      const longitude = Number(String(cells[lonCol] || '').trim().replace(',', '.'));
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
      return {
        name: nameCol >= 0 && String(cells[nameCol] || '').trim() ? String(cells[nameCol]).trim() : `Kios ${index + 1}`,
        kecamatan: kecCol >= 0 ? String(cells[kecCol] || '').trim() : '',
        desa: desaCol >= 0 ? String(cells[desaCol] || '').trim() : '',
        latitude, longitude,
        source: sourceCol >= 0 ? String(cells[sourceCol] || '').trim() : '',
        verified: dateCol >= 0 ? String(cells[dateCol] || '').trim() : '',
      };
    }).filter(Boolean);
    if (!parsed.length) throw new Error('Tidak ditemukan baris dengan koordinat valid.');
    return parsed;
  }

  function drawKioskMarkers() {
    if (!map) return;
    if (kioskLayer) {
      if (mapLayerControl) mapLayerControl.removeLayer(kioskLayer);
      map.removeLayer(kioskLayer);
    }
    kioskLayer = L.layerGroup();
    kioskRecords.forEach(kiosk => {
      const marker = L.circleMarker([kiosk.latitude, kiosk.longitude], { radius: 6, color: '#145a70', weight: 2, fillColor: '#43b9aa', fillOpacity: .95 });
      const details = [kiosk.kecamatan, kiosk.desa].filter(Boolean).join(' · ');
      marker.bindPopup(`<div class="map-popup-title">${safe(kiosk.name)}</div><div>${safe(details || 'Lokasi kios')}</div><div>${kiosk.latitude.toFixed(6)}, ${kiosk.longitude.toFixed(6)}</div><div>Sumber: ${safe(kiosk.source || 'Tidak dicantumkan')}</div><div>Verifikasi: ${safe(kiosk.verified || 'Tidak dicantumkan')}</div>`);
      marker.addTo(kioskLayer);
    });
    kioskLayer.addTo(map);
    if (mapLayerControl) mapLayerControl.addOverlay(kioskLayer, 'Lokasi kios pupuk');
  }

  function downloadKioskTemplate() {
    const csv = 'nama_kios,kecamatan,desa,latitude,longitude,sumber,tanggal_verifikasi\r\n';
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'template_lokasi_kios_pupuk.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  function initMap() {
    if (mapReady) return;
    if (!window.L || !L.esri || !L.esri.featureLayer) {
      setText('mapStatus', 'Pustaka peta tidak berhasil dimuat');
      return;
    }
    mapReady = true;
    map = L.map('map', { zoomControl: true, scrollWheelZoom: true, minZoom: 8, maxZoom: 17, preferCanvas: true }).setView([-7.43, 111.02], 9);
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);
    const districtUrl = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KECAMATAN_AR/MapServer/0';
    const regencyUrl = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KABKOTA_AR/MapServer/0';
    const villageUrl = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0';
    districtLayer = L.esri.featureLayer({
      url: districtUrl,
      where: "WADMKK = 'Sragen' AND WADMPR = 'Jawa Tengah'",
      fields: ['OBJECTID', 'NAMOBJ', 'WADMKC', 'WADMKK', 'WADMPR', 'LUASWH', 'UUPP'],
      simplifyFactor: .35, precision: 5,
      style: () => ({ color: '#526878', weight: 1.35, fillColor: 'transparent', fillOpacity: 0 }),
      onEachFeature: (feature, layer) => {
        const name = featureDistrictName(feature);
        layer.bindTooltip(safe(name), { permanent: false, direction: 'center', className: 'kecamatan-label', opacity: .9 });
        layer.on('click', () => {
          setSelectedDistrict(name, false);
          setText('mapStatus', `Kecamatan ${name} dipilih`);
        });
      }
    }).addTo(map);
    villageLayer = L.esri.featureLayer({
      url: villageUrl,
      where: "WADMKK = 'Sragen' AND WADMPR = 'Jawa Tengah'",
      fields: ['OBJECTID', 'NAMOBJ', 'WADMKC', 'WADMKD', 'WADMKK', 'WADMPR', 'KDEBPS', 'KDEPUM', 'TIPADM', 'LUASWH', 'STATUS'],
      simplifyFactor: .18, precision: 5,
      style: () => ({ color: '#ffffff', weight: .7, fillColor: '#dce3e8', fillOpacity: .65 }),
      onEachFeature: (feature, layer) => {
        const name = featureVillageName(feature), district = featureKecamatanName(feature);
        layer.bindTooltip(`${safe(name)} · ${safe(district)}`, { sticky: true, className: 'kecamatan-label', opacity: .9 });
        layer.on('click', () => {
          const key = featureVillageKey(feature);
          const row = rowLookup().get(key);
          if (row) {
            state.selectedDistrict = row.kecamatan;
            state.selectedVillageKey = key;
            renderProfile();
            updateMapStyles();
            setText('mapStatus', `${row.desa}, Kecamatan ${row.kecamatan} dipilih`);
          } else {
            setText('mapStatus', `${name}, Kecamatan ${district}: belum ada pasangan data indeks pada model aktif.`);
          }
        });
      }
    }).addTo(map);
    regencyLayer = L.esri.featureLayer({
      url: regencyUrl,
      where: "NAMOBJ = 'Sragen' AND WADMPR = 'Jawa Tengah'",
      fields: ['OBJECTID', 'NAMOBJ', 'WADMPR', 'LUASWH', 'UUPP'],
      simplifyFactor: .35, precision: 5,
      style: () => ({ color: '#173f54', weight: 2.5, fillOpacity: 0 })
    }).addTo(map);
    villageLayer.on('load', () => {
      buildVillageFeatureIndex();
      const b = villageLayer.getBounds();
      if (b && b.isValid()) {
        mapBounds = b.pad(.07);
        map.fitBounds(mapBounds, { padding: [12, 12] });
        map.setMaxBounds(b.pad(.24));
        setText('mapStatus', `Batas desa/kelurahan BIG dimuat · ${fmtInt(villageSpatialFeatures.length)} poligon`);
        updateMapStyles();
      }
    });
    villageLayer.on('requesterror', () => {
      setText('mapStatus', 'Layanan batas desa BIG tidak merespons. Peta kecamatan tetap dapat digunakan; periksa koneksi internet.');
      if ($('mapLevelSelect')) $('mapLevelSelect').value = 'district';
      state.mapLevel = 'district';
      updateMapStyles();
    });
    districtLayer.on('load', () => {
      if (!mapBounds) {
        const b = districtLayer.getBounds();
        if (b && b.isValid()) { mapBounds = b.pad(.07); map.fitBounds(mapBounds, { padding: [12, 12] }); }
      }
      updateMapStyles();
    });
    districtLayer.on('requesterror', () => setText('mapStatus', 'Layanan batas kecamatan BIG tidak merespons. Periksa koneksi internet.'));
    regencyLayer.on('requesterror', () => setText('mapStatus', 'Batas kecamatan/desa aktif; batas kabupaten tidak tersedia.'));
    mapLayerControl = L.control.layers({ 'OpenStreetMap': osm }, { 'Batas kecamatan': districtLayer, 'Batas desa/kelurahan': villageLayer, 'Batas kabupaten': regencyLayer }, { collapsed: true }).addTo(map);
    if (kioskRecords.length) drawKioskMarkers();
    updateMapStyles();
  }

  function coverageSimulation() {
    const rows = CURRENT_DATA.filter(r => r.ikd5 != null && r.coverage != null);
    if (!rows.length) return [];
    const rawGaps = rows.map(r => 1 - Number(r.coverage));
    const lo = Math.min(...rawGaps), hi = Math.max(...rawGaps);
    return rows.map(r => {
      const raw = Math.max(0, Math.min(1, 1 - Number(r.coverage)));
      const adjusted = Math.max(0, Math.min(1, raw - state.coverageUplift / 100));
      const newGap = hi <= lo ? 0 : Math.max(0, Math.min(1, (adjusted - lo) / (hi - lo)));
      const weights = [r.weightAR, r.weightFB, r.weightDependensi, r.weightGap, r.weightKemiskinan].map(v => Number(v ?? 0));
      const vals = [r.ar, r.fb, r.dependensi, newGap, r.kemiskinan].map(v => Number(v ?? 0));
      const score = vals.reduce((sum, v, i) => sum + v * weights[i], 0);
      return { ...r, coverageScore: score, coverageDelta: score - Number(r.ikd5), coverageCategory: score > state.threshold ? 'Tinggi' : score > .33 ? 'Sedang' : 'Rendah' };
    });
  }

  function renderSimulator() {
    const rows = activeRows();
    const base = rows.map(r => ({ row: r, score: getScore(r, 0), scenario: getScore(r, state.shock) })).filter(x => x.score != null && x.scenario != null);
    const baseMean = mean(base.map(x => Number(x.score))), scenarioMean = mean(base.map(x => Number(x.scenario)));
    const delta = scenarioMean - baseMean;
    const high = base.filter(x => Number(x.scenario) > state.threshold).length;
    setText('simBaseMean', fmt(baseMean));
    setText('simScenarioMean', fmt(scenarioMean));
    setText('simDelta', `${delta >= 0 ? '+' : ''}${fmt(delta)}`);
    setText('simHigh', fmtInt(high));
    setText('simShockBig', state.shock === 0 ? 'Dasar' : `+${state.shock}%`);
    setText('simScenarioTitle', state.shock === 0 ? 'Kondisi dasar' : `+${state.shock}%`);
    const impact = base.map(x => ({ ...x, change: Number(x.scenario) - Number(x.score) })).sort((a, b) => b.change - a.change);
    createChart('impactChart', {
      type: 'bar', data: { labels: impact.slice(0, 12).map(x => `${x.row.desa} · ${x.row.kecamatan}`), datasets: [{ data: impact.slice(0, 12).map(x => x.change), backgroundColor: '#42b79a', borderRadius: 4, barThickness: 10 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `Perubahan: ${c.raw >= 0 ? '+' : ''}${fmt(c.raw)}` } } }, scales: { x: { grid: { color: '#edf1f4' }, ticks: { color: '#94a2b0', font: { size: 8 }, callback: v => Number(v).toFixed(2).replace('.', ',') } }, y: { grid: { display: false }, ticks: { color: '#6e8093', font: { size: 8 } } } } }
    });
    setHTML('scenarioTableBody', impact.map(x => `<tr><td><div class="village-name">${safe(x.row.desa)}</div></td><td>${safe(x.row.kecamatan)}</td><td class="num-cell">${fmt(x.score)}</td><td class="num-cell">${fmt(x.scenario)}</td><td class="num-cell">${x.change >= 0 ? '+' : ''}${fmt(x.change)}</td><td>${riskPill(getCategory(x.scenario))}</td></tr>`).join(''));
    const coverage = coverageSimulation();
    const coverageBase = mean(coverage.map(r => Number(r.ikd5)));
    const coverageNew = mean(coverage.map(r => r.coverageScore));
    const coverageDelta = coverageNew - coverageBase;
    setText('coverageBig', `+${state.coverageUplift} `);
    const big = $('coverageBig');
    if (big) big.innerHTML = `+${state.coverageUplift} <small>poin persentase</small>`;
    $('coverageInput').value = String(state.coverageUplift);
    setText('coverageTrackCaption', `${state.coverageUplift} poin persentase tambahan · ${coverage.length} desa terhitung`);
    $('coverageTrackFill').style.width = `${Math.max(0, state.coverageUplift / 30 * 100)}%`;
    setHTML('coverageResult', `<div><strong>${fmt(coverageBase)}</strong><span>Indeks dasar</span></div><div><strong>${fmt(coverageNew)}</strong><span>Setelah cakupan +${state.coverageUplift} pp</span></div><div><strong>${coverageDelta >= 0 ? '+' : ''}${fmt(coverageDelta)}</strong><span>Perubahan rata-rata</span></div>`);
    const best = coverage.slice().sort((a, b) => a.coverageDelta - b.coverageDelta).slice(0, 9);
    createChart('coverageChart', {
      type: 'bar', data: { labels: best.map(r => r.desa), datasets: [{ label: 'IKD-SP dasar', data: best.map(r => Number(r.ikd5)), backgroundColor: '#b7c8d3', borderRadius: 3 }, { label: 'Setelah simulasi', data: best.map(r => r.coverageScore), backgroundColor: '#38ae91', borderRadius: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#8594a3', boxWidth: 8, font: { size: 8 } } } }, scales: { x: { grid: { display: false }, ticks: { color: '#91a0ae', font: { size: 8 }, maxRotation: 55, minRotation: 35 } }, y: { min: 0, max: 1, grid: { color: '#edf1f4' }, ticks: { color: '#91a0ae', font: { size: 8 } } } } }
    });
  }

  function renderResilience() {
    const rows = activeRows();
    setText('fstThresholdMeta', `Ambang kategori tinggi ${fmt(state.threshold, 2)}`);
    const statuses = rows.map(r => getFstStatus(r));
    const fstVals = rows.map(r => getFst(r)).filter(v => v != null).map(Number);
    const crossed = statuses.filter(s => String(s).includes('Ambang pertama kali terlampaui')).length;
    const notCrossed = statuses.filter(s => String(s).includes('Tidak melewati ambang')).length;
    const already = statuses.filter(s => String(s).includes('Sudah melewati ambang pada kondisi dasar')).length;
    setText('fstCrossed', fmtInt(crossed));
    setText('fstNotCrossed', fmtInt(notCrossed));
    setText('fstAlreadyHigh', fmtInt(already));
    setText('fstMean', fstVals.length ? `${fmt(mean(fstVals), 1)}%` : '—');
    const ordered = rows.slice().sort((a, b) => {
      const fa = getFst(a), fb = getFst(b);
      return (fa == null ? Infinity : Number(fa)) - (fb == null ? Infinity : Number(fb));
    });
    const chartRows = ordered.filter(r => getFst(r) != null).slice(0, 12);
    createChart('fstChart', {
      type: 'bar', data: { labels: chartRows.map(r => `${r.desa} · ${r.kecamatan}`), datasets: [{ data: chartRows.map(r => Number(getFst(r))), backgroundColor: '#D2603A', borderRadius: 4, barThickness: 10 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `FST: +${fmt(c.raw, 0)}%` } } }, scales: { x: { min: 0, max: 200, grid: { color: '#edf1f4' }, ticks: { color: '#94a2b0', font: { size: 8 }, callback: v => `+${v}%` } }, y: { grid: { display: false }, ticks: { color: '#6e8093', font: { size: 8 } } } } }
    });
    setHTML('fstTableBody', ordered.map(r => {
      const fst = getFst(r), status = getFstStatus(r) || '';
      let fstText = fst != null ? `+${fmt(fst, 0)}%` : status.includes('Tidak melewati') ? '>+200%' : status.includes('Sudah melewati') ? '0%' : '—';
      const statusText = status.includes('Ambang pertama') ? 'Ambang terlampaui' : status.includes('Tidak melewati') ? 'Belum terlampaui hingga +200%' : status.includes('Sudah melewati') ? 'Sudah tinggi pada kondisi dasar' : status;
      return `<tr><td><div class="village-name">${safe(r.desa)}</div></td><td>${safe(r.kecamatan)}</td><td class="num-cell">${fmt(state.model === 5 ? r.ikd5 : r.ikd4)}</td><td class="num-cell">${fstText}</td><td>${safe(statusText)}</td></tr>`;
    }).join(''));
  }

  function averageRank(values) {
    const indexed = values.map((value, index) => ({ value: Number(value), index })).sort((a, b) => a.value - b.value);
    const ranks = new Array(values.length);
    let start = 0;
    while (start < indexed.length) {
      let end = start + 1;
      while (end < indexed.length && Math.abs(indexed[end].value - indexed[start].value) < 1e-12) end++;
      const rank = ((start + 1) + end) / 2;
      for (let i = start; i < end; i++) ranks[indexed[i].index] = rank;
      start = end;
    }
    return ranks;
  }

  function pearsonCorrelation(x, y) {
    if (x.length !== y.length || x.length < 3) return null;
    const mx = mean(x), my = mean(y);
    let numerator = 0, dx = 0, dy = 0;
    for (let i = 0; i < x.length; i++) {
      const a = Number(x[i]) - mx, b = Number(y[i]) - my;
      numerator += a * b; dx += a * a; dy += b * b;
    }
    const denominator = Math.sqrt(dx * dy);
    return denominator > 0 ? numerator / denominator : 0;
  }

  function spearmanCorrelation(pairs) {
    if (!Array.isArray(pairs) || pairs.length < 3) return null;
    const x = pairs.map(pair => Number(pair[0])), y = pairs.map(pair => Number(pair[1]));
    if (x.some(v => !Number.isFinite(v)) || y.some(v => !Number.isFinite(v))) return null;
    return pearsonCorrelation(averageRank(x), averageRank(y));
  }

  function summarizeScores(scores) {
    const values = scores.filter(v => v != null && Number.isFinite(Number(v))).map(Number);
    const high = values.filter(v => v > state.threshold).length;
    const medium = values.filter(v => v > 0.33 && v <= state.threshold).length;
    const low = values.filter(v => v <= 0.33).length;
    return { n: values.length, mean: mean(values), high, medium, low, highPct: values.length ? high / values.length * 100 : 0 };
  }

  function coverageAdjustedStressScore(row, shock, uplift, gapBounds) {
    if (row.ikd5 == null || row.gap == null || row.gapRaw == null) return null;
    const baseStress = getScore(row, shock, 5);
    if (baseStress == null) return null;
    const rawGap = Math.max(0, Math.min(1, Number(row.gapRaw) - uplift / 100));
    const [lo, hi] = gapBounds;
    const nextGap = hi <= lo ? 0 : Math.max(0, Math.min(1, (rawGap - lo) / (hi - lo)));
    const gapWeight = Number(row.weightGap ?? 0);
    return Math.max(0, Math.min(1, Number(baseStress) + (nextGap - Number(row.gap)) * gapWeight));
  }

  function renderScenarioComparison() {
    const control = $('compareShockSelect');
    if (control) control.value = String(state.compareShock);
    const coverageControl = $('compareCoverageInput');
    if (coverageControl) coverageControl.value = String(state.compareCoverage);
    setText('compareCoverageValue', `+${state.compareCoverage} pp`);

    const rows = activeRows().filter(row => getScore(row, 0) != null && getScore(row, state.compareShock) != null);
    const baseline = rows.map(row => getScore(row, 0));
    const stress = rows.map(row => getScore(row, state.compareShock));
    const baselineSummary = summarizeScores(baseline);
    const stressSummary = summarizeScores(stress);
    let intervention = null;
    let interventionSummary = null;
    let gapBounds = null;

    if (state.model === 5) {
      const gapRows = rows.filter(row => row.gapRaw != null && row.gap != null);
      const rawGaps = gapRows.map(row => Number(row.gapRaw));
      gapBounds = rawGaps.length ? [Math.min(...rawGaps), Math.max(...rawGaps)] : [0, 0];
      intervention = rows.map(row => coverageAdjustedStressScore(row, state.compareShock, state.compareCoverage, gapBounds));
      interventionSummary = summarizeScores(intervention);
    }

    const scenarios = [
      { name: 'Kondisi dasar', key: 'base', summary: baselineSummary, tone: 'neutral' },
      { name: `Tekanan harga +${state.compareShock}%`, key: 'stress', summary: stressSummary, tone: 'stress' },
      { name: `Tekanan +${state.compareShock}% + subsidi ${state.compareCoverage} pp`, key: 'intervention', summary: interventionSummary, tone: 'mitigation' },
    ];
    setHTML('comparisonCards', scenarios.map(item => {
      if (!item.summary) return `<div class="scenario-summary-card scenario-unavailable"><span class="scenario-card-kicker">SKENARIO INTERVENSI</span><strong>Perlu model 4 indikator (dengan akses)</strong><small>Cakupan subsidi hanya tersedia untuk 142 desa pada model 4 indikator (dengan akses).</small></div>`;
      return `<div class="scenario-summary-card ${item.tone}"><span class="scenario-card-kicker">${safe(item.name)}</span><strong>${fmt(item.summary.mean)}</strong><small>Rata-rata IKD-SP · ${fmtInt(item.summary.n)} desa</small><div class="scenario-card-foot"><span>Kategori tinggi</span><b>${fmtInt(item.summary.high)} (${fmtPct(item.summary.highPct, 1)})</b></div></div>`;
    }).join(''));

    const tableRows = scenarios.map(item => item.summary
      ? `<tr><td><b>${safe(item.name)}</b></td><td>${fmtInt(item.summary.n)} desa</td><td class="num-cell">${fmt(item.summary.mean)}</td><td class="num-cell">${fmtInt(item.summary.high)}</td><td class="num-cell">${fmtInt(item.summary.medium)}</td><td class="num-cell">${fmtInt(item.summary.low)}</td></tr>`
      : `<tr><td><b>${safe(item.name)}</b></td><td colspan="5">Tidak dihitung pada model 3 indikator (tanpa akses). Pilih model 4 indikator (dengan akses) untuk menguji perluasan cakupan subsidi.</td></tr>`).join('');
    setHTML('comparisonTableBody', tableRows);

    const labels = scenarios.filter(s => s.summary).map(s => s.name);
    const means = scenarios.filter(s => s.summary).map(s => s.summary.mean);
    createChart('comparisonChart', {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Rata-rata IKD-SP', data: means, backgroundColor: ['#8da4b2', '#d58a68', '#35a78d'].slice(0, means.length), borderRadius: 6, maxBarThickness: 58 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `Rata-rata IKD-SP: ${fmt(c.raw)}` } } }, scales: { x: { grid: { display: false }, ticks: { color: '#718397', font: { size: 9 }, maxRotation: 12, minRotation: 0 } }, y: { min: 0, max: 1, grid: { color: '#edf1f4' }, ticks: { color: '#91a0ae', font: { size: 8 } } } } }
    });

    if (state.model === 5) {
      setHTML('comparisonNote', `<b>Asumsi skenario</b><p>Perluasan cakupan sebesar ${state.compareCoverage} poin persentase mengurangi GAP_SUBSIDI_raw setiap desa yang tercatat, dibatasi 0–1. Nilai GAP ternormalisasi memakai batas referensi sampel model 5, kemudian perubahan kontribusi GAP diterapkan pada skor saat guncangan harga +${state.compareShock}%. Ini simulasi sensitivitas cakupan, bukan estimasi biaya program atau jaminan dampak lapangan.</p>`);
    } else {
      setHTML('comparisonNote', '<b>Catatan cakupan</b><p>Model 3 indikator (tanpa akses) menganalisis 208 desa, tetapi tidak memasukkan GAP_SUBSIDI karena catatan cakupan bersubsidi belum tersedia untuk seluruh desa. Aktifkan model 4 indikator (dengan akses) untuk membandingkan skenario perluasan cakupan pada 142 desa yang memiliki catatan.</p>');
    }

    comparisonRowsCache = rows.map((row, index) => ({
      kecamatan: row.kecamatan, desa: row.desa,
      model: state.model,
      baseline: baseline[index], stress: stress[index],
      intervention: intervention ? intervention[index] : null,
      shock: state.compareShock, coverageUplift: state.model === 5 ? state.compareCoverage : null,
      baselineCategory: getCategory(baseline[index]), stressCategory: getCategory(stress[index]),
      interventionCategory: intervention && intervention[index] != null ? getCategory(intervention[index]) : null,
    }));
  }

  function priorityLabel(priority) {
    if (priority === 'P1') return '<span class="priority-pill priority-p1">P1 · Segera</span>';
    if (priority === 'P2') return '<span class="priority-pill priority-p2">P2 · Perhatian</span>';
    return '<span class="priority-pill priority-p3">P3 · Pantau</span>';
  }

  function buildPriorityRows() {
    return activeRows().map(row => {
      const base = getScore(row, 0), scenario = getScore(row, state.shock);
      const fst = getFst(row);
      const alreadyHigh = base != null && base > state.threshold;
      const p1 = alreadyHigh || (fst != null && Number(fst) <= 30);
      const p2 = !p1 && ((scenario != null && scenario > state.threshold) || (fst != null && Number(fst) <= 50));
      const priority = p1 ? 'P1' : p2 ? 'P2' : 'P3';
      const drivers = indicatorInfo(row).sort((a, b) => b.value - a.value);
      const driver = drivers[0] || null;
      return { row, base, scenario, fst, priority, driver, rank: 0 };
    }).sort((a, b) => {
      const order = { P1: 1, P2: 2, P3: 3 };
      return order[a.priority] - order[b.priority]
        || Number(b.scenario ?? -1) - Number(a.scenario ?? -1)
        || (a.fst == null ? 999 : Number(a.fst)) - (b.fst == null ? 999 : Number(b.fst));
    }).map((item, index) => ({ ...item, rank: index + 1 }));
  }

  function renderPriority() {
    const ranked = buildPriorityRows();
    priorityRowsCache = ranked;
    const counts = ['P1', 'P2', 'P3'].map(level => ranked.filter(item => item.priority === level).length);
    setText('priorityP1', fmtInt(counts[0]));
    setText('priorityP2', fmtInt(counts[1]));
    setText('priorityP3', fmtInt(counts[2]));
    setText('priorityN', fmtInt(ranked.length));
    setText('priorityModelLabel', `Model ${state.model === 5 ? 4 : 3} indikator`);
    setText('priorityContext', `Kondisi dasar · skenario harga +${state.shock}% · ambang ${fmt(state.threshold, 2)}`);
    const filter = $('priorityFilter')?.value || 'all';
    const visible = ranked.filter(item => filter === 'all' || item.priority === filter);
    setHTML('priorityTableBody', visible.map(item => {
      const r = item.row;
      const fstText = item.fst != null ? `+${fmt(item.fst, 0)}%` : String(getFstStatus(r)).includes('Tidak melewati') ? '>+200%' : '—';
      const driver = item.driver;
      const driverText = driver ? `<b>${safe(driver.label)}</b><span>${safe(driver.recommendation)}</span>` : '<span>Indikator dominan belum dapat ditentukan.</span>';
      return `<tr><td class="num-cell">${String(item.rank).padStart(2, '0')}</td><td><div class="village-name">${safe(r.desa)}</div><div class="district-name">${safe(r.kecamatan)}</div></td><td>${priorityLabel(item.priority)}</td><td class="num-cell">${fmt(item.base)}</td><td class="num-cell">${fmt(item.scenario)}</td><td class="num-cell">${fstText}</td><td class="priority-driver-cell">${driverText}</td></tr>`;
    }).join(''));
  }

  function renderValidation() {
    const rows4 = CURRENT_DATA.filter(row => row.ikd4 != null && row.ikp != null);
    const rows5 = CURRENT_DATA.filter(row => row.ikd5 != null && row.ikp != null);
    const rho4 = spearmanCorrelation(rows4.map(row => [row.ikd4, row.ikp]));
    const rho5 = spearmanCorrelation(rows5.map(row => [row.ikd5, row.ikp]));
    setText('validationRho4', rho4 == null ? '—' : fmt(rho4, 3));
    setText('validationN4', `n = ${fmtInt(rows4.length)} desa`);
    setText('validationRho5', rho5 == null ? '—' : fmt(rho5, 3));
    setText('validationN5', `n = ${fmtInt(rows5.length)} desa`);
    const selectedRows = state.model === 5 ? rows5 : rows4;
    const selectedRho = state.model === 5 ? rho5 : rho4;
    setText('validationActiveRho', selectedRho == null ? '—' : fmt(selectedRho, 3));
    setText('validationActiveN', `n = ${fmtInt(selectedRows.length)} desa · model ${state.model}`);
    createChart('validationChart', {
      type: 'scatter',
      data: { datasets: [{ label: `IKD-SP ${state.model === 5 ? 4 : 3} indikator`, data: selectedRows.map(row => ({ x: Number(row.ikp), y: Number(state.model === 5 ? row.ikd5 : row.ikd4) })), backgroundColor: 'rgba(27,146,226,.55)', borderColor: '#1B92E2', pointRadius: 3, pointHoverRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `IKP ${fmt(c.raw.x, 2)} · IKD-SP ${fmt(c.raw.y, 3)}` } } }, scales: { x: { type: 'linear', title: { display: true, text: 'IKP FSVA 2025 (lebih tinggi = lebih tahan pangan)', color: '#718397', font: { size: 9 } }, min: 40, max: 90, grid: { color: '#edf1f4' }, ticks: { color: '#91a0ae', font: { size: 8 } } }, y: { min: 0, max: 1, title: { display: true, text: 'IKD-SP (lebih tinggi = lebih rentan)', color: '#718397', font: { size: 9 } }, grid: { color: '#edf1f4' }, ticks: { color: '#91a0ae', font: { size: 8 } } } } }
    });
    let interpretation = 'Jumlah pasangan data belum mencukupi untuk menghitung korelasi peringkat.';
    if (selectedRho != null) {
      if (selectedRho < -0.05) interpretation = `Hubungan Spearman bernilai negatif (${fmt(selectedRho, 3)}). Ini searah dengan ekspektasi konstruk: desa dengan IKP lebih tinggi (lebih tahan pangan) cenderung memiliki IKD-SP lebih rendah. Hubungan ini tidak membuktikan sebab-akibat.`;
      else if (selectedRho > 0.05) interpretation = `Hubungan Spearman bernilai positif (${fmt(selectedRho, 3)}), sehingga arah hubungan tidak sejalan dengan ekspektasi konstruk. Periksa kembali definisi indikator, arah normalisasi, dan kualitas penyelarasan data.`;
      else interpretation = `Hubungan Spearman mendekati nol (${fmt(selectedRho, 3)}). IKD-SP dan IKP belum menunjukkan pola peringkat monotonic yang berarti pada sampel ini.`;
    }
    setHTML('validationInterpretation', `<b>Interpretasi model ${state.model === 5 ? 4 : 3} indikator</b><p>${interpretation}</p>`);
  }

  function currentSensitivityWeights() {
    const values = state.sensitivityWeights5.map(value => Math.max(0, Number(value) || 0));
    const total = values.reduce((a, b) => a + b, 0);
    return total > 0 ? values.map(value => value / total) : null;
  }

  function renderSensitivity() {
    const ids = ['sensAR', 'sensFB', 'sensDEP', 'sensGAP', 'sensECO'];
    const valueIds = ['sensARValue', 'sensFBValue', 'sensDEPValue', 'sensGAPValue', 'sensECOValue'];
    ids.forEach((id, index) => {
      if ($(id)) $(id).value = String(state.sensitivityWeights5[index]);
      setText(valueIds[index], String(state.sensitivityWeights5[index]));
    });
    const weights = currentSensitivityWeights();
    if (!weights) {
      setHTML('sensitivityWeightPreview', '<div class="validation-caveat"><b>Bobot belum valid</b><span>Naikkan setidaknya satu preferensi bobot di atas nol.</span></div>');
      sensitivityRowsCache = [];
      ['sensMeanActive','sensMeanTest','sensMeanDelta','sensRankRho','sensTopOverlap','sensHighChange'].forEach(id => setText(id, '—'));
      setHTML('sensitivityTableBody', '');
      return;
    }
    const labels = MODEL.INDICATOR_LABELS;
    setHTML('sensitivityWeightPreview', weights.map((weight, index) => `<div><span>${safe(labels[index])}</span><b>${fmtPct(weight * 100, 1)}</b></div>`).join(''));
    setText('sensitivityModelNote', state.model === 4
      ? 'Model 3 indikator (tanpa akses) tidak memakai bobot akses; bobot lain dinormalisasi ulang.'
      : 'Model 4 indikator (dengan akses) memakai seluruh bobot; pada 66 desa tanpa catatan cakupan subsidi bobot akses dinormalisasi ulang.');

    const testRows = MODEL.computeDataset(BASE_DATA, state.params, weights, state.threshold);
    const testByKey = new Map(testRows.map(row => [`${normName(row.kecamatan)}|${normName(row.desa)}`, row]));
    const paired = activeRows().map(row => {
      const key = `${normName(row.kecamatan)}|${normName(row.desa)}`;
      const test = testByKey.get(key);
      const activeScore = getScore(row, 0);
      const testScore = test ? (state.model === 5 ? test.ikd5 : test.ikd4) : null;
      return activeScore == null || testScore == null ? null : { row, active: Number(activeScore), test: Number(testScore) };
    }).filter(Boolean);

    const activeScores = paired.map(item => item.active), testScores = paired.map(item => item.test);
    const activeSummary = summarizeScores(activeScores), testSummary = summarizeScores(testScores);
    const rho = spearmanCorrelation(paired.map(item => [item.active, item.test]));
    const currentRank = new Map(paired.slice().sort((a, b) => b.active - a.active).map((item, index) => [`${normName(item.row.kecamatan)}|${normName(item.row.desa)}`, index + 1]));
    const testRank = new Map(paired.slice().sort((a, b) => b.test - a.test).map((item, index) => [`${normName(item.row.kecamatan)}|${normName(item.row.desa)}`, index + 1]));
    const topActive = new Set(paired.slice().sort((a, b) => b.active - a.active).slice(0, 20).map(item => `${normName(item.row.kecamatan)}|${normName(item.row.desa)}`));
    const topTest = new Set(paired.slice().sort((a, b) => b.test - a.test).slice(0, 20).map(item => `${normName(item.row.kecamatan)}|${normName(item.row.desa)}`));
    const overlap = [...topActive].filter(key => topTest.has(key)).length;
    sensitivityRowsCache = paired.map(item => {
      const key = `${normName(item.row.kecamatan)}|${normName(item.row.desa)}`;
      return { kecamatan: item.row.kecamatan, desa: item.row.desa, active: item.active, test: item.test, delta: item.test - item.active, rankActive: currentRank.get(key), rankTest: testRank.get(key), rankShift: currentRank.get(key) - testRank.get(key) };
    }).sort((a, b) => Math.abs(b.rankShift) - Math.abs(a.rankShift));

    setText('sensMeanActive', fmt(activeSummary.mean));
    setText('sensMeanTest', fmt(testSummary.mean));
    const delta = testSummary.mean - activeSummary.mean;
    setText('sensMeanDelta', `${delta >= 0 ? '+' : ''}${fmt(delta)}`);
    setText('sensRankRho', rho == null ? '—' : fmt(rho, 3));
    setText('sensTopOverlap', `${overlap}/20`);
    setText('sensHighChange', `${activeSummary.high} → ${testSummary.high}`);

    const chartRows = sensitivityRowsCache.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 10).sort((a, b) => a.delta - b.delta);
    createChart('sensitivityChart', {
      type: 'bar', data: { labels: chartRows.map(row => `${row.desa} · ${row.kecamatan}`), datasets: [{ data: chartRows.map(row => row.delta), backgroundColor: chartRows.map(row => row.delta >= 0 ? '#d77a70' : '#36a68c'), borderRadius: 4, barThickness: 11 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `Perubahan IKD-SP: ${c.raw >= 0 ? '+' : ''}${fmt(c.raw)}` } } }, scales: { x: { grid: { color: '#edf1f4' }, ticks: { color: '#91a0ae', font: { size: 8 }, callback: value => Number(value).toFixed(2).replace('.', ',') } }, y: { grid: { display: false }, ticks: { color: '#718397', font: { size: 8 } } } } }
    });
    setHTML('sensitivityTableBody', sensitivityRowsCache.slice(0, 20).map(row => `<tr><td><div class="village-name">${safe(row.desa)}</div></td><td>${safe(row.kecamatan)}</td><td class="num-cell">${row.rankActive}</td><td class="num-cell">${row.rankTest}</td><td class="num-cell">${row.delta >= 0 ? '+' : ''}${fmt(row.delta)}</td><td class="num-cell">${row.rankShift > 0 ? '+' : ''}${row.rankShift}</td></tr>`).join(''));
    const stabilityText = rho == null ? 'Tidak dapat dihitung.' : rho >= .9 ? 'Peringkat relatif sangat stabil pada bobot uji ini.' : rho >= .75 ? 'Peringkat relatif cukup stabil, tetapi sebagian desa berpindah posisi.' : 'Peringkat cukup sensitif terhadap kombinasi bobot yang diuji; interpretasikan urutan desa dengan hati-hati.';
    setHTML('sensitivityNote', `<b>Membaca hasil sensitivitas</b><p>${stabilityText} Korelasi peringkat ${rho == null ? '—' : fmt(rho, 3)}; ${overlap} dari 20 desa teratas tetap berada di kelompok 20 teratas. Hasil ini hanya membandingkan bobot uji dengan bobot analisis aktif.</p>`);
  }

  function renderAnalytics() {
    renderScenarioComparison();
    renderPriority();
    renderValidation();
    renderSensitivity();
  }

  function renderParameterSummary() {
    const p = state.params;
    const items = [
      ['Harga pupuk campuran (HP)', `Rp${fmtInt(p.hp)}/kg`],
      ['Harga gabah padi (HK)', `Rp${fmtInt(p.hkPadi)}/kg`],
      ['Harga jagung (HK)', `Rp${fmtInt(p.hkJagung)}/kg`],
      ['FB padi irigasi', fmtPct(p.fbPadiIrigasi * 100, 2)],
      ['FB padi tadah hujan', fmtPct(p.fbPadiTadah * 100, 2)],
      ['FB jagung', fmtPct(p.fbJagung * 100, 2)],
    ];
    setHTML('parameterSummary', items.map(([label, value]) => `<div class="parameter-summary-row"><span>${label}</span><b>${value}</b></div>`).join(''));
    setText('weightMethodSummary', state.ahpMode === 'AHP'
      ? `AHP · ${state.ahpCount} matriks · CR ${Number(state.ahpCR).toFixed(3)}`
      : 'Sama rata · masing-masing 20%');
    const labels = MODEL.INDICATOR_LABELS;
    const list = state.weights5.map((weight, index) => `<div class="weight-summary-row"><span>${labels[index]}</span><b>${fmtPct(weight * 100, 1)}</b></div>`).join('');
    setHTML('weightSummaryList', list);
  }

  function renderWeightControls() {
    setText('ahpStatus', state.ahpStatus);
    const preview = state.weights5.map((weight, index) => `<div class="weight-preview-row"><span>${MODEL.INDICATOR_LABELS[index].split(' (')[0]}</span><b>${fmtPct(weight * 100, 1)}</b></div>`).join('');
    setHTML('weightPreview', preview);
  }

  function storageErrorMessage() {
    return 'Penyimpanan lokal browser tidak tersedia atau penuh. Ekspor backup JSON untuk mengamankan pekerjaan.';
  }

  function scenarioSummary() {
    const rows = activeRows();
    const base = scoreValues(rows, 0);
    const current = scoreValues(rows, state.shock);
    const priorities = buildPriorityRows();
    return {
      units: rows.length,
      meanBase: mean(base),
      meanScenario: mean(current),
      high: current.filter(value => value > state.threshold).length,
      p1: priorities.filter(item => item.priority === 'P1').length,
      p2: priorities.filter(item => item.priority === 'P2').length,
    };
  }

  function currentScenarioConfig() {
    return {
      model: state.model, threshold: state.threshold, shock: state.shock,
      compareShock: state.compareShock, compareCoverage: state.compareCoverage,
      coverageUplift: state.coverageUplift, params: { ...state.params },
      weights5: state.weights5.slice(), ahpMode: state.ahpMode,
      ahpCR: state.ahpCR, ahpCount: state.ahpCount,
      ahpStatus: state.ahpStatus,
    };
  }

  function saveCurrentScenario() {
    const name = String($('scenarioNameInput')?.value || '').trim();
    if (!name) { setText('scenarioSaveStatus', 'Isi nama skenario terlebih dahulu.'); $('scenarioNameInput')?.focus(); return; }
    const config = currentScenarioConfig();
    const item = {
      id: `sc-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      name, createdAt: new Date().toISOString(), config,
      summary: scenarioSummary(), dataVersion: dataMeta.importedAt || 'baseline',
    };
    savedScenarios = [item, ...savedScenarios].slice(0, 40);
    if (!writeLocalJSON(STORAGE_KEYS.scenarios, savedScenarios)) { setText('scenarioSaveStatus', storageErrorMessage()); return; }
    $('scenarioNameInput').value = '';
    setText('scenarioSaveStatus', `Skenario “${name}” tersimpan pada browser ini.`);
    renderSavedScenarios();
  }

  function renderSavedScenarios() {
    setText('savedScenarioCount', fmtInt(savedScenarios.length));
    if (!savedScenarios.length) {
      setHTML('savedScenarioList', '<div class="empty-state">Belum ada skenario tersimpan. Simpan kombinasi analisis melalui tombol di atas.</div>');
      return;
    }
    setHTML('savedScenarioList', savedScenarios.map(item => {
      const c = item.config || {}, m = item.summary || {};
      return `<div class="saved-scenario-item"><div class="saved-scenario-main"><div class="saved-scenario-title">${safe(item.name)}</div><div class="saved-scenario-meta">Model ${safe(c.model || '—')} · ${c.shock === 0 ? 'Kondisi dasar' : `+${safe(c.shock)}% harga`} · Ambang ${fmt(c.threshold, 2)} · ${safe(new Date(item.createdAt).toLocaleString('id-ID'))}</div><div class="saved-scenario-stats"><span>Rata-rata <b>${fmt(m.meanScenario)}</b></span><span>Tinggi <b>${fmtInt(m.high || 0)}</b></span><span>P1 <b>${fmtInt(m.p1 || 0)}</b></span></div></div><div class="saved-scenario-actions"><button class="mini-action" data-load-scenario="${safe(item.id)}">Muat</button><button class="mini-action danger-action" data-delete-scenario="${safe(item.id)}" aria-label="Hapus ${safe(item.name)}">Hapus</button></div></div>`;
    }).join(''));
    document.querySelectorAll('[data-load-scenario]').forEach(button => button.addEventListener('click', () => loadSavedScenario(button.dataset.loadScenario)));
    document.querySelectorAll('[data-delete-scenario]').forEach(button => button.addEventListener('click', () => deleteSavedScenario(button.dataset.deleteScenario)));
  }

  function syncParameterInputs() {
    const controls = [
      ['hpInput', 'hp', false], ['hkPadiInput', 'hkPadi', false], ['hkJagungInput', 'hkJagung', false],
      ['fbPadiIrigasiInput', 'fbPadiIrigasi', true], ['fbPadiTadahInput', 'fbPadiTadah', true], ['fbJagungInput', 'fbJagung', true],
    ];
    controls.forEach(([id, key, percent]) => { if ($(id)) $(id).value = String(percent ? state.params[key] * 100 : state.params[key]); });
    if ($('modelSelect')) $('modelSelect').value = String(state.model);
    if ($('thresholdInput')) $('thresholdInput').value = String(state.threshold);
    if ($('compareShockSelect')) $('compareShockSelect').value = String(state.compareShock);
    if ($('compareCoverageInput')) $('compareCoverageInput').value = String(state.compareCoverage);
  }

  function loadSavedScenario(id) {
    const item = savedScenarios.find(entry => entry.id === id);
    if (!item) return;
    const c = item.config || {};
    state.model = Number(c.model) === 5 ? 5 : 4;
    state.threshold = Math.min(.90, Math.max(.30, Number(c.threshold) || .66));
    state.shock = SHOCKS.includes(Number(c.shock)) ? Number(c.shock) : 30;
    state.compareShock = SHOCKS.includes(Number(c.compareShock)) ? Number(c.compareShock) : 50;
    state.compareCoverage = Math.min(30, Math.max(0, Number(c.compareCoverage) || 0));
    state.coverageUplift = Math.min(30, Math.max(0, Number(c.coverageUplift) || 0));
    state.params = { ...MODEL.DEFAULT_PARAMS, ...(c.params || {}) };
    state.weights5 = Array.isArray(c.weights5) && c.weights5.length === 5 ? c.weights5.map(Number) : MODEL.DEFAULT_WEIGHTS.slice();
    state.ahpMode = c.ahpMode || 'Sama rata';
    state.ahpCR = c.ahpCR ?? null;
    state.ahpCount = Number(c.ahpCount || 0);
    state.ahpStatus = c.ahpStatus || 'Skenario dimuat';
    syncParameterInputs();
    renderAll();
    renderOperational();
    setText('scenarioSaveStatus', `Skenario “${item.name}” berhasil dimuat.`);
  }

  function deleteSavedScenario(id) {
    savedScenarios = savedScenarios.filter(item => item.id !== id);
    if (!writeLocalJSON(STORAGE_KEYS.scenarios, savedScenarios)) { setText('scenarioSaveStatus', storageErrorMessage()); return; }
    renderSavedScenarios();
  }

  function recommendationFor(item) {
    const driver = item.driver || { key: '', label: 'Belum tersedia', recommendation: 'Periksa kelengkapan indikator.' };
    const actions = {
      ar: { title: 'Verifikasi harga pupuk dan nilai jual komoditas', check: 'Catat harga transaksi pupuk di kios/toko serta harga jual gabah atau jagung pada periode yang sama. Bandingkan harga transaksi dengan HET yang berlaku dan dokumentasikan lokasi serta tanggal.', evidence: 'Rasio keterjangkauan pupuk (AR) menjadi indikator relatif tertinggi.', reviewer: 'Penyuluh pertanian · pemerintah desa · instansi pertanian terkait' },
      fb: { title: 'Validasi struktur biaya usaha tani lokal', check: 'Kumpulkan atau konfirmasi biaya pupuk dan total biaya produksi untuk komoditas serta tipe lahan dominan. Ganti angka pendekatan luar wilayah jika bukti lokal tersedia.', evidence: 'Beban biaya pupuk (FB) menjadi indikator relatif tertinggi.', reviewer: 'Penyuluh pertanian · kelompok tani · peneliti/instansi pertanian' },
      dependensi: { title: 'Periksa ketergantungan ekonomi pada pertanian', check: 'Konfirmasi luas/komposisi usaha tani dan sumber penghasilan rumah tangga menggunakan data desa terbaru. Pisahkan proksi intensitas lahan dari data pendapatan aktual.', evidence: 'Ketergantungan pertanian (proksi) menjadi indikator relatif tertinggi.', reviewer: 'Pemerintah desa · penyuluh · pengelola data pertanian' },
      gap: { title: 'Periksa jangkauan dan pencatatan subsidi pupuk', check: 'Cocokkan pengguna pupuk, penerima subsidi, kelayakan, dan distribusi pada periode data yang sama. Bedakan desa tanpa catatan dari desa dengan cakupan nol.', evidence: 'Akses pasokan (proksi cakupan subsidi) menjadi indikator relatif tertinggi.', reviewer: 'Penyuluh · pemerintah desa · petugas/instansi pupuk terkait' },
      kemiskinan: { title: 'Validasi indikator kerentanan ekonomi', check: 'Periksa tahun referensi, definisi, dan kesesuaian unit data kemiskinan sebelum menggunakannya untuk penargetan. Jangan menurunkan daftar penerima bantuan langsung dari indeks ini.', evidence: 'Proksi kerentanan ekonomi menjadi indikator relatif tertinggi.', reviewer: 'Pemerintah desa · pengelola data sosial · instansi terkait' },
    };
    const action = actions[driver.key] || { title: 'Periksa kelengkapan profil desa', check: 'Tinjau sumber, tahun, definisi, dan konsistensi indikator yang digunakan sebelum menentukan tindak lanjut.', evidence: 'Belum ada indikator dominan yang dapat ditentukan.', reviewer: 'Pemerintah desa · pengelola data terkait' };
    const fstLabel = item.fst != null ? `FST +${fmt(item.fst, 0)}%` : String(getFstStatus(item.row) || '').includes('Tidak melewati') ? 'FST >+200% dalam rentang uji' : 'FST tidak tersedia';
    const trigger = item.priority === 'P1' ? 'IKD-SP dasar di atas ambang atau FST ≤ 30%' : item.priority === 'P2' ? 'Skor skenario di atas ambang atau FST ≤ 50%' : 'Belum memenuhi pemicu P1/P2 pada parameter aktif';
    return { ...action, driver, trigger, fstLabel, evidenceText: `${action.evidence} IKD-SP dasar ${fmt(item.base)}; skenario ${fmt(item.scenario)}; ${fstLabel}.`, urgency: item.priority === 'P1' ? 'Verifikasi awal diprioritaskan' : item.priority === 'P2' ? 'Verifikasi terjadwal' : 'Pemantauan berkala' };
  }

  function getOperationsRows() {
    return buildPriorityRows().map(item => ({ ...item, action: recommendationFor(item) }));
  }

  function renderOperational() {
    operationsRowsCache = getOperationsRows();
    const counts = ['P1', 'P2', 'P3'].map(level => operationsRowsCache.filter(item => item.priority === level).length);
    setText('opsP1', fmtInt(counts[0])); setText('opsP2', fmtInt(counts[1])); setText('opsP3', fmtInt(counts[2]));
    setText('opsDataRows', fmtInt(BASE_DATA.length));
    setText('opsDataVersion', dataMeta.importedAt ? `Pembaruan lokal · ${new Date(dataMeta.importedAt).toLocaleDateString('id-ID')}` : 'Dataset bawaan · 208 desa');
    const active = operationsRowsCache.filter(item => item.priority !== 'P3').slice(0, 12);
    const shown = active.length ? active : operationsRowsCache.slice(0, 6);
    setText('opsActionCount', `${fmtInt(counts[0] + counts[1])} UNIT P1/P2`);
    setText('opsRecommendationNote', `Menampilkan ${fmtInt(shown.length)} dari ${fmtInt(operationsRowsCache.length)} unit. Urutan mengikuti aturan P1–P3, skor skenario, dan FST.`);
    setHTML('opsRecommendationList', shown.map(item => {
      const row = item.row, action = item.action;
      return `<article class="ops-action-card ${item.priority.toLowerCase()}"><div class="ops-action-top"><span class="priority-pill priority-${item.priority.toLowerCase()}">${item.priority} · ${item.priority === 'P1' ? 'Segera ditinjau' : item.priority === 'P2' ? 'Perlu perhatian' : 'Pemantauan'}</span><span class="ops-action-rank">#${String(item.rank).padStart(2, '0')}</span></div><h3>${safe(row.desa)}</h3><div class="ops-action-district">Kecamatan ${safe(row.kecamatan)}</div><div class="ops-action-evidence"><b>Dasar screening</b><span>${safe(action.trigger)}. ${safe(action.evidenceText)}</span></div><div class="ops-action-proposal"><b>${safe(action.title)}</b><p>${safe(action.check)}</p></div><div class="ops-action-meta"><span><b>Ritme:</b> ${safe(action.urgency)}</span><span><b>Penelaah:</b> ${safe(action.reviewer)}</span></div><div class="ops-action-caveat">Catatan data: AR/FB masih berupa estimasi kecamatan yang diwariskan ke desa. Validasi lapangan diperlukan.</div></article>`;
    }).join('') || '<div class="empty-state">Tidak ada unit yang dapat ditampilkan dengan parameter aktif.</div>');
    renderSavedScenarios();
    const quality = [
      ['IKP FSVA kontinu', `${BASE_DATA.filter(row => row.ikp != null && Number.isFinite(Number(row.ikp))).length}/${BASE_DATA.length}`],
      ['Cakupan subsidi', `${BASE_DATA.filter(row => row.gapRaw != null || row.coverage != null).length}/${BASE_DATA.length}`],
      ['Akses kios', kioskRecords.length ? `${kioskRecords.length} titik diimpor` : 'Belum diimpor'],
      ['Data desa terkini', dataMeta.importedAt ? new Date(dataMeta.importedAt).toLocaleString('id-ID') : 'Bundled baseline'],
    ];
    setHTML('opsDataQuality', quality.map(([label, value]) => `<div><span>${safe(label)}</span><b>${safe(value)}</b></div>`).join(''));
    const stats = scenarioSummary();
    setHTML('reportPreview', `<div class="report-preview-title">SI-TANGGUH · Kabupaten Sragen</div><div class="report-preview-sub">Model ${state.model === 5 ? 4 : 3} indikator · ${state.shock === 0 ? 'Kondisi dasar' : `Guncangan harga +${state.shock}%`} · Ambang ${fmt(state.threshold, 2)}</div><div class="report-preview-stats"><div><small>Unit</small><b>${fmtInt(stats.units)}</b></div><div><small>Rata-rata</small><b>${fmt(stats.meanScenario)}</b></div><div><small>Kategori tinggi</small><b>${fmtInt(stats.high)}</b></div></div><div class="report-preview-foot">${fmtInt(counts[0])} unit P1 · ${fmtInt(counts[1])} unit P2 · ${fmtInt(savedScenarios.length)} skenario tersimpan</div>`);
  }

  function validateBaseDataset(rows, compareWithBaseline = true) {
    const result = { valid: false, message: '', rows: Array.isArray(rows) ? rows.length : 0 };
    if (!Array.isArray(rows) || rows.length !== DATA.length) { result.message = `Dataset harus memuat tepat ${DATA.length} desa/kelurahan.`; return result; }
    const keys = new Set(), allowed = new Set(DATA.map(row => `${normName(row.kecamatan)}|${normName(row.desa)}`));
    for (const row of rows) {
      const key = `${normName(row.kecamatan)}|${normName(row.desa)}`;
      if (!row.kecamatan || !row.desa || !key.replace('|','') || keys.has(key)) { result.message = 'Nama kecamatan/desa kosong atau terdapat pasangan wilayah duplikat.'; return result; }
      if (compareWithBaseline && !allowed.has(key)) { result.message = `Pasangan wilayah tidak ditemukan pada baseline: ${row.kecamatan} · ${row.desa}.`; return result; }
      const required = ['dependensiRaw','kemiskinanRaw','shareJagung','shareTadah','ikp'];
      for (const field of required) {
        const value = Number(row[field]);
        if (row[field] == null || row[field] === '' || !Number.isFinite(value)) { result.message = `Nilai ${field} tidak valid pada ${row.desa}, ${row.kecamatan}.`; return result; }
      }
      const in01 = ['dependensiRaw','kemiskinanRaw','shareJagung','shareTadah'];
      if (in01.some(field => Number(row[field]) < 0 || Number(row[field]) > 1) || Number(row.ikp) < 0 || Number(row.ikp) > 100) { result.message = `Nilai berada di luar rentang pada ${row.desa}, ${row.kecamatan}. Rasio harus 0–1 dan IKP 0–100.`; return result; }
      ['gapRaw','coverage','porsiPengguna'].forEach(field => { if (row[field] != null && row[field] !== '' && (!Number.isFinite(Number(row[field])) || Number(row[field]) < 0 || Number(row[field]) > 1)) result.message = `Nilai ${field} harus kosong atau berada di antara 0 dan 1.`; });
      if (result.message) return result;
      keys.add(key);
    }
    if (compareWithBaseline && keys.size !== allowed.size) { result.message = 'Pasangan wilayah harus cocok 100% dengan baseline. Gunakan template pembaruan agar tidak ada desa yang terlewat.'; return result; }
    result.valid = true;
    return result;
  }

  function parseBaseDataCSV(text) {
    const rows = parseCSVRows(text);
    if (rows.length < 2) throw new Error('CSV tidak memiliki baris data.');
    const headers = rows[0].map(value => normName(value));
    const col = (...names) => headers.findIndex(value => names.map(normName).includes(value));
    const required = { kecamatan: col('kecamatan'), desa: col('desa','kelurahan'), dependensiRaw: col('dependensiRaw','dependensi_raw'), kemiskinanRaw: col('kemiskinanRaw','kemiskinan_raw'), shareJagung: col('shareJagung','share_jagung'), shareTadah: col('shareTadah','share_tadah'), ikp: col('ikp') };
    const missing = Object.entries(required).filter(([, index]) => index < 0).map(([name]) => name);
    if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(', ')}.`);
    const optional = { gapRaw: col('gapRaw','gap_subsidi_raw'), coverage: col('coverage','cakupan_subsidi'), porsiPengguna: col('porsiPengguna','porsi_pengguna_pupuk'), source: col('sumber_data','source'), reference: col('referensi_data','reference'), updated: col('tanggal_pembaruan','updated_at'), verification: col('status_verifikasi','verification_status') };
    const baseByKey = new Map(BASE_DATA.map(row => [`${normName(row.kecamatan)}|${normName(row.desa)}`, row]));
    const num = (cells, index, nullable = false) => { const raw = index < 0 ? '' : String(cells[index] ?? '').trim(); if (!raw) return nullable ? null : NaN; const value = Number(raw.replace(',', '.')); return Number.isFinite(value) ? value : NaN; };
    const parsed = rows.slice(1).map((cells, index) => {
      const kecamatan = String(cells[required.kecamatan] || '').trim();
      const desa = String(cells[required.desa] || '').trim();
      const key = `${normName(kecamatan)}|${normName(desa)}`;
      const previous = baseByKey.get(key) || {};
      const gap = num(cells, optional.gapRaw, true);
      const coverageInput = num(cells, optional.coverage, true);
      const gapRaw = gap == null && coverageInput != null ? 1 - coverageInput : gap;
      const coverage = coverageInput == null && gapRaw != null ? 1 - gapRaw : coverageInput;
      return {
        ...previous, kecamatan, desa,
        dependensiRaw: num(cells, required.dependensiRaw),
        kemiskinanRaw: num(cells, required.kemiskinanRaw),
        shareJagung: num(cells, required.shareJagung),
        shareTadah: num(cells, required.shareTadah),
        ikp: num(cells, required.ikp),
        gapRaw, coverage,
        porsiPengguna: num(cells, optional.porsiPengguna, true),
        aksesTersedia: coverage != null,
        dataSource: optional.source >= 0 ? String(cells[optional.source] || '').trim() : '',
        dataReference: optional.reference >= 0 ? String(cells[optional.reference] || '').trim() : '',
        dataUpdated: optional.updated >= 0 ? String(cells[optional.updated] || '').trim() : '',
        verificationStatus: optional.verification >= 0 ? String(cells[optional.verification] || '').trim() : '',
      };
    });
    if (parsed.length !== DATA.length) throw new Error(`Jumlah baris CSV ${parsed.length}; seharusnya ${DATA.length}.`);
    const validation = validateBaseDataset(parsed);
    if (!validation.valid) throw new Error(validation.message);
    return parsed;
  }

  function downloadDataTemplate() {
    downloadCSV('template_pembaruan_data_desa_si-tangguh.csv', BASE_DATA, [
      ['kecamatan', x => x.kecamatan], ['desa', x => x.desa], ['dependensiRaw', x => x.dependensiRaw], ['kemiskinanRaw', x => x.kemiskinanRaw], ['gapRaw', x => x.gapRaw], ['shareJagung', x => x.shareJagung], ['shareTadah', x => x.shareTadah], ['ikp', x => x.ikp], ['coverage', x => x.coverage], ['porsiPengguna', x => x.porsiPengguna], ['sumber_data', x => x.dataSource || ''], ['referensi_data', x => x.dataReference || ''], ['tanggal_pembaruan', x => x.dataUpdated || ''], ['status_verifikasi', x => x.verificationStatus || '']
    ]);
  }

  function handleDataImport(file) {
    if (!file) return;
    setText('dataUpdateStatus', 'Memeriksa struktur, cakupan wilayah, dan rentang nilai CSV…');
    file.text().then(text => {
      const rows = parseBaseDataCSV(text);
      const importedAt = new Date().toISOString();
      const meta = { source: 'Impor CSV lokal', importedAt, filename: file.name, rows: rows.length, note: 'Diperbarui melalui Pusat Operasional' };
      if (!writeLocalJSON(STORAGE_KEYS.data, rows) || !writeLocalJSON(STORAGE_KEYS.dataMeta, meta)) throw new Error(storageErrorMessage());
      BASE_DATA = rows; dataMeta = meta;
      renderAll(); renderOperational();
      setText('dataUpdateStatus', `Pembaruan berhasil: ${fmtInt(rows.length)} pasangan kecamatan–desa diterapkan pada browser ini. Periksa sumber dan status verifikasi tiap baris.`);
    }).catch(error => setText('dataUpdateStatus', `Pembaruan ditolak: ${error.message || 'CSV tidak dapat dibaca.'}`));
  }

  function resetBundledData() {
    BASE_DATA = DATA.map(row => ({ ...row }));
    dataMeta = { source: 'Dataset bawaan SI-TANGGUH', importedAt: null, filename: '', rows: BASE_DATA.length, note: 'Baseline paket SI-TANGGUH Tahap 4' };
    try { localStorage.removeItem(STORAGE_KEYS.data); localStorage.removeItem(STORAGE_KEYS.dataMeta); } catch (_) {}
    renderAll(); renderOperational();
    setText('dataUpdateStatus', 'Dataset bawaan dipulihkan. Perubahan CSV lokal telah dihapus dari browser ini.');
  }

  function downloadJSON(filename, value) {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  function fullBackupObject() {
    return {
      format: 'SI-TANGGUH-BACKUP', version: 1, createdAt: new Date().toISOString(),
      baseData: BASE_DATA, dataMeta, scenarios: savedScenarios, kiosks: kioskRecords,
      currentConfig: currentScenarioConfig(),
    };
  }

  function restoreConfig(config) {
    if (!config || typeof config !== 'object') return;
    const c = config;
    state.model = Number(c.model) === 5 ? 5 : 4;
    state.threshold = Math.min(.90, Math.max(.30, Number(c.threshold) || .66));
    state.shock = SHOCKS.includes(Number(c.shock)) ? Number(c.shock) : 30;
    state.compareShock = SHOCKS.includes(Number(c.compareShock)) ? Number(c.compareShock) : 50;
    state.compareCoverage = Math.min(30, Math.max(0, Number(c.compareCoverage) || 0));
    state.coverageUplift = Math.min(30, Math.max(0, Number(c.coverageUplift) || 0));
    state.params = { ...MODEL.DEFAULT_PARAMS, ...(c.params || {}) };
    state.weights5 = Array.isArray(c.weights5) && c.weights5.length === 5 ? c.weights5.map(Number) : MODEL.DEFAULT_WEIGHTS.slice();
    state.ahpMode = c.ahpMode || 'Sama rata'; state.ahpCR = c.ahpCR ?? null;
    state.ahpCount = Number(c.ahpCount || 0); state.ahpStatus = c.ahpStatus || 'Konfigurasi dipulihkan dari backup.';
    syncParameterInputs();
  }

  function handleFullBackupImport(file) {
    if (!file) return;
    file.text().then(text => {
      const backup = JSON.parse(text);
      if (backup.format !== 'SI-TANGGUH-BACKUP' || !Array.isArray(backup.baseData)) throw new Error('Format backup bukan SI-TANGGUH yang dikenali.');
      const validation = validateBaseDataset(backup.baseData);
      if (!validation.valid) throw new Error(validation.message);
      if (!Array.isArray(backup.scenarios) || backup.scenarios.some(item => !item || !item.id || !item.config) || !Array.isArray(backup.kiosks) || backup.kiosks.some(k => !Number.isFinite(Number(k.latitude)) || Number(k.latitude) < -90 || Number(k.latitude) > 90 || !Number.isFinite(Number(k.longitude)) || Number(k.longitude) < -180 || Number(k.longitude) > 180)) throw new Error('Bagian skenario atau koordinat kios dalam backup tidak valid.');
      if (!writeLocalJSON(STORAGE_KEYS.data, backup.baseData) || !writeLocalJSON(STORAGE_KEYS.dataMeta, backup.dataMeta || {}) || !writeLocalJSON(STORAGE_KEYS.scenarios, backup.scenarios) || !writeLocalJSON(STORAGE_KEYS.kiosks, backup.kiosks)) throw new Error(storageErrorMessage());
      BASE_DATA = backup.baseData; dataMeta = backup.dataMeta || { source: 'Backup dipulihkan', importedAt: new Date().toISOString(), rows: BASE_DATA.length };
      savedScenarios = backup.scenarios; kioskRecords = backup.kiosks;
      restoreConfig(backup.currentConfig);
      renderAll(); renderOperational();
      if (mapReady) drawKioskMarkers();
      setText('backupStatus', `Backup dipulihkan · ${fmtInt(BASE_DATA.length)} unit desa · ${fmtInt(savedScenarios.length)} skenario · ${fmtInt(kioskRecords.length)} kios.`);
    }).catch(error => setText('backupStatus', `Pemulihan gagal: ${error.message || 'file tidak valid.'}`));
  }

  function printAnalyticalReport() {
    const rows = getOperationsRows();
    const summary = scenarioSummary();
    const priorities = rows.filter(item => item.priority !== 'P3').slice(0, 15);
    const rhoRows = CURRENT_DATA.filter(row => row[`ikd${state.model}`] != null && row.ikp != null);
    const rho = spearmanCorrelation(rhoRows.map(row => [row[`ikd${state.model}`], row.ikp]));
    const timestamp = new Date().toLocaleString('id-ID');
    const actionRows = priorities.map(item => `<tr><td>${item.rank}</td><td>${safe(item.row.desa)}, ${safe(item.row.kecamatan)}</td><td>${item.priority}</td><td>${fmt(item.scenario)}</td><td>${safe(item.action.title)}</td><td>${safe(item.action.check)}</td></tr>`).join('');
    $('printReportRoot').innerHTML = `<div class="print-report"><header><div class="print-report-brand">SI-TANGGUH · SRAGEN</div><h1>Laporan Analisis Ketangguhan Desa terhadap Guncangan Harga Pupuk</h1><p class="print-report-sub">Dihasilkan ${safe(timestamp)} · Dokumen analisis prototipe untuk bahan pemeriksaan dan diskusi</p></header><section><h2>1. Ringkasan eksekutif</h2><div class="print-kpis"><div><small>Unit dianalisis</small><b>${fmtInt(summary.units)}</b></div><div><small>Rata-rata IKD-SP dasar</small><b>${fmt(summary.meanBase)}</b></div><div><small>Rata-rata skenario</small><b>${fmt(summary.meanScenario)}</b></div><div><small>Kategori tinggi</small><b>${fmtInt(summary.high)}</b></div></div><p>Model IKD-SP ${state.model === 5 ? 4 : 3} indikator, kenaikan harga pupuk ${state.shock === 0 ? 'kondisi dasar (0%)' : `+${state.shock}%`}, ambang kategori tinggi ${fmt(state.threshold, 2)}. Screening prioritas: P1 ${fmtInt(rows.filter(x=>x.priority==='P1').length)}, P2 ${fmtInt(rows.filter(x=>x.priority==='P2').length)}, P3 ${fmtInt(rows.filter(x=>x.priority==='P3').length)}.</p></section><section><h2>2. Parameter dan sumber data</h2><table><tbody><tr><th>Harga pupuk campuran</th><td>Rp${fmtInt(state.params.hp)}/kg</td><th>Harga gabah</th><td>Rp${fmtInt(state.params.hkPadi)}/kg</td></tr><tr><th>Harga jagung</th><td>Rp${fmtInt(state.params.hkJagung)}/kg</td><th>Metode bobot</th><td>${safe(state.ahpMode)}</td></tr><tr><th>Versi data</th><td colspan="3">${safe(dataMeta.source || 'Dataset bawaan')} · ${safe(dataMeta.filename || 'paket awal')} · ${BASE_DATA.length} desa</td></tr><tr><th>Data subsidi</th><td colspan="3">${BASE_DATA.filter(row=>row.gapRaw!=null).length}/${BASE_DATA.length} desa memiliki indikator cakupan subsidi</td></tr></tbody></table><p>Uji hubungan IKD-SP dan IKP FSVA 2025: Spearman ρ = ${rho == null ? 'tidak tersedia' : fmt(rho,3)} (n=${fmtInt(rhoRows.length)}). Ini merupakan uji hubungan/kesesuaian konstruk, bukan akurasi prediksi atau bukti sebab-akibat.</p></section><section><h2>3. Agenda verifikasi prioritas</h2><table><thead><tr><th>No.</th><th>Wilayah</th><th>Prioritas</th><th>IKD-SP</th><th>Fokus awal</th><th>Langkah pemeriksaan</th></tr></thead><tbody>${actionRows || '<tr><td colspan="6">Tidak ada unit P1/P2 pada parameter aktif.</td></tr>'}</tbody></table><p>Daftar menggunakan aturan screening: P1 jika IKD-SP dasar di atas ambang atau FST ≤30%; P2 jika IKD-SP skenario di atas ambang atau FST ≤50%; selain itu P3. Hasil perlu diverifikasi sebelum digunakan untuk keputusan program.</p></section><section><h2>4. Batas interpretasi</h2><ul><li>AR dan FB saat ini memakai pendekatan tingkat kecamatan yang diwariskan ke desa.</li><li>Model 4 indikator (dengan akses) hanya mencakup unit yang memiliki data cakupan subsidi.</li><li>Koordinat kios harus berasal dari sumber terverifikasi. Jarak spasial pada peta menggunakan garis lurus dari pusat pendekatan desa, bukan waktu tempuh jaringan jalan.</li><li>Bobot AHP ahli belum tersedia kecuali pengguna mengunggah matriks yang lolos uji konsistensi.</li><li>Rekomendasi adalah agenda verifikasi awal. Sistem belum menetapkan penerima, besaran bantuan, anggaran, atau keputusan administratif.</li><li>Data dan skenario yang diubah tersimpan lokal pada browser; dokumen ini tidak menunjukkan sinkronisasi ke server pemerintah.</li></ul></section><footer>SI-TANGGUH · Sistem Informasi Ketangguhan Desa terhadap Guncangan Harga Pupuk · ${safe(timestamp)}</footer></div>`;
    window.print();
  }

  function recalculateModel() {
    CURRENT_DATA = MODEL.computeDataset(BASE_DATA, state.params, state.weights5, state.threshold);
  }

  function renderAll() {
    recalculateModel();
    syncModelControls();
    renderWeightControls();
    renderParameterSummary();
    renderOverview();
    renderProfile();
    renderSpatialAccess();
    renderSimulator();
    renderResilience();
    if (state.page === 'analytics' || document.getElementById('analysisAccordion')?.open) renderAnalytics();
    if (state.page === 'operations' || document.getElementById('operationsAccordion')?.open) renderOperational();
    updateMapStyles();
  }

  function goTo(page) {
    state.page = page;
    document.querySelectorAll('.page').forEach(el => el.classList.toggle('active', el.id === `page-${page}`));
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === page));
    const titles = { overview: 'Ringkasan', map: 'Peta & Profil Desa', simulator: 'Simulasi Kebijakan', analytics: 'Analisis Lanjutan', resilience: 'Ketahanan Desa', operations: 'Pusat Operasional', method: 'Metodologi' };
    setText('crumbTitle', titles[page] || 'Ringkasan');
    if (page === 'map') renderMap();
    if (page === 'analytics') renderAnalytics();
    if (page === 'operations') renderOperational();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function downloadCSV(filename, rows, columns) {
    const escapeCSV = value => {
      const s = value == null ? '' : String(value);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [columns.map(c => escapeCSV(c[0])).join(','), ...rows.map(row => columns.map(c => escapeCSV(c[1](row))).join(','))].join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  function downloadAHPTemplate() {
    const csv = [
      '1,3,3,2',
      '0.3333333333,1,1,0.5',
      '0.3333333333,1,1,0.5',
      '0.5,2,2,1',
    ].join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'template_ahp_sitangguh_4x4.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  // Navigation and global controls
  document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => goTo(btn.dataset.page)));
  document.querySelectorAll('[data-goto]').forEach(btn => btn.addEventListener('click', () => goTo(btn.dataset.goto)));
  $('modelSelect').addEventListener('change', e => {
    state.model = Number(e.target.value);
    state.selectedDistrict = '';
    state.selectedVillageKey = null;
    const ds = $('districtSelect'); if (ds) ds.dataset.built = '';
    renderAll();
  });
  $('thresholdInput').addEventListener('input', e => { state.threshold = Number(e.target.value); renderAll(); });
  function setShock(value) { state.shock = Number(value); syncModelControls(); renderAll(); }
  $('shockInput').addEventListener('input', e => setShock(selectedShockFromIndex(e.target.value)));
  $('simShockInput').addEventListener('input', e => setShock(selectedShockFromIndex(e.target.value)));
  document.querySelectorAll('[data-shock]').forEach(btn => btn.addEventListener('click', () => setShock(Number(btn.dataset.shock))));
  $('coverageInput').addEventListener('input', e => { state.coverageUplift = Number(e.target.value); renderSimulator(); });
  $('compareShockSelect').addEventListener('change', e => { state.compareShock = Number(e.target.value); renderScenarioComparison(); });
  $('compareCoverageInput').addEventListener('input', e => { state.compareCoverage = Number(e.target.value); renderScenarioComparison(); });
  $('priorityFilter').addEventListener('change', renderPriority);

  const sensitivityIds = ['sensAR', 'sensFB', 'sensDEP', 'sensGAP', 'sensECO'];
  sensitivityIds.forEach((id, index) => $(id).addEventListener('input', e => {
    state.sensitivityWeights5[index] = Number(e.target.value);
    renderSensitivity();
  }));
  $('resetSensitivity').addEventListener('click', () => {
    state.sensitivityWeights5 = [20, 20, 20, 20, 20];
    renderSensitivity();
  });

  const parameterControls = [
    ['hpInput', 'hp', 4850], ['hkPadiInput', 'hkPadi', 8000], ['hkJagungInput', 'hkJagung', 5500],
    ['fbPadiIrigasiInput', 'fbPadiIrigasi', 10.59], ['fbPadiTadahInput', 'fbPadiTadah', 11.68], ['fbJagungInput', 'fbJagung', 10.97],
  ];
  parameterControls.forEach(([id, key, fallback]) => {
    const control = $(id);
    control.addEventListener('change', () => {
      const value = Number(control.value);
      if (!Number.isFinite(value) || value <= 0) {
        control.value = String(key.startsWith('fb') ? fallback : fallback);
        return;
      }
      state.params[key] = key.startsWith('fb') ? value / 100 : value;
      renderAll();
    });
  });
  $('resetParams').addEventListener('click', () => {
    state.params = { ...MODEL.DEFAULT_PARAMS };
    parameterControls.forEach(([id, key]) => {
      const control = $(id);
      control.value = String(key.startsWith('fb') ? state.params[key] * 100 : state.params[key]);
    });
    renderAll();
  });

  $('ahpUpload').addEventListener('change', async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    try {
      const matrices = await Promise.all(files.map(async file => MODEL.parseCSVMatrix(await file.text())));
      const result = MODEL.aggregateAHP(matrices);
      state.weights5 = result.weights;
      state.ahpMode = 'AHP';
      state.ahpCR = result.cr;
      state.ahpCount = result.count;
      state.ahpStatus = `AHP diterapkan · ${result.count} matriks lolos · CR agregat ${result.cr.toFixed(3)}.`;
    } catch (error) {
      state.weights5 = MODEL.DEFAULT_WEIGHTS.slice();
      state.ahpMode = 'AHP';
      state.ahpCR = MODEL.DEFAULT_AHP_CR;
      state.ahpCount = 1;
      state.ahpStatus = `${error.message} Bobot AHP literatur digunakan.`;
    }
    renderAll();
  });
  $('downloadAHPTemplate').addEventListener('click', downloadAHPTemplate);
  $('resetWeights').addEventListener('click', () => {
    state.weights5 = MODEL.DEFAULT_WEIGHTS.slice();
    state.ahpMode = 'AHP';
    state.ahpCR = MODEL.DEFAULT_AHP_CR;
    state.ahpCount = 1;
    state.ahpStatus = AHP_DEFAULT_STATUS;
    $('ahpUpload').value = '';
    renderAll();
  });

  $('districtSelect').addEventListener('change', e => setSelectedDistrict(e.target.value, Boolean(e.target.value)));
  $('villageSelect').addEventListener('change', e => {
    state.selectedVillageKey = e.target.value;
    const row = activeRows().find(r => `${normName(r.kecamatan)}|${normName(r.desa)}` === e.target.value);
    if (row) state.selectedDistrict = row.kecamatan;
    renderProfile();
    const featureItem = villageSpatialFeatures.find(item => item.key === e.target.value);
    if (featureItem && map) map.fitBounds(featureItem.layer.getBounds().pad(.12), { maxZoom: 14 });
    if (state.mapLevel !== 'village') { state.mapLevel = 'village'; $('mapLevelSelect').value = 'village'; if (villageLayer && map && !map.hasLayer(villageLayer)) villageLayer.addTo(map); }
    updateMapStyles();
  });
  $('resetMap').addEventListener('click', () => {
    state.selectedDistrict = '';
    state.selectedVillageKey = null;
    renderProfile();
    if (map && mapBounds) map.fitBounds(mapBounds, { padding: [12, 12] });
    updateMapStyles();
    setText('mapStatus', 'Menampilkan seluruh Kabupaten Sragen');
  });
  $('mapLevelSelect').addEventListener('change', e => {
    state.mapLevel = e.target.value === 'district' ? 'district' : 'village';
    if (state.mapLevel === 'village' && villageLayer && map && !map.hasLayer(villageLayer)) villageLayer.addTo(map);
    if (state.mapLevel === 'district' && villageLayer && map && map.hasLayer(villageLayer)) map.removeLayer(villageLayer);
    updateMapStyles();
    setText('mapStatus', state.mapLevel === 'village' ? 'Peta tingkat desa/kelurahan' : 'Peta agregasi tingkat kecamatan');
  });
  $('mapMetricSelect').addEventListener('change', e => {
    state.mapMetric = ['ikd', 'ikp', 'coverageGap', 'fst'].includes(e.target.value) ? e.target.value : 'ikd';
    updateMapStyles();
    renderSpatialAccess();
  });
  $('kioskCsvInput').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      kioskRecords = parseKioskCSV(await file.text());
      writeLocalJSON(STORAGE_KEYS.kiosks, kioskRecords);
      if (mapReady && map) drawKioskMarkers();
      renderSpatialAccess();
      setText('mapStatus', `${fmtInt(kioskRecords.length)} titik kios dimuat`);
    } catch (error) {
      kioskRecords = [];
      if (kioskLayer && map) {
        if (mapLayerControl) mapLayerControl.removeLayer(kioskLayer);
        map.removeLayer(kioskLayer);
      }
      kioskLayer = null;
      renderSpatialAccess();
      setText('kioskImportStatus', error.message || 'File CSV tidak dapat dibaca.');
      setText('kioskLayerStatus', 'Format tidak valid');
      $('kioskLayerStatus').classList.add('quality-pending');
    }
  });
  $('downloadKioskTemplate').addEventListener('click', downloadKioskTemplate);
  $('exportSpatialAccess').addEventListener('click', () => {
    if (!spatialAccessRowsCache.length) {
      setText('kioskImportStatus', 'Belum ada jarak yang dapat diekspor. Impor koordinat kios terlebih dahulu.');
      return;
    }
    downloadCSV('sitangguh_aksesibilitas_kios_desa.csv', spatialAccessRowsCache, [
      ['Kecamatan', x => x.kecamatan], ['Desa', x => x.desa], ['Nama_Kios_Terdekat', x => x.kiosk], ['Latitude_Kios', x => x.kioskLat], ['Longitude_Kios', x => x.kioskLon], ['Sumber_Koordinat_Kios', x => x.kioskSource], ['Tanggal_Verifikasi_Kios', x => x.kioskVerified], ['Jarak_Garis_Lurus_km', x => x.distance], ['IKD_SP_Model_Aktif', x => x.ikd], ['Latitude_Pusat_Desa_Pendekatan', x => x.centerLat], ['Longitude_Pusat_Desa_Pendekatan', x => x.centerLon], ['Metode_Jarak', () => 'Haversine dari pusat bounding-box poligon']
    ]);
  });
  $('exportScenario').addEventListener('click', () => {
    const rows = activeRows().map(r => ({ row: r, base: getScore(r, 0), scenario: getScore(r, state.shock) }));
    downloadCSV('sitangguh_simulasi_harga.csv', rows, [
      ['Kecamatan', x => x.row.kecamatan], ['Desa', x => x.row.desa], ['IKD_SP_Dasar', x => x.base], ['Skenario_Kenaikan', () => `${state.shock}%`], ['IKD_SP_Skenario', x => x.scenario], ['Perubahan_Indeks', x => Number(x.scenario) - Number(x.base)], ['Kategori', x => getCategory(x.scenario)]
    ]);
  });
  $('exportCoverage').addEventListener('click', () => {
    const rows = coverageSimulation();
    downloadCSV('sitangguh_simulasi_cakupan_subsidi.csv', rows, [
      ['Kecamatan', x => x.kecamatan], ['Desa', x => x.desa], ['Cakupan_Subsidi_Dasar', x => x.coverage], ['Tambahan_Cakupan_pp', () => state.coverageUplift], ['IKD_SP_5_Dasar', x => x.ikd5], ['IKD_SP_5_Simulasi', x => x.coverageScore], ['Perubahan_Indeks', x => x.coverageDelta], ['Kategori_Simulasi', x => x.coverageCategory]
    ]);
  });
  $('exportFst').addEventListener('click', () => {
    const rows = activeRows();
    downloadCSV('sitangguh_fst.csv', rows, [
      ['Kecamatan', x => x.kecamatan], ['Desa', x => x.desa], ['IKD_SP_Dasar', x => state.model === 5 ? x.ikd5 : x.ikd4], ['FST_Persen', x => getFst(x)], ['Status_FST', x => getFstStatus(x)]
    ]);
  });
  $('exportComparison').addEventListener('click', () => downloadCSV('sitangguh_perbandingan_skenario.csv', comparisonRowsCache, [
    ['Kecamatan', x => x.kecamatan], ['Desa', x => x.desa], ['Model', x => x.model], ['IKD_SP_Dasar', x => x.baseline], ['IKD_SP_Tekanan_Harga', x => x.stress], ['IKD_SP_Intervensi_Cakupan', x => x.intervention], ['Kenaikan_Harga_Persen', x => x.shock], ['Tambahan_Cakupan_pp', x => x.coverageUplift], ['Kategori_Dasar', x => x.baselineCategory], ['Kategori_Tekanan', x => x.stressCategory], ['Kategori_Intervensi', x => x.interventionCategory]
  ]));
  $('exportPriority').addEventListener('click', () => downloadCSV('sitangguh_prioritas_tindak_lanjut.csv', priorityRowsCache, [
    ['Peringkat', x => x.rank], ['Prioritas', x => x.priority], ['Kecamatan', x => x.row.kecamatan], ['Desa', x => x.row.desa], ['IKD_SP_Dasar', x => x.base], ['IKD_SP_Skenario', x => x.scenario], ['FST_Persen', x => x.fst], ['Faktor_Dominan', x => x.driver?.label || ''], ['Tindak_Lanjut_Awal', x => x.driver?.recommendation || '']
  ]));
  $('exportSensitivity').addEventListener('click', () => downloadCSV('sitangguh_analisis_sensitivitas_bobot.csv', sensitivityRowsCache, [
    ['Kecamatan', x => x.kecamatan], ['Desa', x => x.desa], ['IKD_SP_Bobot_Aktif', x => x.active], ['IKD_SP_Bobot_Uji', x => x.test], ['Perubahan_Indeks', x => x.delta], ['Peringkat_Aktif', x => x.rankActive], ['Peringkat_Uji', x => x.rankTest], ['Perubahan_Peringkat', x => x.rankShift]
  ]));

  $('saveScenarioBtn').addEventListener('click', saveCurrentScenario);
  $('scenarioNameInput').addEventListener('keydown', event => { if (event.key === 'Enter') saveCurrentScenario(); });
  $('exportScenariosBtn').addEventListener('click', () => downloadJSON('sitangguh_skenario_tersimpan.json', { format: 'SI-TANGGUH-SCENARIOS', version: 1, exportedAt: new Date().toISOString(), scenarios: savedScenarios }));
  $('importScenariosBtn').addEventListener('click', () => $('scenarioImportFile').click());
  $('scenarioImportFile').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const input = JSON.parse(await file.text());
      const imported = Array.isArray(input) ? input : input.scenarios;
      if (!Array.isArray(imported) || imported.some(item => !item || typeof item.name !== 'string' || !item.config)) throw new Error('Struktur daftar skenario tidak dikenali.');
      const ids = new Set(savedScenarios.map(item => item.id));
      const normalized = imported.map(item => { let id = item.id; if (!id || ids.has(id)) id = `sc-${Date.now()}-${Math.floor(Math.random()*100000)}`; ids.add(id); return { ...item, id }; });
      savedScenarios = [...normalized, ...savedScenarios].slice(0, 40);
      if (!writeLocalJSON(STORAGE_KEYS.scenarios, savedScenarios)) throw new Error(storageErrorMessage());
      renderSavedScenarios(); setText('scenarioSaveStatus', `${fmtInt(normalized.length)} skenario diimpor.`);
    } catch (error) { setText('scenarioSaveStatus', `Impor gagal: ${error.message}`); }
    event.target.value = '';
  });
  $('downloadDataTemplateBtn').addEventListener('click', downloadDataTemplate);
  $('dataUpdateFile').addEventListener('change', event => { const file = event.target.files?.[0]; if (file) handleDataImport(file); event.target.value = ''; });
  $('resetDataBtn').addEventListener('click', resetBundledData);
  $('downloadFullBackupBtn').addEventListener('click', () => downloadJSON(`sitangguh_backup_${new Date().toISOString().slice(0,10)}.json`, fullBackupObject()));
  $('fullBackupFile').addEventListener('change', event => { const file = event.target.files?.[0]; if (file) handleFullBackupImport(file); event.target.value = ''; });
  $('printReportBtn').addEventListener('click', printAnalyticalReport);
  $('exportOpsActions').addEventListener('click', () => downloadCSV('sitangguh_agenda_verifikasi.csv', operationsRowsCache, [
    ['Peringkat', x => x.rank], ['Prioritas', x => x.priority], ['Kecamatan', x => x.row.kecamatan], ['Desa', x => x.row.desa], ['IKD_SP_Dasar', x => x.base], ['IKD_SP_Skenario', x => x.scenario], ['FST', x => x.action.fstLabel], ['Indikator_Dominan', x => x.action.driver.label], ['Fokus_Verifikasi', x => x.action.title], ['Langkah_Pemeriksaan', x => x.action.check], ['Penelaah_Awal', x => x.action.reviewer], ['Pemicu_Screening', x => x.action.trigger]
  ]));

  // Single-page accordions: render dynamic modules only when they are opened.
  document.querySelectorAll('.map-module-accordion').forEach(details => {
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      if (details.id === 'analysisAccordion') renderAnalytics();
      if (details.id === 'operationsAccordion') renderOperational();
      if (details.id === 'resilienceAccordion') renderResilience();
      window.requestAnimationFrame(() => {
        Object.values(charts).forEach(chart => { try { chart?.resize(); } catch (_) {} });
      });
    });
  });

  // SI-TANGGUH now opens directly on the spatial workspace.
  state.page = 'map';
  syncModelControls();
  renderAll();
  renderOperational();
  initMap();
  renderMap();
  window.addEventListener('resize', () => { if (map) map.invalidateSize({ pan: false }); });
})();
