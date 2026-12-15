# Amalan Harian

App web ringkas untuk menyusun rutin amalan, membaca teks pilihan, mengira ulangan dan melihat rekod harian. App boleh dipasang pada skrin utama telefon dan digunakan tanpa talian selepas dibuka sekali.

**Buka dan pasang app:** https://amerhakimii.github.io/amalan-harian/

## Cara guna

1. Buka app dan gunakan **Tambah** untuk cipta, edit, padam atau susun amalan.
2. Pilih kategori masa (pagi, tengah hari, petang, malam atau waktu tertentu) dan warna untuk bezakan amalan.
3. Untuk bacaan, pilih beberapa imej dari galeri dengan **Pilih dari galeri**, atau tampal imej daripada clipboard. Gambar boleh dibuka dalam paparan skrin penuh. Teks bacaan juga boleh ditaip atau ditampal.
4. Tekan butang pada kad untuk mengira ulangan atau menandakan bacaan selesai.
5. Rekod harian, rutin dan tetapan disimpan secara setempat dalam pelayar telefon.
6. Tekan **Simpan salinan** untuk memuat turun fail JSON sandaran.
7. Aktifkan **Peringatan harian** dan benarkan notifikasi dalam pelayar.

## Pasang di telefon

Selepas app diterbitkan melalui GitHub Pages, buka pautannya menggunakan pelayar telefon:

- **Android:** buka menu pelayar dan pilih *Install app* atau *Add to Home screen*.
- **iPhone:** buka pautan dalam Safari, tekan *Share*, kemudian *Add to Home Screen*.

## Terbitkan melalui GitHub Pages

Dalam repositori GitHub, buka **Settings → Pages**, pilih sumber **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, kemudian simpan. App akan tersedia pada alamat Pages repositori.

Tiada proses build diperlukan. Fail HTML, CSS dan JavaScript disajikan terus.

## Had peringatan

Pelayar web tidak boleh menjadualkan notifikasi setempat yang boleh diharap apabila app ditutup. Peringatan ini diperiksa semasa app dibuka. Notifikasi waktu sebenar walaupun app ditutup memerlukan servis push atau app natif.

## Privasi

Tiada akaun atau pelayan digunakan. Data amalan kekal dalam storan pelayar pada peranti. Kosongkan data pelayar hanya selepas memuat turun salinan jika anda mahu menyimpan rekod.
