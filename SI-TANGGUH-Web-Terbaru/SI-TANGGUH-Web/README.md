# SI-TANGGUH Web Prototype · Tahap 4

Versi web statis SI-TANGGUH Sragen untuk menggantikan antarmuka Streamlit. Tahap 1 mempertahankan mesin hitung IKD-SP, parameter ekonomi, AHP, FST, serta transparansi data. Tahap 2 menambahkan perbandingan skenario, penyaringan prioritas tindak lanjut, uji hubungan dengan IKP FSVA 2025, dan analisis sensitivitas bobot. Tahap 3 menambahkan choropleth desa/kelurahan, layer indikator spasial, impor koordinat kios pupuk, dan screening jarak ke titik pasokan terdekat. Tahap 4 melengkapi alur operasional lokal: agenda verifikasi berbasis aturan, penyimpanan/pemulihan skenario, laporan cetak/PDF, pembaruan dataset terkontrol, serta backup penuh JSON.

## UI/UX Refresh · Single-page Map-first Workspace

Versi ini dibuka langsung pada **peta interaktif**. Peta menjadi pusat eksplorasi di sisi kiri; tabel hasil, profil wilayah, KPI, dan grafik dampak berada di sisi kanan. Alat pengaturan layer serta simulasi ditempatkan tepat di bawah peta. Pada layar kecil, seluruh zona ditumpuk dengan peta tetap muncul paling awal.

Analisis Lanjutan, Ketahanan & Metodologi, serta Pusat Operasional tersedia sebagai accordion pada halaman yang sama. Tidak ada sidebar atau perpindahan halaman dalam alur penggunaan utama. Parameter ekonomi, AHP, dan koordinat kios tetap tersedia dalam panel lanjutan.

Perubahan layout berada di `map-first.css`; tema warna/komponen dasar berada di `redesign.css`. Mesin analisis pada `app.js`, `model.js`, dan `data.js` dipertahankan. Baca `PANDUAN_UI_UX.md` untuk susunan dan interaksi terbaru.

## Menjalankan di Windows

1. Ekstrak folder `SI-TANGGUH-Web`.
2. Klik dua kali `Jalankan-SI-TANGGUH.bat`.
3. Browser akan membuka `http://localhost:8000`.
4. Biarkan jendela terminal tetap terbuka selama demo.
5. Pastikan internet aktif agar pustaka grafik, peta BIG, dan basemap OpenStreetMap dapat dimuat.

Alternatif manual: buka folder di VS Code, pilih **Terminal → New Terminal**, jalankan `py -m http.server 8000`, lalu buka `http://localhost:8000`.

Tidak memerlukan Streamlit, Node.js, atau database. Python hanya digunakan untuk server lokal sederhana.

## Fitur Tahap 1

### 1. Parameter ekonomi yang dapat diubah

Di bawah peta → **Parameter ekonomi** (buka panel lanjutan):

- Harga pupuk campuran (HP), default Rp4.850/kg.
- Harga gabah padi (HK), default Rp8.000/kg.
- Harga jagung (HK), default Rp5.500/kg.
- Porsi biaya pupuk padi irigasi, default 10,59%.
- Porsi biaya pupuk padi tadah hujan, default 11,68%.
- Porsi biaya pupuk jagung, default 10,97%.

Setiap perubahan input menghitung ulang IKD-SP, skenario +10%, +20%, +30%, +50%, +100%, hasil simulasi cakupan, profil desa, peta, dan FST. Produktivitas acuan tetap mengikuti pilot: padi 6,56 ton/ha dan jagung 5,93 ton/ha.

**Catatan normalisasi:** rentang min–max AR dan FB ditambatkan pada parameter acuan awal. Dengan begitu, perubahan input harga/biaya dapat terlihat pada skor, alih-alih hilang akibat rentang normalisasi ikut bergeser. Pada nilai parameter default, output model tetap sama dengan hasil pilot Python yang disertakan.

### 2. Pembobotan AHP

Di bawah peta → **Pembobotan indikator** (buka panel lanjutan):

