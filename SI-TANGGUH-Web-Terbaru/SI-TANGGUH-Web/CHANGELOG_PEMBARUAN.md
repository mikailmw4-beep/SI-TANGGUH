# Pembaruan SI-TANGGUH Web (Desember 2026)

Dashboard ini sepenuhnya HTML, CSS, dan JavaScript (tanpa Streamlit). Buka `index.html` lewat server statis (mis. `python -m http.server`); peta memerlukan internet untuk layanan batas desa BIG dan basemap.

## Model (model.js)
- Empat indikator: tekanan biaya pupuk (AR dan FB digabung), ketergantungan pertanian, akses pasokan, kapasitas ekonomi. Bobot tekanan dibagi rata ke AR dan FB di antarmuka.
- Bobot default dari AHP 4 x 4 berbasis literatur (tanpa kuesioner): 45,5% / 14,1% / 14,1% / 26,3%, CR 0,004. Unggah matriks AHP kini 4 x 4 (`template_ahp_4x4.csv`).
- Model utama "4 indikator (dengan akses)" tersedia untuk 208 desa; pada 66 desa tanpa data akses bobot dinormalkan ulang. Model "3 indikator (tanpa akses)" menghilangkan akses.
- HP campuran subsidi dan nonsubsidi (Rp4.139/kg: porsi subsidi 66,5%, Rp2.700 dan Rp7.000/kg; perlu survei).
- FST dicari sampai +200% (sebelumnya +100%), ambang bawaan 0,66.
- Hasil dicek terhadap pilot Python: selisih IKD-SP maksimum 0,0005, FST identik pada 86 desa.

## Data
- `data.js` dihitung ulang; `data/hasil_pilot_v2.csv`, `skema_bobot.csv`, `sensitivitas_bobot.csv`, `perturbasi_matriks.csv` menggantikan hasil lama.

## Tampilan (figma-theme.css)
- Palet dari poster dan desain Figma: zaitun, biru langit, krem, sage; font Poppins; hero judul, kartu kaca, KPI pertama zaitun, kategori hijau/kuning/terakota.
- Kartu "Status data pilot" menandai mana yang nyata, proksi, dan ditinjau.

## Keterbatasan
- Ketergantungan dan kapasitas masih proksi FSVA; akses dari cakupan pupuk subsidi (142 desa). PODES 2025, daftar kios, dan Surat Keterangan Penelitian belum ada.
- Tampilan sudah diuji di Chromium (desktop dan mobile) dengan pustaka peta dimatikan; peta BIG dan grafik perlu dicek dengan internet.
