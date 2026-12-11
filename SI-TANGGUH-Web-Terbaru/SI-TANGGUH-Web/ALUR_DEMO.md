# Alur Demo SI-TANGGUH · Single-page Map-first Workspace (± 7 menit)

## 1. Mulai dari peta
Saat website dibuka, pengguna langsung melihat peta ketangguhan desa. Jelaskan bahwa peta adalah pusat eksplorasi, bukan halaman tambahan. Pilih satu poligon untuk memperbarui profil desa di panel kanan.

## 2. Jelajahi layer dan unit
Di bawah peta, ganti layer IKD-SP, IKP FSVA, kesenjangan cakupan subsidi, dan FST. Tunjukkan perbedaan arah interpretasi warna untuk IKD-SP dibanding IKP/FST. Ganti unit pemetaan menjadi kecamatan, lalu kembali ke desa. Layer kesenjangan subsidi hanya memiliki data pada 142 desa; abu-abu berarti data tidak tersedia.

## 3. Uji guncangan harga dan perluasan subsidi
Geser skenario kenaikan harga ke +30%, lalu +50%. Tunjukkan bahwa KPI, warna peta, grafik dampak, dan tabel per desa di sisi kanan mengikuti perubahan. Geser perluasan cakupan subsidi +10 atau +20 poin persentase, dan jelaskan bahwa intervensi cakupan hanya dihitung pada model 5 indikator.

## 4. Jelajahi profil desa dan dampak
Pilih desa lain pada peta atau melalui pemilih wilayah di panel kanan. Perhatikan perubahan skor IKD-SP, kategori, FST, cakupan subsidi, indikator dominan, dan kontribusi relatif indikator. Tunjukkan tabel hasil untuk membandingkan indeks dasar dengan indeks skenario.

## 5. Uji parameter ekonomi dan bobot AHP
Buka panel **Parameter ekonomi, pembobotan AHP, dan pengaturan lanjutan** di bawah peta. Ubah harga pupuk campuran atau harga komoditas, lalu pulihkan parameter awal. Tunjukkan template AHP dan pemeriksaan CR. Bobot sama rata tetap baseline sampai penilaian ahli tersedia.

## 6. Tunjukkan analisis lanjutan
Buka accordion **Analisis lanjutan**. Bandingkan kondisi dasar, guncangan harga, dan intervensi cakupan. Perlihatkan ranking prioritas P1/P2/P3, korelasi Spearman dengan IKP FSVA 2025, dan sensitivitas pembobotan. Tegaskan bahwa korelasi bukan bukti akurasi prediksi dan ranking merupakan screening awal.

## 7. Tunjukkan Ketahanan & Metodologi
Buka accordion **Ketahanan & metodologi**. Jelaskan FST sebagai ambang sensitivitas model, bukan jaminan keamanan wilayah. Tunjukkan sumber, cakupan, dan keterbatasan: model 4 indikator 208 desa, model 5 indikator 142 desa, AR/FB memakai estimasi tingkat kecamatan, dan bobot AHP ahli belum dikumpulkan.

## 8. Tunjukkan Pusat Operasional
Buka accordion **Pusat operasional**. Perlihatkan agenda verifikasi, simpan skenario, buat laporan cetak/PDF, unggah pembaruan CSV, dan unduh backup JSON. Penyimpanan skenario dan data masih lokal pada browser/perangkat ini.

## 9. Jelaskan akses kios pupuk
Pada bagian **Data lokasi kios dan pengaturan aksesibilitas** di bawah peta, unggah CSV koordinat kios resmi/terverifikasi. Jika koordinat belum tersedia, gunakan template kosong dan jelaskan bahwa analisis jarak menunggu data lokasi nyata. Jarak memakai Haversine dari pusat pendekatan wilayah, bukan jarak jalan atau waktu tempuh.

## Kalimat penutup
“SI-TANGGUH menyatukan peta kerentanan, pengujian skenario, dan agenda pemeriksaan dalam satu ruang kerja. Pengguna dapat melihat di mana tekanan paling besar, memahami faktor yang membentuknya, menguji perubahan asumsi, dan menyusun tindak lanjut yang tetap perlu diverifikasi di lapangan.”
