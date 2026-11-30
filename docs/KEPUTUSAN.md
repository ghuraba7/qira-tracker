# Keputusan Fasa 2

## Dibina

- Struktur JavaScript V5, pemacu IndexedDB, skema tempatan dan repositori untuk pelajar, jadual, kehadiran, lejar bayaran, bacaan, nota, kelas ganti, cuti kelas, uzur dan tetapan.
- Outbox transaksi atomik, UUID, validasi, waktu Malaysia, pemetaan ralat dan log.
- Skema SQL dengan indeks unik, RLS, lejar tambah-sahaja serta semakan urutan bayaran dan pembatalan.
- Fail cuti Johor 2026–2027 berasingan dan halaman diagnostik hos statik.

## Ujian sebenar

| Pelaksanaan | Lulus | Gagal | Langkau |
|---|---:|---:|---:|
| Node.js 24.22.3 | 51 | 0 | 44 |
| Chromium menggunakan origin ujian HTTPS | 89 | 0 | 0 |

Node melangkau ujian yang memerlukan IndexedDB. Chromium menggunakan IndexedDB sebenar dengan fail projek yang disampaikan melalui **Playwright route fixture** kerana akses rangkaian loopback pelayar tersekat dalam persekitaran ini. Suite Chromium mengesahkan transaksi, lejar dan pendua dengan gabungan dua pangkalan data ujian. Semakan rangkaian Supabase menggunakan respons simulasi. Suite Node menyemak struktur SQL dan kesepadanan indeks, tetapi SQL belum dijalankan pada PostgreSQL.

Aku membetulkan kegagalan ujian pendaftaran yang melibatkan dua sesi dengan hari dan waktu mula yang sama. Ruang nama UUID pemasangan baharu dan resit rujukannya disahkan dengan vektor yang dikira secara berasingan menggunakan Python.

## Baki

- Jalankan SQL dalam projek Supabase kosong dan uji akses daripada URL GitHub Pages sebenar. Projek, kunci awam dan URL hos sebenar belum diterima.
- Data cuti umum 2026 dan kalendar sekolah disemak dengan sumber rasmi. Cuti umum 2027 dirujuk kepada salinan jadual BKPP JPM. Cuti sekolah 2027 masih perlu dipadankan satu demi satu dengan PDF KPM.
- Sahkan data dan tetapan V4 melalui JSON sekiranya diperlukan. Integrasi UI V4, Auth, PIN, pemulihan kata laluan dan penyegerakan dua hala memerlukan fasa kemudian. Tiada rekod sintetik dimuat naik ke produksi.

