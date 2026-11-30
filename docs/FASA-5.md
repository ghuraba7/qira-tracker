# Fasa 5 · Login dan sync

1. Di projek QIRA dalam Supabase, buka **SQL Editor → New query**. Tampal dan jalankan `supabase/phase5.sql`. Skema Fasa 2 kekal diperlukan.
2. Terbitkan kandungan ZIP ini ke repositori QIRA. Tunggu GitHub Pages selesai, kemudian buka halaman utama daripada pelayar sendiri.
3. Masuk menggunakan akaun pemilik yang dicipta dalam **Authentication → Users**. Buka pada peranti kedua dengan akaun sama untuk pengesahan.

Log masuk menggunakan e-mel dan kata laluan Supabase. Aplikasi kekal log masuk merentas muat semula serta memisahkan IndexedDB mengikut ID pemilik. Log keluar menutup paparan aplikasi dan membuang sesi daripada pelayar itu. Penyegerakan tidak berjalan apabila tiada sesi. Data setempat kekal di IndexedDB dan belum disulitkan.

Sync menggunakan snapshot bersemakan dengan RPC terhad kepada pengguna sah dan ID daripada `auth.uid()`. Data bersih boleh ditarik ke peranti kedua. Perubahan berasingan daripada versi asas yang sama digabung bila tidak bercanggah. Konflik yang tidak dapat digabung mengekalkan kedua-dua salinan dan perlu diselesaikan secara berasingan. Aplikasi belum menghantar outbox rekod demi rekod seperti dalam spesifikasi asal. Snapshot setempat Fasa 4 menggunakan pangkalan data berasingan dan tidak dipindahkan secara automatik.

Ujian unit sync menggunakan perkhidmatan simulasi. Ujian Chromium menggunakan dua profil pelayar berasingan dengan Auth dan RPC simulasi. Ujian itu mengesahkan login, kekal login selepas muat semula, rekod serta lejar tiba pada profil kedua, dan logout meminta login semula.

SQL Fasa 5, login akaun sebenar dan sync pada dua peranti sebenar masih perlu disahkan selepas penerbitan. Pemulihan kata laluan melalui aplikasi belum disediakan. Jangan guna data pelajar sebenar untuk semakan awal. Pengesahan Fasa 5 belum ditutup.
