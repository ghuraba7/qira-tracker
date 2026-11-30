# Semakan awal sandaran V4

1. Dalam Tracker V4 asal, buka **Alat → Sandaran penuh (JSON)** pada peranti yang menyimpan data sebenar.
2. Di repo `ghuraba7/qira-tracker`, tambah `migration.html` pada akar dan dua fail JavaScript dalam `js/migration/`. Gunakan folder tersebut daripada ZIP ini. Jangan muat naik fail sandaran V4 ke GitHub.
3. Selepas GitHub Pages selesai menerbitkan perubahan, buka [Semakan Sandaran V4](https://ghuraba7.github.io/qira-tracker/migration.html) dan pilih fail JSON.
4. Tekan **Muat turun laporan semakan**. Untuk pengesahan, serahkan laporan itu sahaja. Laporan mengandungi kiraan, status, anomali umum dan cap SHA-256 bagi data staging, tanpa nama pelajar, kandungan staging atau PIN.

Untuk penggunaan setempat, jalankan `npm run serve` dan buka `http://localhost:8080/migration.html`. Halaman semakan perlu dibuka melalui HTTPS atau localhost untuk Web Crypto.

## Skop dan keputusan

Semakan menyokong sandaran V4 tanpa pelajar. Tetapan tawaran pemberitahuan, cuti kelas dan topik uzur dipetakan ke staging dalam memori. Tiada pangkalan data ditulis. PIN lama dan kadar yuran lama tidak dibawa. Sandaran dengan rekod berkaitan pelajar ditahan untuk semakan, termasuk bayaran dan kehadiran yatim. Kesimpulan kosong hanya merujuk kepada kandungan fail. Eksport V4 mengambil kehadiran bulan semasa dan bulan yang mempunyai pendaftaran pelajar.

- Tujuh ujian rekaan migrasi lulus dalam Node.js. Jalankan `node --test tests/migration/v4-import.test.js` untuk mengulang.
- Ujian Chromium menggunakan fail tempatan pada origin ujian HTTPS mengesahkan pemilihan fail, keputusan lulus, muat turun laporan dan pengesanan rekod yatim.
- Suite Fasa 2 dalam Node.js mencatatkan 51 lulus dan 44 langkau yang memerlukan IndexedDB.
- Gerbang Fasa 3 menunggu laporan larian kering daripada eksport sebenar V4.
