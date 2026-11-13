# SI-TANGGUH Sragen

**Sistem Informasi Ketangguhan Desa-Desa di Sragen** — Agricultural Vulnerability Intelligence & Policy Simulation Platform.

> *"Understanding Vulnerability. Simulating Resilience."*

## Arsitektur & Fitur Utama

1. **Market Overview**: KPI agregat (dihitung dari dataset aktif), peta interaktif Kabupaten Sragen (Leaflet), tren historis, distribusi kategori kerentanan, perbandingan 5 indikator IKD-SP, konteks harga pupuk global, dan simulasi pasar cepat.
2. **Spatial Intelligence**: Eksplorasi 6 lapisan spasial (IKD-SP, AR, FB, AD, SA, EC), lapisan kepadatan *heatmap*, filter kecamatan/kategori, perbandingan Baseline vs Simulasi, serta pemberitahuan transparan keterbatasan GeoJSON.
3. **Scenario Simulation**: Mesin simulasi *what-if* harga pupuk NPK bersubsidi & harga gabah (preset `+10%`, `+20%`, `+30%`, input manual, grafik pratinjau instan, kalkulasi penuh backend tanpa mengubah baseline).
4. **Vulnerability Analysis**: Formula matematis 5 indikator IKD-SP, normalisasi min-max referensi tetap (positif & terbalik), sandbox sensitivitas AHP dengan uji *Consistency Ratio* ($CR < 0.10$), WLC, dan kebijakan *missing data* tanpa imputasi.
5. **Fertilizer Shock Tolerance**: Perhitungan batas kenaikan maksimum harga NPK sebelum IKD-SP melewati ambang Tinggi melalui metode pencarian biner (*bisection*).
6. **Budget Optimization**: Model **0-1 Knapsack** & *Binary Integer Programming* dengan batasan pemerataan kecamatan, pengecualian otomatis item tanpa RAB terverifikasi, dan catatan *Decision Support*.
7. **Village Intelligence**: Profil tunggal tiap desa (identitas, profil pertanian, kontribusi indikator AHP, historis observasi, toleransi guncangan).
8. **Data & Methodology**: Katalog sumber data (PODES 2025, Sensus Pertanian 2023, Lahan Baku Sawah, OSMnx/OSM, APBD/RKPD), audit data lengkap vs *incomplete*, statistik kunjungan agregat bebas pelacakan pribadi, dan validator CSV *read-only*.

## Menjalankan Secara Lokal

### 1. Lingkungan Full-Stack (Express + Vite pada Port 3000)
```bash
npm install
npm run dev
```
Aplikasi berjalan di `http://localhost:3000`.

### 2. Pengujian Unit Otomatis
```bash
# TypeScript analytical engine tests
npm test

# Python analytical engine tests
python3 -m unittest backend/tests/test_engine.py
```

### 3. Deployment (Vercel + Render + PostgreSQL/PostGIS)
- **Database**: Jalankan skrip `backend/database/schema_postgis.sql` pada PostgreSQL dengan ekstensi PostGIS aktif.
- **Backend (Render)**: Gunakan `render.yaml` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`). Atur `DATABASE_URL` dan `FRONTEND_ORIGIN`.
- **Frontend (Vercel)**: Gunakan `vercel.json` dan atur `VITE_API_BASE_URL` menuju URL backend Render.
