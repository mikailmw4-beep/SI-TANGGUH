import { CsvValidationIssue, CsvValidationResult } from './types';

const REQUIRED_COLUMNS = [
  'village_id',
  'village_name',
  'kecamatan',
  'administrative_code',
  'data_year',
  'npk_price_idr_kg',
  'commodity_price_idr_kg',
  'fertilizer_cost_idr_ha',
  'total_farming_cost_idr_ha',
  'agricultural_dependency_pct',
  'supply_access_time_min',
  'economic_capacity_score',
];

const NUMERIC_FIELDS = [
  'npk_price_idr_kg',
  'commodity_price_idr_kg',
  'fertilizer_cost_idr_ha',
  'total_farming_cost_idr_ha',
  'agricultural_dependency_pct',
  'supply_access_time_min',
  'economic_capacity_score',
];

export const CSV_TEMPLATE_STRING = [
  REQUIRED_COLUMNS.join(','),
  'SRG-001,Masaran,Masaran,3314042001,2025,2250,6200,1950000,9800000,64.5,11.2,61.0',
  'SRG-002,Karanganyar,Plupuh,3314052002,2025,2450,6100,,10200000,72.0,18.4,54.2',
].join('\n');

function parseOptionalNumber(raw: string | undefined): { value: number | null; invalid: boolean } {
  if (raw === undefined) return { value: null, invalid: false };
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'na') {
    return { value: null, invalid: false };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { value: null, invalid: true };
  }
  return { value: num, invalid: false };
}

export function validateVillageCsv(csvText: string): CsvValidationResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const issues: CsvValidationIssue[] = [];
  const missingSummary: Record<string, number> = {};
  for (const f of NUMERIC_FIELDS) missingSummary[f] = 0;

  if (lines.length === 0) {
    return {
      valid: false,
      total_rows: 0,
      complete_rows: 0,
      incomplete_rows: 0,
      error_count: 1,
      warning_count: 0,
      issues: [
        {
          row: 0,
          village_id: '-',
          field: 'file',
          severity: 'ERROR',
          message: 'File CSV kosong.',
        },
      ],
      missing_value_summary: missingSummary,
    };
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  for (const req of REQUIRED_COLUMNS) {
    if (!headers.includes(req)) {
      issues.push({
        row: 1,
        village_id: '-',
        field: req,
        severity: 'ERROR',
        message: `Kolom wajib "${req}" tidak ditemukan pada header CSV.`,
      });
    }
  }

  if (issues.some((i) => i.severity === 'ERROR')) {
    return {
      valid: false,
      total_rows: Math.max(0, lines.length - 1),
      complete_rows: 0,
      incomplete_rows: 0,
      error_count: issues.length,
      warning_count: 0,
      issues,
      missing_value_summary: missingSummary,
    };
  }

  const seenIds = new Set<string>();
  let completeRows = 0;
  let incompleteRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = lines[i].split(',').map((c) => c.trim());
    const rowMap: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowMap[h] = cols[idx] ?? '';
    });

    const vid = rowMap.village_id || `ROW-${rowNum}`;

    if (!rowMap.village_id) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'village_id',
        severity: 'ERROR',
        message: 'village_id kosong.',
      });
    } else if (seenIds.has(rowMap.village_id)) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'village_id',
        severity: 'ERROR',
        message: `Duplikat village_id "${rowMap.village_id}".`,
      });
    } else {
      seenIds.add(rowMap.village_id);
    }

    if (!rowMap.village_name) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'village_name',
        severity: 'ERROR',
        message: 'Nama desa (village_name) tidak boleh kosong.',
      });
    }

    if (!/^3314\d{6}$/.test(rowMap.administrative_code)) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'administrative_code',
        severity: 'WARNING',
        message: `Kode wilayah "${rowMap.administrative_code || '-'}" tidak sesuai format Kemendagri Kab. Sragen (3314xxxxxx).`,
      });
    }

    const yearNum = Number(rowMap.data_year);
    if (!Number.isInteger(yearNum) || yearNum < 2018 || yearNum > 2030) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'data_year',
        severity: 'ERROR',
        message: `Tahun data "${rowMap.data_year}" tidak valid.`,
      });
    }

    let rowHasMissing = false;
    const parsedNums: Record<string, number | null> = {};

    for (const field of NUMERIC_FIELDS) {
      const { value, invalid } = parseOptionalNumber(rowMap[field]);
      if (invalid) {
        issues.push({
          row: rowNum,
          village_id: vid,
          field,
          severity: 'ERROR',
          message: `Nilai non-numerik "${rowMap[field]}" pada ${field}.`,
        });
      } else if (value === null) {
        rowHasMissing = true;
        missingSummary[field] += 1;
        issues.push({
          row: rowNum,
          village_id: vid,
          field,
          severity: 'WARNING',
          message: `Nilai ${field} kosong (null). Nilai null akan dipertahankan tanpa imputasi.`,
        });
      } else {
        if (value < 0) {
          issues.push({
            row: rowNum,
            village_id: vid,
            field,
            severity: 'ERROR',
            message: `Nilai negatif (${value}) tidak valid untuk ${field}.`,
          });
        }
        if (field === 'agricultural_dependency_pct' && value > 100) {
          issues.push({
            row: rowNum,
            village_id: vid,
            field,
            severity: 'ERROR',
            message: `Persentase ketergantungan pertanian (${value}%) tidak boleh > 100%.`,
          });
        }
      }
      parsedNums[field] = value;
    }

    if (
      parsedNums.fertilizer_cost_idr_ha !== null &&
      parsedNums.total_farming_cost_idr_ha !== null &&
      parsedNums.fertilizer_cost_idr_ha > parsedNums.total_farming_cost_idr_ha
    ) {
      issues.push({
        row: rowNum,
        village_id: vid,
        field: 'fertilizer_cost_idr_ha',
        severity: 'ERROR',
        message: 'Biaya pupuk (BP) melebihi total biaya usahatani (BT).',
      });
    }

    if (rowHasMissing) incompleteRows += 1;
    else completeRows += 1;
  }

  const errorCount = issues.filter((x) => x.severity === 'ERROR').length;
  const warningCount = issues.filter((x) => x.severity === 'WARNING').length;

  return {
    valid: errorCount === 0,
    total_rows: lines.length - 1,
    complete_rows: completeRows,
    incomplete_rows: incompleteRows,
    error_count: errorCount,
    warning_count: warningCount,
    issues,
    missing_value_summary: missingSummary,
  };
}
