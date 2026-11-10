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
- Void / No Warranty: vendor langsung mengerjakan dan mencatat biaya (tanpa persetujuan OPTR). **(default)** Estate yang dibebani mengikuti hasil perbaikan (lihat tabel di bawah).
- IMEI lama yang digantikan → "Diganti – menunggu keputusan", lalu OPTR memilih Masuk stok / Afkir / Hilang. **(default)**

## GPS Kembali & GPS Beredar = dua kasus berbeda (revisi 10 Nov 2026, mengikuti foto flow warranty)
Bukan satu kebijakan untuk seluruh perusahaan: **setiap kasus** punya salah satu hasil berikut, dipilih **vendor** di form Perbaikan Vendor (**default — menunggu konfirmasi senior siapa yang memilih**).

| Hasil (`Case.outcome`) | Flow warranty | Unit yang diterima estate | Garansi | Biaya Void / No Warranty dibebankan ke |
|---|---|---|---|---|
| `KEMBALI` — Perbaiki & kembalikan unit yang sama | GPS Kembali · Perbaikan | Unit yang sama (proses lebih lama) | Tetap (tidak diperpanjang) | Estate **pemilik** unit |
| `BEREDAR` — Kirim unit dari stok region | GPS Beredar · Perbaikan | Unit stok di **region yang sama** (bisa bekas estate lain); unit lama masuk stok setelah diperbaiki | Melekat pada unit yang dikirim | Estate **pengguna terakhir** |
| `BARU` — Ganti unit baru | Penggantian (Kembali / Beredar) | Unit baru | Baru 1 tahun sejak penggantian | Estate kasus (pembelian unit) |

- Vendor mengetik IMEI **manual**. `BEREDAR`: IMEI harus unit stok (BACKUP) di region kasus dan tidak sedang dipinjamkan ROSIT; region lain ditolak; IMEI yang belum terdaftar dicatat sebagai unit baru. `BARU`: IMEI belum boleh terdaftar.
- Untuk `BEREDAR`/`BARU`: unit ikut jalur QC OPTR → ROSIT → Asisten, No. aset pindah ke unit tersebut, kepemilikan pindah ke estate kasus.
- Bila QC tidak lolos dan unit pengganti sudah tercatat, hasil tidak diubah; bila belum (hasil `KEMBALI`), vendor boleh memilih ulang.

### Backup ROSIT (pinjaman sementara) — tetap berlaku untuk kedua kasus
| | Backup ROSIT (halaman Stok Backup) |
|---|---|
| Kode | BCK-ROS-xxx |
| Dikelola | ROSIT, per region (mockup hal. 17–18). Vendor tidak memakai halaman ini. |
| Dikirim | Di awal, saat GPS rusak diteruskan ke OPTR/vendor (terutama dibutuhkan pada GPS Kembali karena prosesnya lama) |
| Sifat | Pinjaman sementara; otomatis kembali ke ROSIT saat kasus ditutup |

## Lainnya
- Nomor kasus `GPS-{tahun}-{urut 3 digit}`. **(default)**
- Master data lewat seed; OPTR punya Kelola User & Import CSV (Fase 2). **(default)**

## Pertanyaan untuk senior
1. **Siapa yang menentukan per kasus apakah GPS Kembali, GPS Beredar, atau Penggantian** — vendor (default sekarang), OPTR, atau aturan otomatis?
2. Void / No Warranty perlu persetujuan biaya oleh OPTR sebelum vendor bekerja? (sekarang: tidak)
3. IMEI lama yang digantikan: keputusan Stok / Afkir / Hilang oleh OPTR sudah tepat?
4. Perlu alur **lapor GPS hilang**? (status "Hilang" ada, alurnya belum)
5. Perlu mencatat penyerahan GPS ke **pemanen/mandor** (siapa dan kapan)?
6. Format nomor kasus `GPS-2026-014` sudah sesuai?
7. Dashboard Monitoring: siapa yang melihat, grafik apa yang terpenting?
8. PDF laporan: perlu kop, logo, kolom tanda tangan?
9. Export Excel: kolom apa yang dibutuhkan?
10. Notifikasi dalam aplikasi cukup, atau perlu email/WhatsApp?
11. Boleh minta data asli (region, estate, ROSIT/REGMIS, Asisten, daftar IMEI) dalam Excel?
12. Siapa pengelola data master (OPTR atau admin khusus)?
13. Vendor CAVEO akan login sendiri?
14. Prototipe saja atau dipakai operasional; database/server perusahaan apa; boleh data di cloud?
15. Kapan jadwal demo dan siapa yang mencoba?