- Unduh template matriks 5 × 5.
- Isi matriks perbandingan berpasangan dengan urutan AR, FB, Dependensi, Gap Subsidi, dan Kemiskinan.
- Unggah satu atau beberapa berkas CSV tanpa header.
- Jika lebih dari satu matriks diunggah, elemen matriks digabung menggunakan geometric mean.
- Bobot dihitung dengan principal eigenvector. CI dan CR dihitung dengan RI = 1,12.
- AHP diterapkan hanya jika setiap matriks dan matriks agregat memiliki CR < 0,10. Jika tidak, sistem kembali ke bobot sama rata.
- Model 4 indikator menormalisasi ulang bobot AR, FB, Dependensi, dan Kemiskinan; bobot Gap Subsidi tidak digunakan.

Template awal berisi angka 1 pada seluruh sel. Itu hanya titik mulai, bukan jawaban penilaian ahli. Bobot sama rata 20% tetap menjadi baseline sampai matriks penilaian ahli tersedia dan lolos uji konsistensi.

### 3. Perbaikan FST

FST dihitung ulang pada setiap perubahan parameter ekonomi, bobot, dan ambang kategori. Pencarian dilakukan dari +0% sampai +100% dengan interval 1%, mengikuti definisi pada model Python pilot:

- FST = 0% jika indeks sudah melewati ambang pada kondisi dasar.
- FST = kenaikan pertama saat skor IKD-SP > ambang.
- `>+100%` / belum melewati jika ambang belum terlampaui pada rentang pengujian.
- Kosong jika indikator model tidak lengkap.

### 4. Transparansi data dan sumber

Accordion **Ketahanan & metodologi** memuat status ketersediaan data, parameter aktif, metode bobot, ringkasan tracker penelitian (diperbarui 25 November 2026), serta referensi utama dan batas penggunaannya.

Cakupan yang digunakan:

- IKD-SP 4 indikator: 208 desa/kelurahan.
- IKD-SP 4 indikator (dengan akses): 142 desa dengan catatan cakupan subsidi ST2023.
- AR dan FB masih menggunakan parameter tingkat kecamatan yang diwariskan ke desa.
- Bobot AHP dari ahli belum tersedia; bobot sama rata adalah baseline.


## Fitur Tahap 2 · Analisis Lanjutan

Buka accordion **Analisis lanjutan** di bawah workspace peta. Bagian ini memuat empat modul:

### 1. Perbandingan skenario

- Membandingkan kondisi dasar dengan guncangan harga pupuk +10%, +20%, +30%, +50%, atau +100%.
- Pada model 4 indikator (dengan akses), skenario ketiga menggabungkan guncangan harga terpilih dengan tambahan cakupan subsidi 0–30 poin persentase.
- Menampilkan rata-rata indeks dan jumlah desa pada kategori tinggi, sedang, dan rendah.
- Mengekspor rincian per desa ke CSV.
- Perluasan cakupan adalah simulasi konseptual: GAP_SUBSIDI_raw dikurangi sesuai tambahan cakupan, lalu dinormalisasi memakai rentang model 5 yang sama. Bukan estimasi biaya program atau dampak kausal.
- Pada model 4 indikator, skenario perluasan cakupan tidak dihitung karena indikator GAP tidak menjadi bagian model. Pilih model 5 untuk membandingkan intervensi cakupan pada 142 desa yang tercatat.

### 2. Prioritas tindak lanjut

Penyaringan memakai aturan eksplisit:

- **P1 · Segera ditinjau:** IKD-SP dasar > ambang atau FST ≤ 30%.
- **P2 · Perlu perhatian:** belum termasuk P1, tetapi IKD-SP skenario aktif > ambang atau FST ≤ 50%.
- **P3 · Pemantauan:** belum memenuhi kriteria P1/P2 pada parameter terpilih.

Daftar juga menampilkan indikator dominan dan tindak lanjut awal yang berkaitan dengan indikator tersebut. P1–P3 merupakan aturan screening analitis untuk membantu diskusi, bukan rekomendasi alokasi anggaran otomatis. Hasil harus diperiksa dengan kondisi lapangan dan pertimbangan instansi.

### 3. Uji hubungan dengan IKP FSVA 2025

