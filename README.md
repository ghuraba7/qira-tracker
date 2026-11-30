# QIRA Tracker V5 · Fasa 4

Asas data untuk seorang pemilik kelas mengaji. Mulakan dengan 0 pelajar, sasaran awal 10 pelajar dan 8 sesi sebulan bagi setiap pelajar.

## Jalankan di komputer

1. Pasang Node.js 22 atau lebih baharu.
2. Ekstrak ZIP dan buka terminal dalam folder projek.
3. Jalankan `npm test` untuk ujian Node.
4. Untuk ujian pelayar, jalankan `npm install --no-save playwright`, `npx playwright install chromium`, kemudian `npm run test:browser`.
5. Untuk buka diagnostik, jalankan `npm run serve` dan buka `http://localhost:8080/diagnostics.html`.
6. Untuk buka Tracker, gunakan `http://localhost:8080/`. Selepas Playwright dan Chromium dipasang, jalankan `npm run test:tracker` untuk ujian paparan dan aliran data Tracker.

Suite ujian IndexedDB menggunakan data sintetik dalam pangkalan ujian. `npm run test:browser:fixture` memuatkan fail tempatan pada origin ujian melalui Playwright dan menggunakan IndexedDB sebenar dalam Chromium.

- [Spesifikasi V5 yang dikemas kini](docs/SPESIFIKASI.md)
- [Konfigurasi GitHub Pages dan Supabase](docs/KONFIGURASI.md)
- [Keputusan ujian dan baki pengesahan](docs/KEPUTUSAN.md)
- [Paparan Tracker dan keputusan Fasa 4](docs/FASA-4.md)

