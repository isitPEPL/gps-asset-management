# Keputusan desain

Disepakati 6 Nov 2026. Item bertanda **(default)** masih menunggu konfirmasi senior.

## Umum
- Prototipe untuk memberi gambaran; bila terlalu besar akan diserahkan ke tim IT.
- UI Bahasa Indonesia, penamaan mengikuti mockup (Asisten Kebun, OPTR).
- Mandor, pemanen, dan Tim Operasional bukan pengguna aplikasi.
- Login sungguhan; tombol "Tampilan peran" hanya muncul di mode demo (`NEXT_PUBLIC_DEMO_MODE`).
- SLA tidak dibuat. Notifikasi hanya di dalam aplikasi.

## Role & wilayah
- 1 estate = 1 Asisten Kebun.
- ROSIT dan REGMIS = satu role dengan hak sama; label jabatan disimpan di akun. 1 region dipegang 1 orang; 1 orang bisa memegang beberapa region.
- Vendor hanya CAVEO (tetap disimpan sebagai data, tanpa halaman kelola vendor).

## Alur
- "Masalah teratasi" di Pengecekan Awal → kasus ditutup sebagai *Selesai di Estate* (tetap tercatat).
- "Kirim ke kebun" oleh ROSIT → ROSIT berhasil menangani, lanjut ke Penerimaan & Close.
- Isian tahap terkunci setelah dikirim; role lain hanya melihat.

## Garansi & perangkat
- Garansi 1 tahun sejak tanggal beli / penggantian. Perbaikan tidak memperpanjang garansi.
- Saran status: Human Error → No Warranty; Device Error + masih garansi → Cover; Device Error + habis → Void. Vendor yang memutuskan.
- Void / No Warranty: vendor langsung mengerjakan dan mencatat biaya; dibebankan ke **estate pengguna terakhir** (model GPS Beredar). **(default untuk persetujuan biaya)**
- Unit diganti vendor: No. aset pindah ke IMEI baru, garansi IMEI baru 1 tahun; IMEI lama "Diganti – menunggu keputusan" lalu OPTR memilih Backup / Afkir / Hilang. **(default)**

## Model GPS Beredar (diputuskan 7 Nov 2026, dari ingatan info senior)
- GPS bukan milik tetap satu estate; unit bisa berpindah antar-estate **di dalam region yang sama** (tidak lintas region), sesuai foto flow warranty.
- Garansi selalu melekat pada IMEI, tidak ikut pindah ke estate.
- Ada **dua jenis backup**:

| | Backup ROSIT (halaman Stok Backup) | Unit pengganti dari Vendor |
|---|---|---|
| Kode | BCK-ROS-xxx | IMEI diketik manual oleh vendor |
| Dikelola | ROSIT, per region (mockup hal. 17–18) | Vendor, di form Perbaikan Vendor (mockup hal. 9) |
| Dikirim | Di awal, saat GPS rusak diteruskan ke OPTR/vendor | Di akhir, ikut jalur QC OPTR → ROSIT → Asisten Kebun |
| Sifat | Pinjaman sementara; kembali ke ROSIT saat kasus ditutup | Permanen; menjadi milik estate (bagian "GPS Beredar") |

- Urutan satu kasus: GPS A rusak → ROSIT meminjamkan BCK-ROS ke estate → vendor memperbaiki dan **selalu** mengirim unit pengganti (apa pun status garansinya) → Asisten menerima unit pengganti dan menutup kasus: No. aset dan estate pemilik pindah ke unit itu, BCK-ROS kembali ke stok ROSIT → GPS A "menunggu keputusan", lalu OPTR memilih masuk stok / afkir / hilang.
- Vendor tidak memakai halaman Stok Backup.

## Lainnya
- Nomor kasus `GPS-{tahun}-{urut 3 digit}`. **(default)**
- Master data lewat seed; OPTR punya Kelola User & Import CSV (Fase 2). **(default)**

## Pertanyaan untuk senior
1. ~~GPS Kembali atau GPS Beredar?~~ → GPS Beredar (konfirmasi ulang ke senior bila sempat).
2. Void / No Warranty perlu persetujuan biaya oleh OPTR?
3. Format nomor kasus sudah sesuai?
4. Siapa yang mengelola master data; boleh minta data asli region, estate, IMEI?
5. Database / server apa yang dipakai perusahaan; bolehkah data di cloud Singapore?