- Menghitung korelasi peringkat Spearman antara IKD-SP dan IKP kontinu per desa.
- Menghitung model 4 indikator (208 desa) dan model 4 indikator (dengan akses) (142 desa) secara terpisah.
- Menampilkan scatter plot untuk model yang sedang dipilih.
- Pada data dan bobot awal, hasil hitung: rho = -0,460 (n=208) untuk model 4 dan rho = -0,506 (n=142) untuk model 5.
- IKP yang lebih tinggi berarti lebih tahan pangan, sedangkan IKD-SP lebih tinggi berarti lebih rentan terhadap guncangan harga pupuk. Karena itu, hubungan negatif memiliki arah yang sejalan dengan ekspektasi konstruk.
- Ini adalah uji hubungan/kesesuaian konstruk, bukan pengukuran akurasi prediksi. IKP FSVA bukan label kebenaran untuk kerentanan harga pupuk dan korelasi tidak membuktikan sebab-akibat.

### 4. Analisis sensitivitas bobot

- Ubah preferensi relatif lima indikator melalui slider 0–60.
- Bobot otomatis dinormalisasi menjadi 100%; model 4 mengeluarkan GAP_SUBSIDI lalu menormalisasi ulang bobot empat indikator yang dipakai.
- Bandingkan rata-rata indeks, jumlah desa kategori tinggi, korelasi peringkat, kesamaan daftar 20 desa teratas, perubahan skor, dan pergeseran peringkat.
- Uji bobot tidak mengubah bobot analisis aktif. Kembalikan ke angka sama rata melalui tombol reset.
- Ekspor hasil sensitivitas ke CSV.

## Fitur Tahap 3 · Spatial Intelligence

Halaman utama langsung menampilkan **Peta Ketangguhan Desa**. Pastikan internet aktif agar layanan batas administrasi BIG dan basemap OpenStreetMap dapat dimuat.

### 1. Choropleth sampai tingkat desa/kelurahan

- Unit pemetaan dapat diganti antara poligon desa/kelurahan dan agregasi kecamatan.
- Layer indikator dapat dipilih: IKD-SP pada skenario harga aktif, IKP FSVA, kesenjangan cakupan subsidi, atau FST.
- Warna hijau–merah menunjukkan kuantil kerentanan relatif pada unit yang memiliki data, bukan ambang resmi nasional.
- Untuk IKP dan FST, nilai lebih rendah berarti kerentanan relatif lebih tinggi sehingga arah pewarnaan dibalik. Pada layer FST, desa yang tidak melampaui ambang sampai guncangan +100% ditampilkan sebagai ≥100% (nilai batas bawah/tersensor kanan), bukan dianggap kosong.
- Klik poligon untuk menampilkan desa, kecamatan, nilai layer, dan ringkasan IKD-SP. Area abu-abu berarti nilai indikator tidak tersedia atau nama belum cocok.
- Join batas dan data dilakukan dengan gabungan nama kecamatan + desa. Workbook menandai adanya 12 nama desa kembar antarkecamatan; pencocokan nama tetap perlu dicek terhadap kode wilayah.

### 2. Layer cakupan subsidi

- Pilih **Kesenjangan cakupan subsidi** untuk melihat `1 - cakupan penerima` pada 142 desa yang memiliki catatan ST2023.
- Desa di luar cakupan data tampil abu-abu. Jangan menafsirkan area abu-abu sebagai cakupan subsidi nol.

### 3. Impor lokasi kios pupuk

- Klik **Unduh template** pada panel Lokasi kios pupuk.
- Isi CSV dengan kolom wajib `nama_kios`, `latitude`, `longitude`. Kolom `kecamatan`, `desa`, `sumber`, dan `tanggal_verifikasi` bersifat opsional namun dianjurkan.
- Unggah CSV untuk menampilkan titik kios pada peta dan menghitung jarak setiap poligon desa ke kios terdekat.
- Tabel aksesibilitas diurutkan dari jarak terjauh ke terdekat untuk membantu screening wilayah yang perlu diperiksa.
- Ekspor hasil melalui tombol **Ekspor aksesibilitas CSV**.

**Metode jarak dan batas penggunaan:** titik desa menggunakan pusat bounding-box poligon sebagai pendekatan; jarak dihitung dengan formula Haversine (garis lurus) terhadap koordinat kios. Ini bukan jarak jaringan jalan, waktu tempuh, maupun bukti bahwa kios melayani desa tersebut. Koordinat harus berasal dari sumber yang dapat diverifikasi; aplikasi tidak membuat lokasi kios otomatis.

