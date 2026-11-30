# Konfigurasi GitHub Pages dan Supabase

## 1. Cipta projek Supabase Free

1. Dalam Dashboard Supabase, pilih **New project** dan pastikan organisasinya menggunakan pelan **Free**. Simpan kata laluan pangkalan data dalam pengurus kata laluan.
2. Di **SQL Editor**, buka **New query** dalam projek kosong. Tampal `supabase/schema.sql` dan jalankan sekali. Semak hasilnya sebelum meneruskan. Skema ini telah diuji secara struktur dan masih perlu disahkan pada PostgreSQL sebenar.
3. Di **Authentication**, kekalkan penyedia Email. Matikan **Allow new users to sign up** dan log masuk tanpa nama. Tetapkan panjang minimum kata laluan kepada 10 aksara. Untuk menyediakan akaun pemilik, gunakan **Authentication → Users → Add user → Create new user** dan tetapkan kata laluan sendiri. Halaman diagnostik tidak menggunakan kata laluan itu.
4. Salin **Project URL** dan **Publishable key** daripada tetapan API projek. Kunci bermula dengan `sb_publishable_`. URL dan kunci awam itu cukup untuk diagnostik.

Pelan Free yang disemak pada 30 November 2026 menyenaraikan dua projek aktif, 500 MB pangkalan data, 5 GB egress, 5 GB cached egress, 1 GB storan fail dan 50,000 pengguna aktif bulanan. Projek percuma dijeda selepas seminggu tidak aktif. [Harga rasmi Supabase](https://supabase.com/pricing) · [Tetapan Auth](https://supabase.com/docs/guides/auth/general-configuration)

## 2. Terbitkan diagnostik di GitHub Pages

1. Cipta repositori GitHub **Public** untuk kod Fasa 2 pada GitHub Free. Muat naik kandungan ZIP yang diekstrak supaya `diagnostics.html` berada di akar repositori.
2. Di **Settings → Pages**, pilih **Deploy from a branch**, cawangan `main`, folder `/ (root)`, kemudian **Save**.
3. Selepas langkah penerbitan berjaya, buka `https://<username>.github.io/<repo>/diagnostics.html`. GitHub Pages Free menyokong repositori public, had saiz laman 1 GB dan had lembut 100 GB lebar jalur sebulan.
4. Gunakan halaman ini untuk diagnostik dan data sintetik. Semak kesesuaian penggunaan Pages untuk aplikasi produksi sebelum menambah aliran log masuk atau pemprosesan rekod sebenar. Dokumentasi Pages mempunyai batas penggunaan komersial dan penggunaan untuk transaksi sensitif.

[Langkah rasmi GitHub Pages](https://docs.github.com/en/pages/quickstart) · [Had dan syarat GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 3. Semak sambungan sebenar

1. Pada `diagnostics.html`, klik **Jalankan ujian IndexedDB**. Ujian ini membuka pangkalan ujian berasingan.
2. Masukkan Project URL dan publishable key. Klik **Jalankan semakan Supabase**. Catat keputusan Auth Health, tetapan pendaftaran dan capaian REST.
3. Respons REST 401 atau 404 menunjukkan server boleh dicapai. Untuk mengesahkan Auth dan kunci diterima, bahagian Auth perlu mendapat respons berjaya. Halaman ini tidak menguji login pemilik, polisi RLS dengan pengguna sebenar atau penyegerakan data.
4. Untuk aku semak dari origin yang sama, beri URL diagnostik selepas diterbitkan, URL projek Supabase dan publishable key sahaja.

Simpan `service_role`, `sb_secret_…`, kata laluan pangkalan data, fail sandaran dan rekod pelajar di luar repositori public. Jika sandaran GitHub Actions diperlukan kemudian, gunakan repositori private berasingan dengan Actions Secrets. Tiada kerja sandaran automatik dikonfigurasi dalam pakej ini.

