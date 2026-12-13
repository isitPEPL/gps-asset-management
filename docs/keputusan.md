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

## Data asli GPS SSH (diimpor 29 Nov 2026, Q47–Q52)
Sumber: `db_gps_ssh.csv` dari perusahaan (3.487 baris, 27 kolom, encoding Windows-1252, pemisah `;`). File **di luar repo dan tidak boleh di-commit** (`*.csv` di `.gitignore`). Import: `npm run db:import` (= `npm run db:seed`), script `prisma/import-ssh.ts` (punya mode `--dry-run`).

| Keputusan | Isi |
|---|---|
| Q47 (c) | Semua 408 baris kerusakan diimpor sebagai **kasus** (`Case.isImported = true`, tanpa checklist/foto): 302 Selesai, 106 aktif di tahap yang sesuai (Vendor 77, Verifikasi ROSIT 15, QC OPTR 9, Penerimaan 4, Pemeriksaan OPTR 1). Tanggal per tahap → log aktivitas & riwayat perangkat |
| Q48 | Akun placeholder: 1 Asisten per estate (`asisten.[estate]@demo.local`, 73), 1 ROSIT per region (`rosit.[region]@demo.local`, 17), `optr@demo.local`, `vendor@demo.local`. Nama/email bisa diganti di Kelola User |
| Q49 (b) | **Nama pemanen disamarkan** → `Pemanen [ESTATE]-[nomor]`. Nama asli tidak pernah disimpan di database |
| Q50 | Tanggal install/beli tidak ada → garansi "Tidak diketahui", saran warranty tidak muncul. OPTR bisa mengisi lewat **Edit perangkat** |
| Q51 | Region dirapikan (`SUMSEL2`→`SUMSEL 2`, `Gumas`→`GUMAS`, `Kalteng 1`→`KALTENG 1`, `Kaltim`→`KALTIM`) → 17 region. **PSM** disimpan di `Region.psm`, **Divisi** di `Device.division`, **Kepemilikan** di `Device.ownership` (Estate / Estate-New / Estate-Penggantian / Vendor-Pinjaman). No. aset kosong. Status dari kondisi terakhir (Baik→Aktif, Rusak→Repair, Permanen Rusak→Afkir, Hilang→Hilang); perangkat dengan kasus aktif → Repair. `#REF!` diabaikan |
| Q52 | Data dummy dihapus seluruhnya. Vendor-Pinjaman tetap unit di estate (bukan stok backup ROSIT). Stok Backup kosong sampai unit backup asli ditambahkan |

Pemetaan tahap kasus impor (`caseStage` di `prisma/import-ssh.ts`): Historical / "Tidak dapat diperbaiki" / "Penggantian GPS" → Selesai; "Sudah diperbaiki" + posisi OPTR → QC OPTR, + posisi Vendor → Perbaikan Vendor, + posisi ROSIT → ROSIT Pasca-QC, sudah dikirim ke kebun tapi belum diterima → Penerimaan, selain itu Selesai; "Sedang dalam perbaikan" → Perbaikan Vendor; "Belum diterima vendor" → Perbaikan Vendor / Pemeriksaan OPTR / Verifikasi ROSIT sesuai posisi & tanggal.

## Dua versi & versi Advanced (2 Des 2026, Q53–Q59)
- Q53: versi lama **dibekukan** sebagai Simple (branch `simple`, link sendiri); versi baru **Advanced** di link utama `optr-gps-asset-management-system.vercel.app` (nama sistem dari senior).
- Q54: kedua versi memakai **database yang sama** (perubahan DB di Advanced hanya menambah).
- Q55: Advanced = seluruh tampilan bergaya referensi (sidebar merah berikon, header filter) + dashboard grafik; halaman lain fungsinya sama.
- Q56: isi dashboard sesuai usulan (KPI, tahap, status unit, tren, part, kategori, penyebab, top estate). Tanpa menu Map (tidak ada koordinat).
- Q58: login **per divisi** ("Asisten Divisi BGDE1 – Estate BGDE (JAMBI 1)"), password sama untuk semua.
- Q59: perbaikan yang dikerjakan: sidebar bisa diciutkan + drawer HP, filter global tersimpan di link, drill-down dari grafik, perbandingan bulan lalu, heatmap per region. **Belum**: "kasus tertahan lama" (tanya senior, terkait SLA), export dashboard (digabung PDF).

## Stok backup per estate (revisi 2 Des 2026, Q60–Q64) — hanya versi Advanced
- Q60 (b): setiap **estate punya stok GPS backup sendiri**, unitnya **dipegang ROSIT**. Saat ada GPS rusak di estate itu, **ROSIT mengirim** unit milik estate tsb. (Sebelumnya: stok per region di ROSIT, tidak terikat estate.) Kolom baru `Device.backupEstateId` (migrasi aditif `backup_estate`); kode backup per estate `BCK-[ESTATE]-001`.
- Q61: kasus masuk daftar **"GPS rusak – butuh backup"** sejak laporan diterima ROSIT (tahap Verifikasi ROSIT) sampai estate menerima backup. Panel "GPS backup untuk estate" + tombol **Kirim GPS backup** juga ada di halaman Verifikasi ROSIT & Detail Kasus.
- Q62 (a): stok awal diisi **ROSIT/OPTR** lewat tombol "Tambah unit backup" (IMEI + estate pemilik) — data asli tidak berisi daftar backup.
- Q63: backup otomatis **kembali ke stok estate** saat kasus ditutup (atau "Catat kembali" manual).
- Q64 (sementara, menunggu senior): ROSIT bisa **memindahkan** unit backup ke estate lain di region yang sama; bila stok estate habis, popup kirim menawarkan unit dari estate lain (dipindah lalu dikirim).
- Unit IMEI lama yang diputuskan OPTR "Masuk stok backup" menjadi stok **estate asalnya**.