### 4. Sumber geospasial

- Batas desa/kelurahan: layanan Feature Layer BIG `BATAS_DESAKEL_AR`.
- Batas kecamatan: layanan BIG `BATAS_KECAMATAN_AR` (edisi layanan Juni 2026).
- Basemap: OpenStreetMap.
- Detail endpoint dan metadata tercantum pada `SUMBER_SPASIAL.md`.

## Fitur dashboard lain

- Ringkasan KPI, distribusi kategori, tren skenario, daftar desa dengan indeks tertinggi, dan agregasi kecamatan.
- Profil desa dengan skor, kategori, FST, cakupan subsidi, kontribusi indikator, dan jarak lurus ke kios terdekat bila koordinat telah diimpor.
- Simulasi guncangan harga pupuk dan perluasan cakupan subsidi.
- Ekspor CSV untuk hasil simulasi harga, cakupan subsidi, FST, dan screening aksesibilitas.

## Fitur Tahap 4 · Operational Decision Support

Buka accordion **Pusat operasional** di bawah workspace utama. Tahap ini mengubah hasil analisis menjadi alur kerja yang dapat ditinjau dan disimpan.

### 1. Agenda verifikasi dan tindak lanjut

- Agenda dirangkum dari prioritas P1/P2/P3, nilai IKD-SP dasar/skenario, FST, serta indikator relatif tertinggi.
- Setiap unit menampilkan pemicu screening, fokus pemeriksaan, langkah verifikasi awal, dan pihak yang relevan untuk menelaah.
- Aturan prioritas mengikuti definisi pada Tahap 2. Saran bersifat rule-based dan bukan keputusan otomatis, penetapan penerima, atau alokasi anggaran.
- Ekspor agenda tersedia dalam CSV.
- AR dan FB masih berupa estimasi tingkat kecamatan yang diwariskan ke desa; semua agenda perlu diperiksa dengan data lokal dan kondisi lapangan.

### 2. Penyimpanan skenario kerja

- Simpan konfigurasi model, ambang, guncangan harga, parameter ekonomi, bobot, dan parameter perbandingan dengan nama skenario.
- Skenario dapat dimuat kembali atau dihapus.
- Daftar skenario dapat diekspor dan diimpor sebagai JSON.
- Maksimal 40 skenario disimpan pada browser.

### 3. Laporan analisis

- Tombol **Cetak / simpan sebagai PDF** menyusun ringkasan eksekutif, parameter aktif, jumlah unit, distribusi prioritas, agenda verifikasi, hasil uji hubungan IKD-SP–IKP, sumber/cakupan, serta batas interpretasi.
- Pada dialog cetak browser, pilih **Save as PDF**.
- Isi laporan mengikuti parameter dan dataset yang sedang aktif ketika tombol ditekan.

### 4. Pembaruan data terkontrol

- Unduh `template_pembaruan_data_desa.csv` atau gunakan tombol unduh template pada Pusat Operasional. Template berisi seluruh 208 pasangan kecamatan–desa yang menjadi baseline.
- Perbarui nilai dan metadata sumber; kolom minimal: `kecamatan`, `desa`, `dependensiRaw`, `kemiskinanRaw`, `shareJagung`, `shareTadah`, dan `ikp`. `gapRaw`/`coverage` dapat dikosongkan jika memang tidak tersedia.
- Rasio mentah harus berada pada rentang 0–1; IKP pada 0–100. Dataset impor harus memuat semua 208 pasangan kecamatan–desa tepat satu kali.
- Sistem menolak duplikasi, baris hilang, wilayah asing, atau nilai di luar rentang. Impor yang valid mengganti baseline aktif dan menghitung ulang model.
- Dataset lokal dapat dipulihkan ke baseline paket melalui tombol **Pulihkan dataset bawaan**.

### 5. Backup dan pemulihan

- Backup JSON mencakup dataset aktif, metadata pembaruan, skenario tersimpan, kios yang pernah diimpor, serta konfigurasi analisis yang sedang aktif.
- Backup dapat dipulihkan pada perangkat/browser lain melalui panel Backup dan pemulihan di accordion Pusat operasional.
- Koordinat kios yang diimpor kini juga disimpan di browser agar tetap tersedia setelah halaman dimuat ulang.

