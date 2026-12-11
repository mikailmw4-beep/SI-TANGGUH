# SI-TANGGUH · Map-first Single-page UI/UX

## Prinsip tata letak

SI-TANGGUH menggunakan satu workspace tanpa sidebar dan tanpa perpindahan halaman. Saat dibuka, pengguna langsung masuk ke peta interaktif. Alur layar mengikuti tiga zona:

1. **Peta sebagai fokus utama** di sisi kiri/atas, dengan batas administrasi desa dan layer indikator yang dapat diganti.
2. **Hasil dan dampak** di sisi kanan desktop: KPI ringkas, profil desa terpilih, perubahan indeks akibat skenario, serta tabel hasil per desa.
3. **Alat eksplorasi di bawah peta**: unit pemetaan, layer indikator, model indeks, ambang, guncangan harga, dan perluasan cakupan subsidi. Parameter ekonomi, AHP, serta impor koordinat kios berada dalam panel lanjutan agar area awal tetap lapang.

Modul Analisis Lanjutan, Ketahanan & Metodologi, dan Pusat Operasional tetap berada pada halaman yang sama sebagai accordion di bawah workspace utama. Tidak ada sidebar atau menu yang membawa pengguna ke halaman terpisah.

## Hirarki desktop dan mobile

- Desktop: peta dan alatnya mengisi kolom kiri; hasil/tabel/dampak berada di kolom kanan.
- Tablet: kolom menyempit secara bertahap; kontrol skenario disusun ulang.
- Mobile: peta muncul lebih dahulu, lalu alat eksplorasi, kemudian hasil/tabel di bawahnya.

## Design tokens

| Token | Nilai | Penggunaan |
|---|---|---|
| Canvas | `#F3F7F5` | Latar aplikasi |
| Surface | `#FFFFFF` | Panel dan kartu |
| Sidebar legacy | `#102D38` | Dipakai hanya untuk gaya komponen warisan yang masih tersembunyi |
| Primary | `#176B5B` | Aksi dan sorotan |
| Mint soft | `#E8F4EE` | Status dan latar lembut |
| Ink | `#18333C` | Judul dan teks utama |
| Muted | `#748780` | Keterangan |
| Border | `#E3ECE7` | Garis pembatas |
| High | `#C45C5C` | Peringatan kerentanan tinggi |
| Medium | `#C28A3D` | Kerentanan menengah |
| Low | `#3C9279` | Kerentanan rendah |

Font utama: **Manrope**. Font angka/metadata: **DM Mono**.

## Interaksi utama

- Klik poligon desa untuk memperbarui profil wilayah di panel kanan.
- Ubah layer IKD-SP, IKP FSVA, kesenjangan cakupan subsidi, atau FST.
- Ubah model 4/5 indikator dan ambang kategori tinggi.
- Geser guncangan harga atau cakupan subsidi; KPI, peta, grafik dampak, serta tabel hasil mengikuti skenario aktif.
- Buka accordion untuk analisis skenario lanjutan, prioritas, validasi, sensitivitas, FST, metodologi, dan alat operasional.

## Catatan aksesibilitas

Accordion memakai elemen `details/summary` native, kontrol tetap memiliki label, dan fokus keyboard diperjelas. Pada layar sempit, panel hasil tidak dipaksa berada di samping peta.
