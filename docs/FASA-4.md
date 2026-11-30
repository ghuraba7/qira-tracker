# QIRA Tracker V5 · Fasa 4

Paparan asal V4 digunakan bagi Jadual, Pelajar, Bacaan, Rekod, Yuran dan Uzur Syar’ie. Halaman utama ialah `index.html`. Data aplikasi disimpan di IndexedDB V5. Perubahan paparan, rekod ternormal dan outbox disimpan dalam satu transaksi. Jika simpanan gagal, paparan dipulihkan kepada keadaan terakhir yang berjaya disimpan. Dua tab yang cuba menulis daripada versi data berlainan akan melihat konflik.

| Bahagian | Fungsi dalam pakej |
|---|---|
| Jadual | Senarai, kalendar, semakan cuti Johor daripada fail tahunan, tanda bacaan dan kelas ganti |
| Pelajar | Pendaftaran bulanan, salin bulan sebelumnya, kemas kini, arkib dan pemulihan |
| Bacaan | Pilihan surah, tanda ayat, rekod peristiwa dan nota harian |
| Rekod | Paparan kehadiran klasik dan eksport CSV |
| Yuran | RM100 tetap, nombor resit dalam lejar, rekod pembatalan dan aliran WhatsApp sedia ada |
| Uzur | Topik dan rekod kemajuan setiap pelajar |
| Alat | Cuti tersuai dan arkib pelajar |

## Ujian yang dijalankan

- Ujian aliran Chromium bersaiz telefon membuka enam tab, mendaftar pelajar sintetik dan memuat semula halaman. Ujian meliputi resit PDF, pautan WhatsApp, bayaran dan pembatalan, bacaan, kehadiran, nota, cuti, Uzur, kelas ganti, salin bulan serta arkib dan pemulihan pelajar. Ujian memeriksa rekod IndexedDB dan lejar bayaran.
- Kesemua 89 ujian IndexedDB dan modul pelayar lulus. Suite Node Fasa 2 lulus 51 dan melangkau 44 ujian yang memerlukan IndexedDB. Kesemua 7 ujian migrasi Fasa 3 lulus.
- Sebanyak 12 perbandingan tangkapan skrin keadaan kosong sepadan piksel demi piksel pada lebar 390 dan 1280 piksel. Perbandingan dibuat dalam Chromium pada waktu sama dengan animasi dimatikan dan label versi serta status simpanan disembunyikan.

## Baki pengesahan

Perbandingan visual menggunakan keadaan kosong. Aliran profil, perkongsian ke WhatsApp pada peranti fizikal dan penerbitan versi ini di GitHub Pages belum diuji. Kehadiran dalam paparan asal menggunakan tanda mengikut pelajar dan hari, jadi beberapa sesi pada tarikh yang sama masih berkongsi tanda pada paparan.

Fasa ini menggunakan data pada peranti. Integrasi login, akses selepas logout, dan sync dua hala berada dalam Fasa 5. Backup dan pemulihan V5 serta PIN baharu berada dalam Fasa 6.

## Buka pratonton

Untuk ujian setempat, ekstrak ZIP, jalankan `npm run serve` dan buka `http://localhost:8080/`. Untuk pratonton GitHub Pages, gunakan kandungan projek daripada ZIP dan buka URL akar repo. GitHub Pages menggunakan fail statik ini, manakala rekod pelajar berada pada peranti yang menggunakannya. Gunakan rekod sintetik sepanjang pratonton Fasa 4.
