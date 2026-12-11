# Panduan Pusat Operasional SI-TANGGUH · Tahap 4

## Simpan skenario
1. Atur model, ambang, harga, bobot, dan guncangan melalui kontrol yang tersedia.
2. Buka **Pusat Operasional**.
3. Beri nama skenario lalu klik **Simpan skenario aktif**.
4. Gunakan **Muat** untuk menerapkan konfigurasi yang tersimpan atau **Hapus** untuk menghilangkannya.
5. Ekspor daftar skenario JSON untuk dipindahkan atau diarsipkan.

Skenario disimpan pada `localStorage` browser yang sedang digunakan. Skenario tidak otomatis berpindah ke browser/perangkat lain.

## Membuat laporan PDF
1. Buka **Pusat Operasional**.
2. Klik **Cetak / simpan sebagai PDF**.
3. Pada dialog cetak browser, pilih **Save as PDF**.
4. Periksa tanggal, model, skenario, dan parameter sebelum membagikan laporan.

## Memperbarui data desa
1. Klik **Unduh template berisi data saat ini**.
2. Pertahankan seluruh 208 pasangan kecamatan–desa dan jangan mengubah ejaan kunci wilayah tanpa pemetaan kode yang benar.
3. Perbarui nilai rasio serta metadata sumber. Gunakan `status_verifikasi` secara eksplisit, misalnya `Terverifikasi`, `Sumber sekunder`, atau `Perlu verifikasi`.
4. Pastikan rasio berada pada 0–1 dan IKP pada 0–100. Sel kosong pada `gapRaw`/`coverage` berarti data tidak tersedia, bukan angka nol.
5. Unggah CSV. Data hanya diterapkan bila cakupan, kunci unik, dan rentang nilainya lolos pemeriksaan.
6. Unduh backup JSON setelah pembaruan berhasil.

Impor ini mengganti dataset aktif lokal. Gunakan baseline backup sebelum menguji data baru.

## Backup/pemulihan
- **Unduh backup lengkap JSON** menyimpan dataset aktif, metadata, daftar skenario, kios yang diimpor, serta konfigurasi aktif.
- **Pulihkan dari backup** mengganti data lokal browser ini dengan isi backup yang lolos validasi.
- Jangan mengedit berkas backup JSON secara manual kecuali memahami struktur dan skema versinya.

## Interpretasi agenda tindakan
- P1/P2/P3 tetap merupakan kategori screening dengan aturan pada modul Analisis Lanjutan.
- Fokus pemeriksaan mengikuti indikator relatif tertinggi pada desa.
- Rekomendasi tidak otomatis memilih penerima subsidi, menentukan nominal bantuan, atau menggantikan keputusan instansi.
- AR/FB masih memakai pendekatan kecamatan yang diwariskan ke desa. Pastikan data lokal tersedia sebelum mengubah agenda menjadi tindakan.
- Jarak kios yang tersedia pada modul spasial merupakan jarak garis lurus berbasis titik pusat pendekatan desa, bukan waktu tempuh jalan.

## Batas sistem
Tidak ada sinkronisasi cloud, login, akses multi-pengguna, integrasi API instansi, ataupun pembaruan otomatis. Penyimpanan lokal dapat hilang saat data situs/browser dihapus. Cadangkan pekerjaan sebagai JSON.
