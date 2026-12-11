# SUMBER SPASIAL SI-TANGGUH

Dokumen ini menjelaskan layanan geospasial yang digunakan pada prototipe Tahap 3.

## 1. Batas administrasi desa/kelurahan

Produsen: Badan Informasi Geospasial (BIG).

Nama layanan: `BATAS_DESAKEL_AR`, Feature Layer 0.

Endpoint: https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0

Field yang dipakai untuk pencocokan: `WADMKK`, `WADMPR`, `WADMKC`, dan `WADMKD`; beberapa atribut pendukung: `KDEBPS`, `KDEPUM`, `TIPADM`, dan `LUASWH`.

Dataset `ADMINISTRASI_AR_DESAKEL` yang dipublikasikan melalui data.go.id dijelaskan sebagai geodatabase batas desa/kelurahan edisi September 2023 yang diperbarui dari edisi Desember 2022. Sumber dan proses pembaruannya mencakup hasil verifikasi teknis BIG, asistensi peta dasar/RDTR/RTRW, sinkronisasi kode administrasi, serta sumber dari pemerintah daerah dan Peta RBI.

Metadata: https://data.go.id/dataset/dataset/administrasi_ar_desakel

## 2. Batas administrasi kecamatan

Produsen: BIG.

Endpoint: https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KECAMATAN_AR/MapServer/0

Deskripsi layanan menyebut basis data batas kecamatan/distrik edisi Juni 2026.

## 3. Basemap

OpenStreetMap: https://www.openstreetmap.org/copyright

## 4. Pencocokan data indeks

Data indeks diimpor dari `data.js` dan dicocokkan terhadap fitur batas berdasarkan pasangan nama kecamatan + nama desa/kelurahan setelah normalisasi huruf, spasi, tanda baca, dan diakritik.

Ini bukan join berdasarkan kode wilayah. Workbook penelitian mencatat 12 nama desa kembar antarkecamatan dan menyarankan penggunaan kunci gabungan kecamatan + desa. Karena itu, hasil join spasial masih perlu dicek terhadap kode BPS/Kemendagri dan daftar resmi desa.

## 5. Layer indikator

- IKD-SP: skor sesuai model 4 atau 5 indikator dan skenario harga yang sedang dipilih.
- IKP FSVA: nilai IKP kontinu; nilai lebih tinggi menunjukkan kondisi lebih tahan pangan.
- Kesenjangan cakupan subsidi: `(1 - cakupan penerima pupuk subsidi) × 100`, tersedia hanya pada desa yang memiliki data ST2023.
- FST: ambang kenaikan harga pupuk yang masih dapat ditoleransi model; nilai lebih kecil ditampilkan sebagai kerentanan relatif lebih tinggi. Jika model tidak melewati ambang sampai guncangan +100%, nilai ditampilkan sebagai ≥100% (batas bawah/tersensor kanan).

Warna peta menggunakan kuantil relatif pada unit yang mempunyai nilai. Warna tidak merepresentasikan batas kategori resmi nasional.

## 6. Aksesibilitas kios

Koordinat kios tidak dimuat otomatis. Pengguna mengimpor CSV berdasarkan template `template_kios_pupuk.csv`.

Kolom wajib: `nama_kios`, `latitude`, `longitude`.

Kolom tambahan yang dianjurkan: `kecamatan`, `desa`, `sumber`, `tanggal_verifikasi`.

Jarak terdekat dihitung dengan formula Haversine dari pusat bounding-box poligon desa ke setiap titik kios. Pusat bounding-box merupakan pendekatan geometri sederhana; jarak adalah garis lurus dan bukan jarak jaringan jalan, waktu tempuh, ketersediaan stok, atau cakupan layanan kios.

## 7. Keterbatasan

1. BIG menyediakan batas administrasi untuk pemetaan. Sebagian batas dapat berupa batas indikatif atau masih perlu penyelarasan; jangan gunakan hasil visual sebagai penetapan batas hukum.
2. Pencocokan nama dapat gagal ketika ejaan berbeda atau desa dimekarkan. Verifikasi dengan kode wilayah sebelum menyimpulkan semua poligon cocok.
3. IKD-SP model 5 dan indikator kesenjangan subsidi hanya tersedia untuk 142 desa pada dataset yang menyertai prototipe.
4. Koordinat kios harus berasal dari sumber yang benar dan terverifikasi. Tidak ada titik kios yang direka di dalam paket.
5. Jarak lurus bukan pengganti analisis jaringan jalan atau waktu tempuh. Untuk itu diperlukan jaringan jalan routable dan validasi lapangan.
