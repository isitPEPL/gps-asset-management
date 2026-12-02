# OPTR · GPS Asset Management System

> **Melanjutkan proyek ini? Baca [HANDOFF.md](HANDOFF.md) dulu.**
>
> Dua versi: **Advanced** https://optr-gps-asset-management-system.vercel.app (branch `main`) · **Simple** https://optr-gps-asset-management-system-simple.vercel.app (branch `simple`, dibekukan). Satu database yang sama.

Prototipe web app untuk alur pemeliharaan GPS pekerja kebun: pelaporan oleh Asisten Kebun, verifikasi ROSIT/REGMIS, pemeriksaan OPTR, perbaikan Vendor (CAVEO), QC, dan penerimaan kembali di estate.

> **Status:** prototipe untuk memberi gambaran. Data di seed adalah **data dummy**, bukan data operasional perusahaan.

## Stack

| Lapisan | Teknologi | Catatan portabilitas |
|---|---|---|
| Frontend + backend | Next.js 15 (App Router, Server Actions), TypeScript, Tailwind CSS | Bisa di-host di mana saja yang menjalankan Node.js |
| Database | PostgreSQL (Supabase, region Singapore) via Prisma | Ganti `provider` di `prisma/schema.prisma` untuk MySQL / SQL Server |
| Login | Better Auth (email + password, tabel user di database sendiri) | Tidak terikat ke Supabase Auth |
| File foto / PDF | Supabase Storage (bucket privat, upload langsung dari browser) | Hanya `src/lib/storage.ts` yang perlu diganti untuk S3 / R2 / MinIO |
| Hosting | Vercel (Hobby) | |

## Struktur kode penting

```
prisma/schema.prisma      Skema database (lihat komentar tiap model)
prisma/seed.ts            Data dummy: region, estate, 100 GPS + 10 backup, akun demo, 10 kasus contoh
src/lib/workflow.ts       State machine alur kasus — satu-satunya sumber aturan tahap & transisi
src/lib/checklists.ts     Item checklist tiap tahap + daftar jenis/kategori kerusakan
src/lib/warranty.ts       Aturan garansi (1 tahun) & saran status warranty
src/lib/case-service.ts   Membuat kasus, simpan draf, submit tahap (semua efek samping dalam 1 transaksi)
src/lib/session.ts        User aktif + cakupan data per role (estate / region / semua / vendor)
src/app/(app)/            Halaman: dashboard, daftar kasus, detail, form tahap, buat laporan
```

## Alur kasus

```
Pengecekan Awal (Asisten) ─ Masalah teratasi ─▶ Selesai di Estate
        │ Berita Acara → Kirim ke ROSIT
        ▼
Verifikasi ROSIT ─ Kirim ke kebun ─▶ Penerimaan & Close (Asisten) ─▶ Selesai
        │ Kirim ke OPTR                       ▲
        ▼                                     │
Pemeriksaan OPTR ─ Balikkan ke ROSIT          │
        │ Kirim ke Vendor                     │
        ▼                                     │
Perbaikan Vendor ─▶ QC OPTR ─ Tidak lolos ─▶ Vendor
                      │ Lolos                 │
                      ▼                       │
               ROSIT Pasca-QC ─ Lolos ────────┘   (Tidak lolos → QC OPTR)
```

Setiap submit tahap mengunci isian, mencatat log aktivitas, dan memperbarui riwayat perangkat.

## Cakupan data per role

| Role | Melihat | Bertindak di tahap |
|---|---|---|
| Asisten Kebun | Kasus di estatenya (1 estate) | Pengecekan Awal, Penerimaan & Close |
| ROSIT / REGMIS | Kasus di region-regionnya (1 ROSIT bisa banyak region, 1 region = 1 ROSIT) | Verifikasi ROSIT, ROSIT Pasca-QC |
| OPTR | Semua | Pemeriksaan OPTR, QC OPTR |
| Vendor (CAVEO) | Kasus yang pernah diteruskan ke vendor | Perbaikan Vendor |

## Menjalankan lokal

```bash
npm install
cp .env.example .env        # isi kredensial Supabase
npm run db:migrate          # buat tabel
npm run db:import           # impor data asli dari ../db_gps_ssh.csv
npm run dev                 # http://localhost:3000
```

Buat bucket **privat** bernama `lampiran` di Supabase → Storage.

Data: diimpor dari data asli GPS SSH (`npm run db:import`, CSV di luar repo; nama pemanen disamarkan). Akun (password `demo12345`): `optr@demo.local`, `vendor@demo.local`, `asisten.[kode estate]@demo.local` (mis. `asisten.smse@`), `rosit.[region]@demo.local` (mis. `rosit.sumsel1@`).

## Deploy ke Vercel

Online di **https://smart-optr-gps-tracker.vercel.app** (region `bom1`, cron harian anti-pause Supabase).

```bash
npx vercel deploy --prod --yes      # deploy versi terbaru dari folder ini
npx vercel env ls production        # lihat variabel produksi
npm run db:deploy                   # jalankan migrasi baru ke database
```

Semua variabel di `.env.example` harus ada di Vercel (production), dengan `BETTER_AUTH_URL` = URL produksi. Detail: [HANDOFF.md](HANDOFF.md) §8.1.

## Fase pengerjaan

- **Fase 1** (selesai, diuji end-to-end): login & role, master data + seed, alur kasus lengkap, upload foto, dashboard per role, daftar & detail kasus.
- **Fase 2** (selesai, diuji): Database GPS + riwayat per IMEI, Stok Backup ROSIT (kirim / catat kembali, otomatis kembali saat kasus ditutup), keputusan IMEI lama oleh OPTR (stok / afkir / hilang), unit pengganti vendor wajib (model GPS Beredar), tambah perangkat & import CSV, Kelola User.
- **Fase 3**: Dashboard Monitoring (grafik), PDF & export Excel, notifikasi dalam aplikasi, popup Detail Laporan.

Keputusan desain dan pertanyaan terbuka: lihat [docs/keputusan.md](docs/keputusan.md).
Skema database, ERD, relasi, dan contoh query: lihat [docs/database.md](docs/database.md).
