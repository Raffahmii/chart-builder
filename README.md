# Chart Builder

Alat chart minimalis yang jalan 100% di browser. Upload CSV, pilih kolom, dapat rekomendasi chart, atur tampilan, dan buat kartu KPI. Data tidak dikirim ke server mana pun.

## Fitur
- Upload CSV (drag & drop di mana saja), deteksi tipe kolom otomatis (angka, tanggal, kategori)
- Pilih sumbu X dan kolom nilai Y, tukar baris ↔ kolom
- 16 jenis chart: bar, stacked bar, bar horizontal, line, step, area, stacked area, scatter, bubble, pie, doughnut, rose, radar, funnel, treemap, boxplot, dengan rekomendasi otomatis
- Agregasi: sum, average, count, min, max, median
- Format angka: ribuan, Rupiah, singkat (rb, jt, M, T / K, M, B), persen
- Pengelompokan tanggal: per tanggal, bulan, tahun, dan kombinasinya
- Editor interaktif: judul/subjudul (bold, italic, underline pada teks yang diblok), legend, sumbu (wrap teks), warna, margin, label bebas yang bisa digeser
- Mode KPI: banyak kartu, perbandingan periode, sparkline, target
- Tabel data dengan paginasi, sidebar yang bisa digeser
- Filter data (kategori multi-pilih, rentang angka dan tanggal), pecah per kolom (color by), sort dan Top N + "Lainnya"
- Ubah tipe kolom manual dan kolom hitung (rumus seperti `[Harga] * [Jumlah]`)
- Label data, garis referensi (rata-rata, maks, min, target), preset tema
- Tempel data dari Excel/Sheets (Ctrl+V), muat dari link Google Sheets
- Undo/redo (Ctrl+Z / Ctrl+Y), insight otomatis, banyak pop-up editor sekaligus
- Simpan dan buka pengaturan (JSON)
- Export: PNG, JPG, SVG dengan ukuran custom (Instagram, 16:9, dll), CSV; KPI ke PNG

## Menjalankan
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # hasil di folder dist/
```

Data contoh ada di `sample-data/data-penjualan.csv`.

## Teknologi
React, Vite, Apache ECharts, PapaParse.

## Rencana
Upload Excel (.xlsx), warna per batang, dashboard multi-chart, pivot table.
