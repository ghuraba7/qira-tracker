# Spesifikasi Tracker Kelas Mengaji V5 · Fasa 2

Satu akaun pemilik mengurus kelas. Sasaran 10 pelajar dan 8 sesi sebulan seorang ialah skop operasi. Jadual mingguan menyimpan sesi yang sah dengan ID stabil. Tarikh perniagaan menggunakan Asia/Kuala_Lumpur. Cap masa disimpan dalam UTC.

Yuran bulanan tetap RM100. Lejar menyimpan amaun transaksi sebenar dalam sen, tarikh, masa, resit dan pembatalan. Tiada kadar individu atau perubahan kadar mengikut bulan. Pembatalan ialah transaksi negatif berasingan. ID bayaran ditentukan oleh pelajar, bulan dan turutan. SQL menyokong indeks unik dan turutan bayaran yang hanya boleh diteruskan selepas pembatalan. Polisi penyelesaian konflik, penghantaran outbox dan penyegerakan sebenar perlu disepadukan pada fasa yang diluluskan kemudian.

IndexedDB ialah storan tempatan. Pemacu IndexedDB asal Claude dikekalkan tanpa kebergantungan Dexie. Perubahan repositori dan rekod outbox disimpan bersama dalam satu transaksi. PostgreSQL mempunyai jadual, indeks, RLS dan cap perubahan pelayan. Hos statik Fasa 2 menyediakan halaman diagnostik.

Pemasangan V5 ini menggunakan ruang nama UUID stabil baharu kerana nilai asal Claude tiada dalam lampiran. Ujian vektor pemasangan baharu dikira menggunakan pustaka standard Python. UUID V5 yang dijana oleh pemasangan Claude dengan ruang nama lain tidak boleh dianggap sepadan.

Supabase Auth akan menggunakan e-mel dan kata laluan minimum 10 aksara, sesi kekal pada setiap peranti, pendaftaran awam dimatikan dan pemulihan kata laluan melalui e-mel. PIN tempatan hanya boleh ditetapkan semula selepas pengesahan kata laluan dalam talian. Selepas log keluar, aplikasi mesti meminta pengesahan semula sebelum membuka data tempatan. Pelaksanaan aliran Auth, PIN dan kunci akses data merupakan kerja fasa kemudian.

Data cuti Johor disimpan dalam `data/holidays-my.json`. Setiap tahun memiliki status semakan dan rujukan. Sandaran V4 kekal sebagai rujukan reka bentuk dan fungsi. Jumlah pelajar 0 berdasarkan maklumat pemilik. JSON storan V4 belum diterima, jadi keadaan data sebenar dan tetapan lama belum disahkan. Migrasi rekod serta UI V4 belum disepadukan dalam lapisan data ini.

