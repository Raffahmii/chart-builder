# Chart Builder

**Tableau mini yang jalan 100% di browser.** Upload CSV, hubungkan beberapa tabel, buat *sheet* (chart dan KPI), lalu susun jadi dashboard. Tidak ada server dan tidak ada akun, jadi datamu tidak pernah keluar dari browser.

> Demo: `https://RaffaHmii.github.io/chart-builder/`  
> Contoh data: [`sample-data/data-penjualan.csv`](sample-data/data-penjualan.csv)

<!-- Tambahkan screenshot di folder docs/, lalu ganti baris di bawah -->
<!-- ![Dashboard](docs/dashboard.png) -->

## Fitur

**Data**
- Upload CSV / JSON (drag & drop di mana saja), tempel dari Excel / Google Sheets (Ctrl+V), atau muat dari link Google Sheets
- Deteksi tipe kolom otomatis (angka, tanggal, kategori) dan bisa diubah manual
- **Relasi antar tabel**: tambah beberapa tabel, hubungkan lewat kolom kunci (saran relasi otomatis + persentase kecocokan)
- Kolom hitung dengan rumus, misalnya `[Harga] * [Jumlah]`
- Filter (kategori multi-pilih, rentang angka dan tanggal), pengelompokan tanggal (harian, bulanan, tahunan)

**Chart (16 jenis)**
- Bar, stacked bar, bar horizontal, line, step, area, stacked area, scatter, bubble, pie, doughnut, rose, radar, funnel, treemap, boxplot
- Rekomendasi jenis chart otomatis berdasarkan tipe kolom
- Agregasi (sum, average, count, min, max, median), format angka (Rupiah, singkat rb/jt/M/T, persen), sort dan Top N, pecah per kolom
- Editor interaktif: judul dengan **bold/italic/underline** pada teks yang diblok, legend, sumbu (wrap teks), warna, margin, label teks yang bisa digeser
- Label data, garis referensi (rata-rata, maks, min, target), tema siap pakai, undo/redo

**Sheet ala Tableau**
- Banyak sheet chart dengan tab, ganti nama, duplikat
- Perubahan di sheet otomatis ikut ke dashboard (tidak perlu edit tile bolak-balik)

**KPI**
- Kartu KPI dengan nilai utama (total / periode terakhir / periode pilihan), pembanding (periode sebelumnya / tahun lalu), selisih atau persen, sparkline (garis / area / batang), dan target
- Setiap elemen (judul, angka, keterangan, perbandingan) bisa diatur font, ukuran, warna, tebal, miring, dan rata
- Kartu mengambang dengan ukuran sendiri, geser dan ubah ukuran dengan kursor
- Penjelasan otomatis cara nilai dihitung, supaya angkanya jelas

**Dashboard**
- Mode **tiled** (grid 12 kolom) dan **mengambang** (bebas posisi, ukuran px, urutan tumpukan)
- Gaya tile: warna, garis tepi, bayangan, sudut, jarak dalam, opasitas
- Ukuran kanvas bebas, judul dan subjudul berformat
- Export PNG, simpan dan buka proyek (JSON berisi data, sheet, dan dashboard)

## Alur singkat
1. Upload data (atau **Data contoh**).
2. Di mode **Chart**, buat sheet: pilih kolom X dan Y, jenis chart, dan tampilan.
3. Di mode **KPI**, buat kartu angka penting.
4. Di mode **Dashboard**, tambahkan sheet, atur tata letak dan gaya, lalu download PNG.

## Menjalankan
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # hasil di folder dist/
```

## Deploy (GitHub Pages)
Push ke `main`. Workflow di `.github/workflows/deploy.yml` otomatis build dan deploy.  
Pastikan **Settings → Pages → Source** diset ke **GitHub Actions**.

## Teknologi
React 18, Vite, Apache ECharts, PapaParse. Tanpa backend.

## Struktur
```
src/App.jsx      # seluruh aplikasi (data, chart, KPI, dashboard)
src/styles.css
sample-data/     # contoh CSV
```

## Catatan
- Tanggal dengan format `dd/mm/yyyy` dibaca sebagai `mm/dd/yyyy` oleh browser. Gunakan `yyyy-mm-dd` untuk hasil aman.
- Semua perhitungan dilakukan di browser, jadi data sangat besar (ratusan ribu baris) bisa terasa lambat.

## Rencana
Upload `.xlsx`, warna per batang, klik chart untuk memfilter tile lain, filter global dashboard, autosave.

## Lisensi
MIT