## Flow stok backup dari senior (revisi 3 Des 2026, Q65–Q72) — hanya versi Advanced
Menggantikan model "backup estate dipegang ROSIT" (Q60–Q61). Tiga lapis stok, tanpa SLA (estimasi hari hanya panduan):
1. **Backup di estate** (target ±10% unit aktif estate, indikator saja – Q69). Saat GPS rusak, Asisten **langsung mengganti** dengan backup estate: pilihan "Ganti langsung dengan backup estate" di Berita Acara, atau tombol di halaman kasus (Q65).
2. Unit backup yang dipakai menjadi **GPS pemanen secara permanen** (Q66). Kolom aditif `Case.swapDeviceId` (migrasi `case_swap`). No. aset GPS lama pindah ke unit tsb bila unit belum punya no. aset.
3. GPS rusak tetap mengikuti alur kasus; setelah lolos (Verifikasi ROSIT / ROSIT Pasca-QC) ROSIT memilih **"Masuk stok backup ROSIT"** — kasus selesai tanpa tahap Penerimaan, unit menjadi stok ROSIT region (Q67). Unit lama yang diputuskan OPTR "Masuk stok backup" juga masuk stok ROSIT region.
4. **Stok ROSIT per region** (Q68): ROSIT "Isi ulang backup estate" (kirim unit stok region ke estate, ±3 hari). Pindah antar-estate / tarik kembali ke ROSIT tetap ada (Q64, sementara).
5. **OPTR**: "Terima stok dari vendor" (daftar IMEI + surat jalan) → cek → "Kirim ke ROSIT" region (±2 + ±7 hari) (Q70).
6. Tidak ada SLA/hitung mundur; notifikasi antar pihak di aplikasi saja, tanpa email (Q71). Versi Simple tidak diubah (Q72).
Kode backup: `BCK-[ESTATE]-NNN` (backup estate) dan `BCK-[REGION]-NNN` (stok ROSIT, mis. `BCK-SUMSEL1-001`). Data pinjaman model lama (`BackupLoan`) tetap bisa "Catat kembali".

## Revisi 13 Des 2026 — hanya versi Advanced
1. Role baru KTU (Kepala Tata Usaha), satu per estate; untuk sekarang hanya registrasi GPS baru, di luar alur kasus. GPS langsung aktif tanpa persetujuan.
2. Berita Acara = satu file yang sudah ditandatangani manager kebun (PDF/Word), wajib; tidak ada template atau cetak BA.
3. ROSIT wajib mengunggah bukti GPS dan surat terima sebelum mengirim ke OPTR.
4. Isi ulang backup memakai checklist unit; tidak perlu nomor surat jalan.
5. Unit backup pengganti dipilih Asisten Kebun (KTU hanya registrasi). Asisten Kebun dan KTU masing-masing hanya satu estate.
6. Daftar kasus menampilkan lama di tahap sekarang dan total durasi kasus selesai.

## Revisi 13 Des 2026 (putaran kedua)

- Durasi status tampil di semua daftar kasus untuk semua role; judul kolom "Lama" menjadi "Durasi". Kasus selesai hanya menampilkan total.
- ROSIT: Bukti GPS dan Surat Terima diupload di satu isian (minimal satu file); data lama tetap tampil.
- Istilah di tampilan: "Upload" (bukan "Unggah") dan "Draft" (bukan "Draf").
- Stok ROSIT (region) dibuka di halaman tersendiri `/stok-backup/rosit`, menggantikan popup.
- Panduan "Alur stok backup" di halaman Stok Backup dihapus.

## Lainnya
- Nomor kasus `GPS-{tahun}-{urut 3 digit}`. **(default)**
- Master data dari data GPS SSH (lihat atas); OPTR punya Kelola User (tambah, edit nama/email, reset password), Tambah/Import perangkat, dan Edit perangkat.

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
11. ~~Data asli~~ → sudah diterima (db_gps_ssh.csv). Masih perlu: **daftar nama/email ROSIT/REGMIS & Asisten per estate**, dan **tanggal beli/install per IMEI** (untuk garansi). Boleh menampilkan nama asli pemanen (sekarang disamarkan)?
12. Siapa pengelola data master (OPTR atau admin khusus)?
13. Vendor CAVEO akan login sendiri?
14. Prototipe saja atau dipakai operasional; database/server perusahaan apa; boleh data di cloud?
15. Kapan jadwal demo dan siapa yang mencoba?
