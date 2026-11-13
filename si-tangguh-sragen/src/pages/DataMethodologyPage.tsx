import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileCheck2, ShieldCheck, XCircle } from 'lucide-react';
import { apiClient, DataStatusResponse } from '../services/api';
import { CSV_TEMPLATE_STRING } from '../engine/dataValidation';
import { CsvValidationResult, DataStatusLabel } from '../engine/types';
import { DataStatusTag } from '../components/StatusLabel';

export const DataMethodologyPage: React.FC = () => {
  const [dataStatus, setDataStatus] = useState<DataStatusResponse | null>(null);
  const [traffic, setTraffic] = useState<{
    total_page_views: number;
    by_view: Record<string, number>;
    note: string;
  } | null>(null);
  const [csvText, setCsvText] = useState<string>(CSV_TEMPLATE_STRING);
  const [validationResult, setValidationResult] = useState<CsvValidationResult | null>(null);
  const [validating, setValidating] = useState<boolean>(false);

  useEffect(() => {
    apiClient.getDataStatus().then(setDataStatus).catch(() => {});
    apiClient.getTrafficSummary().then(setTraffic).catch(() => {});
  }, []);

  const handleValidateCsv = async () => {
    setValidating(true);
    try {
      const res = await apiClient.validateCsv(csvText);
      setValidationResult(res);
    } catch {
      // handled gracefully
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#263548] pb-4">
        <div className="text-xs font-mono text-[#37BFD4] mb-1">
          PROVENANCE, DATA QUALITY & PRIVACY-FIRST ANALYTICS
        </div>
        <h1 className="font-display text-2xl font-bold text-[#E8EEF5]">
          Data & Methodology
        </h1>
        <p className="text-sm text-[#91A1B3] mt-1 max-w-3xl">
          Transparansi sumber data penelitian, audit kelengkapan data (tanpa imputasi diam-diam),
          pemisahan alur publik vs pengelola data, serta validasi template CSV.
        </p>
      </div>

      {/* Data Quality Audit */}
      {dataStatus && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-[#162232] border border-[#263548] rounded p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
                Audit Kualitas Dataset Aktif
              </h2>
              <DataStatusTag status={dataStatus.metadata.data_status as DataStatusLabel} />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-[#111A27] border border-[#263548] rounded p-3">
                <div className="text-[11px] text-[#91A1B3]">Total Desa</div>
                <div className="font-mono text-xl font-bold text-[#E8EEF5]">
                  {dataStatus.quality.total_records}
                </div>
              </div>
              <div className="bg-[#111A27] border border-[#263548] rounded p-3">
                <div className="text-[11px] text-[#91A1B3]">Lengkap</div>
                <div className="font-mono text-xl font-bold text-[#36B37E]">
                  {dataStatus.quality.complete_records}
                </div>
              </div>
              <div className="bg-[#111A27] border border-[#263548] rounded p-3">
                <div className="text-[11px] text-[#91A1B3]">Incomplete</div>
                <div className="font-mono text-xl font-bold text-[#E45D5D]">
                  {dataStatus.quality.incomplete_records}
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[#E8EEF5]">Desa Berstatus INCOMPLETE</div>
              {dataStatus.quality.incomplete_villages.map((iv) => (
                <div
                  key={iv.village_id}
                  className="bg-[#111A27] border border-[#263548] rounded p-2.5 flex justify-between gap-2"
                >
                  <div>
                    <div className="text-[#E8EEF5] font-medium">{iv.village_name}</div>
                    <div className="text-[11px] text-[#91A1B3]">Kec. {iv.kecamatan}</div>
                  </div>
                  <span className="font-mono text-[#E45D5D]">
                    Kosong: {iv.missing_indicators.join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#162232] border border-[#263548] rounded p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
              Peringatan Validasi & Privasi Data Publik
            </h2>
            <ul className="space-y-2 text-xs text-[#91A1B3] list-disc pl-4">
              {dataStatus.quality.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>

            <div className="bg-[#111A27] border border-[#263548] rounded p-3.5 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#36B37E]">
                <ShieldCheck className="w-4 h-4" />
                <span>Arsitektur Pemisahan Data Publik & Pengelola (Read-Only Baseline)</span>
              </div>
              <p className="text-[#91A1B3] leading-relaxed">
                Pengguna publik mengakses keluaran IKD-SP terproses melalui endpoint REST versi
                publik tanpa akses ke berkas mentah penelitian. Simulasi What-If bersifat sementara
                dan tidak dapat menimpa data resmi. Pembaruan dataset resmi dilakukan melalui alur
                privat pengelola data (Data Maintainer).
              </p>
            </div>

            {traffic && (
              <div className="bg-[#111A27] border border-[#263548] rounded p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#E8EEF5]">
                    Statistik Kunjungan Agregat (Tanpa Pelacakan Pribadi)
                  </span>
                  <span className="font-mono text-[#37BFD4]">
                    Total Tayangan Sesi: {traffic.total_page_views}
                  </span>
                </div>
                <p className="text-[11px] text-[#91A1B3]">{traffic.note}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Data Provenance Table */}
      {dataStatus && (
        <section className="bg-[#162232] border border-[#263548] rounded overflow-hidden">
          <div className="px-4 py-3 border-b border-[#263548]">
            <h2 className="font-display text-sm font-semibold text-[#E8EEF5]">
              Katalog Sumber Data & Referensi Proposal SI-TANGGUH
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#111A27] text-[#91A1B3] border-b border-[#263548]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Kategori & Lembaga</th>
                  <th className="py-2.5 px-4 font-medium">Dataset & Tahun</th>
                  <th className="py-2.5 px-4 font-medium">Variabel & Metode Transformasi</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263548]">
                {dataStatus.provenance.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#E8EEF5]">{p.category}</div>
                      <div className="text-[11px] text-[#91A1B3]">{p.institution}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#E8EEF5]">{p.dataset_name}</div>
                      <div className="text-[11px] font-mono text-[#91A1B3]">
                        {p.observation_year} · {p.update_date}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#91A1B3]">
                      <div className="text-[#E8EEF5]">{p.variables_used}</div>
                      <div className="text-[11px] mt-0.5">{p.transformation_method}</div>
                    </td>
                    <td className="py-3 px-4">
                      <DataStatusTag status={p.validation_status as DataStatusLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Read-Only CSV Validation Sandbox */}
      <section className="bg-[#162232] border border-[#263548] rounded p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#E8EEF5]">
              Uji Validasi Format CSV (Sandbox Pengelola Data — Read-Only)
            </h2>
            <p className="text-xs text-[#91A1B3] mt-0.5">
              Menguji duplikat ID desa, kode Kemendagri Sragen (3314xxxxxx), nilai negatif, BP &gt;
              BT, dan pelaporan nilai kosong tanpa mengubah baseline publik.
            </p>
          </div>
          <a
            href="/api/v1/data/template.csv"
            download="si_tangguh_village_template.csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#111A27] border border-[#263548] text-[#37BFD4] hover:bg-[#1B2939]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Template CSV</span>
          </a>
        </div>

        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={5}
          aria-label="Konten CSV untuk diuji validasinya"
          className="w-full bg-[#111A27] border border-[#263548] rounded p-3 font-mono text-xs text-[#E8EEF5]"
        />

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={validating}
            onClick={handleValidateCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-[#37BFD4] text-[#0B111B] hover:bg-[#4cd0e4] disabled:opacity-50"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>{validating ? 'Memvalidasi...' : 'Validasi CSV'}</span>
          </button>
        </div>

        {validationResult && (
          <div className="bg-[#111A27] border border-[#263548] rounded p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5 font-semibold">
                {validationResult.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#36B37E]" />
                    <span className="text-[#36B37E]">Struktur Valid</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-[#E45D5D]" />
                    <span className="text-[#E45D5D]">Terdapat Kesalahan</span>
                  </>
                )}
              </div>
              <span className="font-mono text-[#91A1B3]">
                Baris: {validationResult.total_rows} · Lengkap: {validationResult.complete_rows} ·
                Incomplete: {validationResult.incomplete_rows}
              </span>
            </div>

            {validationResult.issues.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {validationResult.issues.map((iss, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded border ${
                      iss.severity === 'ERROR'
                        ? 'border-[#E45D5D]/40 text-[#E45D5D]'
                        : 'border-[#E4BD56]/35 text-[#E4BD56]'
                    }`}
                  >
                    <span className="font-mono mr-2">
                      [Baris {iss.row} · {iss.village_id} · {iss.field}]
                    </span>
                    <span>{iss.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