### Batas operasional

- Penyimpanan menggunakan `localStorage` browser. Data tidak tersinkron antarperangkat/pengguna dan dapat hilang jika data situs/browser dibersihkan. Ekspor backup secara berkala.
- Belum ada autentikasi, database server, kontrol akses, jejak audit multi-pengguna, persetujuan pejabat, atau integrasi langsung dengan DKP3/BPS/Pupuk Indonesia.
- Pembaruan dataset dilakukan secara manual melalui CSV. Tidak ada pengambilan data otomatis dari sumber eksternal.
- Rekomendasi adalah daftar agenda verifikasi analitis. Keputusan program harus mengikuti kewenangan, verifikasi lapangan, ketersediaan anggaran, dan aturan yang berlaku.

## Batas interpretasi yang harus dipertahankan

- Batas poligon desa dipakai untuk visualisasi dan perlu diverifikasi terhadap referensi batas resmi pemerintah daerah sebelum dipakai untuk keputusan administratif.
- Warna pada peta merupakan kuantil relatif sampel/unit yang memiliki data, bukan klasifikasi resmi yang ditetapkan pemerintah.
- Cakupan subsidi hanya tersedia untuk 142 desa; area tanpa data tidak boleh dianggap sebagai cakupan nol.
- Jarak kios merupakan jarak garis lurus dari pusat bounding-box, bukan jarak jalan atau waktu tempuh.
- Koordinat kios tidak disertakan dalam paket karena tracker belum memiliki data lokasi kios yang terverifikasi.
- AR dan FB adalah estimasi tingkat kecamatan yang diwariskan ke desa pada kecamatan yang sama.
- Gap Subsidi adalah proksi kesenjangan cakupan penerima, bukan jarak atau waktu tempuh ke kios.
- Harga pupuk campuran Rp4.850/kg berasal dari asumsi campuran harga pada kalkulator pilot, bukan harga transaksi final yang sudah disurvei.
- Harga gabah Rp8.000/kg merupakan asumsi awal pilot; harga pasar lokal perlu diperbarui melalui survei.
- FB jagung 10,97% bersumber dari studi di luar Sragen sehingga kualitas bukti lebih lemah.
- Simulasi perluasan cakupan subsidi adalah skenario konseptual, bukan estimasi dampak kausal atau alokasi anggaran aktual.
- FST merupakan ambang sensitivitas model, bukan jaminan bahwa desa aman dari dampak kenaikan harga.

## Struktur folder

- `index.html`: satu halaman utama map-first dan accordion seluruh modul analisis/operasional.
- `styles.css`: gaya dasar dan tampilan responsif.
- `redesign.css`: lapisan visual UI/UX dasar.
- `map-first.css`: tata letak peta, panel hasil, kontrol di bawah peta, dan accordion modul lanjutan.
- `PANDUAN_UI_UX.md`: panduan desain dan token visual.
- `app.js`: navigasi, grafik, peta, input, AHP, simulasi, prioritas, validasi, sensitivitas, dan ekspor.
- `model.js`: mesin hitung IKD-SP, normalisasi, AHP, dan FST.
- `data.js`: data terstruktur desa dan atribut mentah yang dipakai mesin hitung.
- `data/`: berkas CSV sumber/keluaran yang menyertai prototipe.
- `Jalankan-SI-TANGGUH.bat`: server lokal Windows.
- `template_ahp_5x5.csv`: template matriks perbandingan berpasangan.
- `template_kios_pupuk.csv`: template koordinat kios pupuk.
- `SUMBER_SPASIAL.md`: referensi dan batas interpretasi data spasial.
- `PANDUAN_OPERASIONAL.md`: panduan penyimpanan skenario, laporan, pembaruan data, dan backup.
- `template_pembaruan_data_desa.csv`: template pembaruan untuk 208 pasangan kecamatan–desa.
- `ALUR_DEMO.md`: alur demonstrasi presentasi.

## Deploy

Folder dapat diunggah ke layanan hosting statis seperti Netlify, Cloudflare Pages, atau GitHub Pages. Tidak ada backend wajib untuk demonstrasi ini.
