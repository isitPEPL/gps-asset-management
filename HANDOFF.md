# HANDOFF — OPTR · GPS Worker Tracker Maintenance

> Dokumen serah-terima lengkap. Dibaca **pertama kali** oleh siapa pun (manusia atau AI) yang melanjutkan proyek ini.
> Terakhir diperbarui: **3 Des 2026** (stok backup mengikuti flow senior Q65–Q72; folder & repo berganti nama menjadi `gps-asset-management`; bagian lama §5–§8 dirapikan agar sesuai kondisi terbaru).

---

## ⭐ Dua versi aplikasi (sejak 2 Des 2026)

| | **Advanced** (dikembangkan) | **Simple** (dibekukan) |
|---|---|---|
| Link | https://optr-gps-asset-management-system.vercel.app (link lama `smart-optr-gps-tracker.vercel.app` dialihkan ke sini) | https://optr-gps-asset-management-system-simple.vercel.app (juga `-si.vercel.app`) |
| Kode | branch `main` | branch `simple` (tag `v1-simple` = titik beku asli, + 1 perbaikan login) |
| Project Vercel | `smart-optr-gps-tracker` | `optr-gps-asset-management-system-simple` |
| Folder lokal | `gps-asset-management/` | `../optr-simple/` (git worktree branch `simple`, sudah di-link ke project Simple) |
| Deploy | `npx vercel deploy --prod --yes` di folder `gps-asset-management` | `npx vercel deploy --prod --yes` di folder `optr-simple` |
| Database | **sama** (Supabase yang sama, data sinkron) | **sama** |

Aturan:
- Perubahan database di Advanced **hanya boleh menambah** (tabel/kolom baru), jangan ubah/hapus kolom lama — versi Simple memakai DB yang sama.
- Perbaikan bug yang juga perlu di Simple: commit di `main`, lalu `git cherry-pick` ke branch `simple` (di folder `optr-simple`), deploy dari folder itu.
- Login menerima beberapa domain: `trustedOrigins` di `src/lib/auth.ts` = `BETTER_AUTH_URL` + `VERCEL_PROJECT_PRODUCTION_URL` (otomatis dari Vercel) + `BETTER_AUTH_TRUSTED_ORIGINS` (env, dipisah koma). Vercel CLI baru **tidak bisa menghapus env tanpa persetujuan manual** (`vercel env rm` minta konfirmasi user) — tambahkan env baru saja bila perlu.

### Versi Advanced — isi
- **Tampilan**: sidebar merah penuh berikon (bisa diciutkan, tersimpan di browser; jadi drawer di HP), header dengan avatar & role, nama "OPTR GPS Asset Management System" (`src/components/app-shell.tsx`).
- **Dashboard grafik** (`src/app/(app)/page.tsx`, data `src/lib/dashboard-queries.ts`, grafik `src/components/charts.tsx` pakai **recharts 3.11.2**):
  - Filter global PSM → Region → Estate → Divisi (saling menyaring) + Periode, tersimpan di URL (`?psm=2&periode=90d`) (`src/components/dash-filters.tsx`).
  - KPI: GPS Aktif %, Kasus Terbuka (bingkai merah), Penyelesaian %, Rata-rata lama perbaikan; perbandingan ▲▼ dengan bulan lalu.
  - Grafik: kasus aktif per tahap, status unit (donut), tren 12 bulan, kerusakan per part, Product Defect vs User Factor, penyebab rusak permanen, top 10 estate, heatmap per region (kasus per 100 unit), laporan terbaru.
  - **Drill-down**: semua kartu/batang/legenda bisa diklik → Daftar Kasus / Database GPS terfilter (`/kasus?bagian=Firmware&psm=2`, chip "Dari dashboard"). Filter baru di Daftar Kasus: `psm`, `divisi`, `bagian` (part), `kategori`.
  - Setiap role melihat dashboard yang sama dengan cakupan wilayahnya.
- **Login Asisten Divisi** (Q58): tabel `Division` (migrasi aditif `divisions`), 84 akun `asisten.[kode divisi]@demo.local` (mis. `asisten.bgde1@`), nama "Asisten Divisi BGDE1 – Estate BGDE (JAMBI 1)", jabatan "Asisten Divisi", password sama. Cakupan = GPS & kasus divisinya saja; hanya boleh melapor IMEI divisinya. Script aditif & idempoten: `npm run db:divisions` (`prisma/add-divisions.ts`). Akun Asisten per estate (`asisten.[estate]@`) tetap ada (estate-wide). Di versi Simple akun divisi tidak punya cakupan (tidak melihat data).
- **Stok Backup – flow senior** (Q65–Q72, lihat `docs/keputusan.md`; menggantikan Q60–Q61): backup di estate dipakai langsung & permanen (`Case.swapDeviceId`, `swapBackupTx`), GPS rusak berakhir di stok ROSIT (aksi workflow `TO_STOCK`, `toRositStockTx`), ROSIT isi ulang backup estate (`moveBackup`), OPTR terima stok vendor & kirim ke ROSIT (`receiveVendorStock`, `sendStockToRosit`). UI: `stok-backup/page.tsx`, `stok-backup/backup-inventory.tsx`, `components/backup-buttons.tsx`, `components/case-backup-panel.tsx`, pilihan di Berita Acara (`stage-form.tsx`). Lokasi unit backup: `backupEstateId` terisi = di estate; hanya `backupRegionId` = stok ROSIT; keduanya kosong = di OPTR. Stok saat ini **0 unit** — perlu diisi.
- Belum dibuat: export dashboard PDF/gambar (digabung dengan pekerjaan PDF), "kasus tertahan lama" (menunggu senior, terkait SLA), notifikasi, PDF per kasus, export Excel.

### Revisi 13 Des 2026 (hanya Advanced) — sudah commit & deploy ke Vercel; database asli sudah dimigrasi
- **Role `KTU`** (Kepala Tata Usaha, satu per estate, `Estate.ktuId`): hanya mendaftarkan GPS baru (dipakai pemanen / backup estate), langsung aktif. Akun `ktu.[estate]@demo.local` lewat `npm run db:ktu` (`prisma/add-ktu.ts`, aditif). OPTR tetap bisa mendaftarkan.
- **Berita Acara**: wajib unggah file bertanda tangan manager (PDF/Word, maks 5 MB); foto kerusakan opsional.
- **Verifikasi ROSIT**: wajib "Bukti GPS" dan "Surat terima" sebelum Kirim ke OPTR.
- **Isi ulang backup**: checklist unit stok ROSIT (No, Region, Estate, IMEI), tanpa nomor surat jalan; kartu "Stok ROSIT (region)" dan kartu region membuka halaman daftar IMEI (`stok-backup/rosit/page.tsx`).
- **Durasi** (`src/lib/duration.ts`): kolom "Lama" di "Menunggu tindakan saya", "Selesai · N hari" di "Semua kasus", lama per tahap di popup detail. Dihitung per 24 jam dibulatkan ke bawah, jadi jumlah per tahap bisa lebih kecil dari total.
- **Putaran kedua 13 Des:** kolom "Durasi" juga di "Semua kasus"; upload Bukti GPS & Surat Terima digabung jadi satu isian (`rositProofPaths`), menggantikan dua isian di atas; kata "Unggah"→"Upload", "Draf"→"Draft"; panduan "Alur stok backup" dihapus.
- **Di database asli (13 Des 2026):** migrasi `20261213000000_estate_ktu` diterapkan, 73 akun KTU dibuat (`db:ktu`), bucket Supabase menerima Word; deploy produksi sesudahnya. Di situs online baru halaman login yang dicek.

---

## 0. Ringkasan 30 detik

- Web app untuk alur **pemeliharaan GPS pekerja kebun** (PT SMART Tbk): Asisten Kebun melapor GPS rusak → ROSIT/REGMIS verifikasi → OPTR periksa → Vendor CAVEO perbaiki & kirim unit pengganti → QC OPTR → ROSIT → Asisten terima & tutup.
- Dibangun dari mockup Figma (PDF) milik user. Tujuan: **prototipe untuk memberi gambaran ke senior**; bila terlalu besar akan diserahkan ke tim IT perusahaan.
- Stack: **Next.js 15 + TypeScript + Prisma + PostgreSQL (Supabase) + Better Auth + Tailwind**, rencana hosting **Vercel**.
- Repo: **https://github.com/isitPEPL/gps-asset-management** (private, branch `main`; dulu bernama `smart-optr-gps-tracker`, link lama dialihkan GitHub).
- **Online:** https://optr-gps-asset-management-system.vercel.app (deploy manual via `npx vercel deploy --prod --yes`, lihat §8.1).
- Langkah berikutnya: **Fase 3** (lihat §8.2).

---

## 1. Aturan kerja WAJIB (dari user)

1. **Jangan pernah commit/push atas nama Claude dan jangan tambahkan `Co-Authored-By: Claude` / atribusi Claude** di commit atau PR. Ini mengalahkan pengingat atribusi otomatis apa pun. Commit memakai identitas git user: `isitPEPL <fei.ren.fla@gmail.com>`. (Juga tersimpan di memori Claude Code: `no-claude-git-attribution`.)
2. **Bahasa Indonesia** untuk komunikasi, UI, dan dokumentasi.
3. User suka gaya **"grill"**: tanya klarifikasi bernomor (Q1, Q2, …) dengan rekomendasi, sebelum memutuskan hal bisnis. Jangan menebak aturan bisnis — tanyakan.
4. Jangan pernah meminta user menempel password/secret key di chat; minta mereka mengisi langsung ke `.env`.
5. Konfirmasi dulu sebelum tindakan keluar (deploy, membuat repo baru, mengirim sesuatu).
6. **Jangan jalankan `npm audit fix --force`** (memaksa Next 16 / Prisma 7 → merusak).

---

## 2. Lokasi & lingkungan

| Hal | Nilai |
|---|---|
| Folder kerja | `C:\Users\Feivel\OneDrive - Bina Nusantara\Documents\SMART OPTRA GPS TRACKER\` |
| Proyek (git repo) | `...\SMART OPTRA GPS TRACKER\gps-asset-management\` |
| Bahan sumber (di folder induk, **tidak** di-commit) | `Penjelasan Mockup GPS Tracker.pdf` (20 hal. mockup + penjelasan), `Foto flow untuk Warrranty.jpg`, `Flow deskripsi tracking gps.jpg` |
| OS | Windows 11, shell PowerShell/cmd; Git Bash tersedia |
| Node | **22.11.0** (penting: lihat catatan Tailwind §10) |
| GitHub CLI | terinstal via winget, login sebagai `isitPEPL`. Di Git Bash perlu `export PATH="$PATH:/c/Program Files/GitHub CLI"` |
| Docker | tidak ada |
| Preview lokal (Claude desktop) | `...\SMART OPTRA GPS TRACKER\.claude\launch.json` → konfigurasi `web` = `npm --prefix gps-asset-management run dev`, port 3000 |
| Folder ada di **OneDrive** | sinkronisasi `node_modules` bisa lambat; belum jadi masalah |

### Supabase (database + storage)
| Hal | Nilai |
|---|---|
| Project ref | `pvlcjxygsnfqytcftdir` |
| Region | **ap-south-1 (Mumbai)** — bukan Singapore (user membuatnya di Mumbai; diputuskan tetap dipakai) |
| Pooler host | `aws-0-ap-south-1.pooler.supabase.com` (port 6543 transaction → `DATABASE_URL`, port 5432 session → `DIRECT_URL`) |
| Username DB | `postgres.pvlcjxygsnfqytcftdir` |
| Storage bucket | `lampiran` (privat, maks 5 MB, JPG/PNG/PDF) — sudah dibuat |
| Free tier | **di-pause setelah 7 hari tanpa aktivitas** → rencana cron anti-pause (§8.1) |
| Latensi dari laptop user | ±365 ms per query (karena Mumbai). Karena itu Vercel diset region `bom1` (Mumbai) di `vercel.json` |

### File `.env` (ada di laptop user, **TIDAK** di git)
Variabel (lihat `.env.example`): `DATABASE_URL` (…:6543/postgres?pgbouncer=true&connection_limit=5), `DIRECT_URL` (…:5432/postgres), `BETTER_AUTH_SECRET` (sudah digenerate), `BETTER_AUTH_URL` (`http://localhost:3000` lokal), `SUPABASE_URL` (`https://pvlcjxygsnfqytcftdir.supabase.co`), `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_…`, diisi user), `STORAGE_BUCKET=lampiran`, `NEXT_PUBLIC_DEMO_MODE=true`, `DEMO_PASSWORD=demo12345`, `SEED_PASSWORD=demo12345`.
> Riwayat: password DB pertama sempat terkirim di chat → user sudah me-reset. Password saat ini hanya ada di `.env`.

---

## 3. Cara menjalankan

```cmd
cd /d "C:\Users\Feivel\OneDrive - Bina Nusantara\Documents\SMART OPTRA GPS TRACKER\gps-asset-management"
npm install
npm run dev            :: http://localhost:3000
```

| Perintah | Fungsi |
|---|---|
| `npm run dev` | server development |
| `npm run build` / `npm start` | build & jalankan versi produksi |
| `npm run typecheck` / `npm run lint` | cek TypeScript / ESLint |
| `npm run db:migrate` | buat & jalankan migrasi baru (dev) |
| `npm run db:deploy` | jalankan migrasi ke DB (produksi) |
| `npm run db:seed` / `npm run db:import` | **hapus semua data** lalu impor data asli dari `../db_gps_ssh.csv` (±1,5 menit). Tambah `-- --dry-run` di `npx tsx prisma/import-ssh.ts ../db_gps_ssh.csv --dry-run` untuk ringkasan saja |
| `npm run db:seed:dummy` | hapus semua data lalu isi data dummy lama (tidak dipakai lagi) |
| `npm run db:studio` | lihat/edit tabel di browser |

**Akun** (semua password `demo12345`, dibuat oleh import data asli): `optr@demo.local`, `vendor@demo.local`, `asisten.[kode estate]@demo.local` (73 akun, mis. `asisten.smse@`), `rosit.[region tanpa spasi]@demo.local` (17 akun, mis. `rosit.sumsel1@`, `rosit.kalteng5@`).
Tombol **"Tampilan peran (demo)"** memakai `asisten.smse@` dan `rosit.sumsel1@` (fallback: akun pertama dengan role tsb).

---

## 4. Keputusan bisnis (ringkas — detail di `docs/keputusan.md`)

**Role & wilayah**
- 4 role: `ASISTEN_KEBUN`, `ROSIT` (label jabatan ROSIT atau **REGMIS**, hak sama), `OPTR`, `VENDOR`.
- 1 estate = tepat 1 Asisten Kebun. 1 region = tepat 1 ROSIT/REGMIS; 1 ROSIT boleh banyak region.
- Vendor hanya **CAVEO** (tetap disimpan sebagai baris data). Mandor, pemanen, Tim Operasional **bukan** pengguna.
- Nama mengikuti mockup ("Asisten Kebun", "OPTR"), bukan "Asisten Divisi"/"OPTRA" dari foto flow.

**Alur kasus** (state machine di `src/lib/workflow.ts`)
```
PENGECEKAN_AWAL ─Masalah teratasi→ SELESAI_DI_ESTATE
      │ Berita Acara → Kirim ke ROSIT
VERIFIKASI_ROSIT ─Kirim ke kebun→ PENERIMAAN ─Close→ SELESAI
      │ Kirim ke OPTR
PEMERIKSAAN_OPTR ─Balikkan ke ROSIT→ VERIFIKASI_ROSIT
      │ Kirim ke Vendor
PERBAIKAN_VENDOR → QC_OPTR ─Tidak lolos→ PERBAIKAN_VENDOR
                    │ Lolos
              ROSIT_PASCA_QC ─Tidak lolos→ QC_OPTR
                    │ Lolos → PENERIMAAN
```
- Isian tahap terkunci setelah dikirim; tercatat di `CaseStep` + `ActivityLog`. Tombol "Lanjutkan" hanya untuk role pemegang tahap.
- **SLA tidak dibuat** (keputusan senior). Notifikasi hanya dalam aplikasi (Fase 3).

**Garansi**
- Garansi 1 tahun sejak `warrantyStart` (tanggal beli/penggantian). Perbaikan tidak memperpanjang garansi.
- Saran otomatis (vendor tetap memutuskan): Human Error → NO_WARRANTY; Device Error + masih garansi → COVER; Device Error + habis → VOID.
- Void/No Warranty: vendor langsung kerjakan & catat biaya (tanpa persetujuan OPTR — *default*), dibebankan ke **estate pengguna terakhir**.

**GPS Kembali & GPS Beredar = dua kasus berbeda** (revisi 10 Nov, mengikuti foto flow warranty — tabel lengkap di `docs/keputusan.md`)
- Vendor memilih hasil per kasus (`Case.outcome`, *default — senior belum memastikan siapa yang memilih*):
  - `KEMBALI`: unit yang sama diperbaiki dan kembali; biaya Void → estate **pemilik**.
  - `BEREDAR`: unit dari **stok region yang sama** (IMEI diketik manual, divalidasi: harus BACKUP di region kasus dan tidak dipinjam ROSIT); garansi melekat ke unit; biaya → estate **pengguna terakhir**.
  - `BARU`: unit baru (IMEI belum terdaftar), garansi baru 1 tahun; biaya → estate kasus.
- `BEREDAR`/`BARU`: unit ikut QC→ROSIT→Asisten, No. aset dan kepemilikan pindah ke unit itu; IMEI lama → `DIGANTI_MENUNGGU`, lalu OPTR memilih **Masuk stok** (kode BCK baru) / **Afkir** / **Hilang**.
- **Stok backup** (halaman Stok Backup) mengikuti flow senior (Q65–Q72): backup estate dipakai langsung & permanen; GPS rusak yang sudah diganti berakhir di stok ROSIT (aksi `TO_STOCK`), bukan kembali ke estate. Model pinjaman lama (`BackupLoan`) hanya untuk data lama ("Catat kembali"). Vendor tidak memakai halaman Stok Backup.
- GPS hanya berpindah dalam region yang sama. Garansi melekat ke IMEI.

**Lain-lain (default, menunggu senior)**: nomor kasus `GPS-{tahun}-{urut 3 digit}`; master data via seed + OPTR punya Kelola User & Import CSV.

---

## 5. Arsitektur kode

```
prisma/schema.prisma        15 tabel (lihat docs/database.md). previewFeatures relationJoins.
prisma/import-ssh.ts        IMPOR DATA ASLI dari db_gps_ssh.csv (Q47–Q52): akun placeholder, PSM/region/estate/divisi,
                            3.419 GPS, 408 kasus impor, riwayat. Nama pemanen disamarkan.
prisma/seed.ts              (lama) data dummy: 3 region, 5 estate, 100 GPS + 10 backup, 9 akun, 10 kasus contoh
                            (kasus dijalankan lewat TRANSITIONS agar konsisten; ada unit pengganti & pinjaman backup).
prisma/migrations/          3 migrasi: init, case_outcome (Case.outcome), real_data_fields (Region.psm, Device.division, Device.ownership, Case.isImported).
src/lib/
  workflow.ts               STATE MACHINE: STAGES, STAGE_OWNER, TRANSITIONS, nextStage(). Sumber kebenaran alur.
  checklists.ts             Item checklist per tahap (dari mockup) + jenis/kategori kerusakan.
  stage-forms.ts            Validasi zod 4 per tahap (validateStep) + batas ukuran payload.
  case-service.ts           startCase, saveDraft, submitStep (semua efek samping dalam 1 transaksi:
                            status device, penggantian IMEI, auto-return backup saat CLOSE, log, lampiran).
  case-queries.ts           listCases, caseStats (1 groupBy), filterOptions, OWNED_STAGES.
  device-service.ts         createDevice, importDevices (CSV), decideReplacedDevice, addBackupUnit, moveBackup, swapBackup(Tx), toRositStockTx, receiveVendorStock, sendStockToRosit, returnBackup (data lama).
  device-queries.ts         listDevices, getDeviceDetail, backupOverview (kasus butuh backup).
  user-service.ts           listUsers, createUser (validasi 1 estate/1 asisten, 1 region/1 ROSIT), resetPassword.
  session.ts                getCurrentUser, requireUser, caseScope/deviceScope (cakupan data per role).
  auth.ts                   Better Auth (email+password, signup dimatikan, cookieCache 5 menit, nextCookies).
  storage.ts                Supabase Storage (signed upload URL → upload langsung dari browser; signed view URL).
  warranty.ts, roles.ts, demo.ts, format.ts, db.ts
src/app/
  login/                    Halaman login (+ daftar akun demo jika DEMO_MODE).
  auth-actions.ts           login, logout, switchRoleAction (demo).
  (app)/layout.tsx          Sidebar + header + role switcher.
  (app)/page.tsx            Dashboard per role (Asisten / ROSIT / OPTR / Vendor).
  (app)/kasus/              Daftar kasus, baru (IMEI), [id] detail, [id]/tahap form tahap aktif, actions.ts.
  (app)/database-gps/       Database GPS + riwayat + tambah/import (OPTR) + keputusan IMEI lama.
  (app)/stok-backup/        Stok Backup (flow senior Q65–Q72): page.tsx + backup-inventory.tsx — stok per estate & stok ROSIT
                            per region, isi ulang backup estate, terima stok vendor & kirim ke ROSIT (OPTR), "Catat kembali"
                            hanya untuk pinjaman lama (BackupLoan).
  (app)/pengguna/           Kelola User (OPTR).
  api/auth/[...all]/        Endpoint Better Auth.
  not-found.tsx             404 Bahasa Indonesia.
src/components/             ui.tsx (Button/Card/Badge/Input…), stage-form.tsx (form semua tahap + modal Berita Acara),
                            step-summary, case-table, case-filters, case-aside, file-uploader, modal, device-badges,
                            sidebar-nav, role-switcher, print-button.
src/middleware.ts           Redirect ke /login bila tak ada cookie sesi.
vercel.json                 regions: ["bom1"].
docs/keputusan.md           Semua keputusan desain + pertanyaan untuk senior.
docs/database.md            Skema, ERD (mermaid), 22 relasi, kamus data, peta UI→tabel.
docs/schema.sql             DDL lengkap (prisma migrate diff).
docs/queries.sql            14 contoh query JOIN per halaman — semua sudah diuji ke DB.
```

Pola penting:
- Semua aturan bisnis di server (`src/lib/*-service.ts`); server actions di `actions.ts` per route hanya membungkus + `revalidatePath`.
- Error bisnis memakai `WorkflowError` → ditampilkan sebagai toast.
- Data isian tahap disimpan sebagai JSON (`CaseStep.checklist`, `CaseStep.data`) → menambah item checklist tidak perlu migrasi.
- Upload: browser kompres foto (≤1 MB) → `requestUploadAction` → PUT ke signed URL → path dikirim saat submit; server memvalidasi prefix `cases/{caseId}/`.

---

## 6. Yang SUDAH dibuat

### Fase 1 (selesai, diuji end-to-end)
- Login sungguhan + 4 role + cakupan data per role; mode demo ganti role.
- Dashboard per role (mockup hal. 1–4) + banner "N kasus menunggu tindakan Anda".
- Buat Laporan: cek IMEI (harus milik estate asisten) → Pengecekan Awal (checklist) → "Masalah teratasi" atau popup **Berita Acara** (simpan draf / kirim ROSIT, foto wajib).
- Form semua tahap (mockup hal. 6–12): checklist berwarna, catatan, lampiran, simpan draf, ringkasan tahap sebelumnya, ringkasan garansi (sisa hari), saran warranty, biaya Void/No Warranty.
- Daftar Kasus (cari, filter estate/tahap/garansi/region, "Menunggu tindakan saya", paginasi).
- Detail Kasus: info, timeline progres, hasil per tahap (dengan thumbnail foto), log aktivitas, panel "Tindakan peran aktif", tombol Print (window.print).
- Upload foto ke Supabase Storage (privat).

### Fase 2 (selesai, diuji)
- **Stok Backup** (mockup hal. 17–18): kartu stok, kolom Region, "Kasus yang butuh backup", popup Kirim GPS + toast sukses, Catat kembali, auto-return saat kasus ditutup. *(Model pinjaman ini sudah diganti di Advanced: Q60–Q61 pada 2 Des, lalu flow senior Q65–Q72 pada 3 Des — lihat bagian "Versi Advanced". Versi Simple masih memakai model pinjaman ini.)*
- **Database GPS** (hal. 13): cari/filter, jumlah per status, sisa garansi, penanda "(beredar)", panel riwayat perangkat di bawah IMEI terpilih, tautan IMEI pengganti/digantikan.
- **Keputusan IMEI lama** (OPTR): stok / afkir / hilang.
- **Hasil perbaikan vendor 3 pilihan** (GPS Kembali / GPS Beredar dari stok region / unit baru) dengan validasi IMEI dan pembebanan biaya per hasil (revisi 10 Nov, migrasi `case_outcome`).
- **Database GPS UX**: klik baris untuk memilih, indikator Memuat, scroll otomatis ke riwayat, label "Dipilih ↓", tombol Kembali ke daftar / Tutup.
- **Tambah perangkat & Import CSV** (OPTR; template bisa diunduh; error per baris).
- **Kelola User** (OPTR): tambah akun, reset password.

### Lainnya
- Dokumentasi database lengkap (`docs/database.md`, `schema.sql`, `queries.sql`).
- Tambal keamanan (7 Nov): Next 15.5.29, better-auth 1.7.18, zod 4.6.7, Prisma 6.19.3, override `postcss` 8.5.32 → audit 15→9 temuan, **0 critical**.
- Optimasi: relationJoins, cookieCache sesi, groupBy untuk statistik, connection_limit=5.

### Cara pengujian yang dipakai (untuk diulang)
- Jalankan preview `web`, set viewport 1280×900, isi form lewat `javascript_tool`.
- **Tunggu hidrasi React (±2–5 detik) sebelum mengklik**, kalau tidak klik diabaikan.
- Override `window.confirm = () => true` sebelum klik tombol kirim.
- Upload diuji dengan File dari `<canvas>` lewat `DataTransfer` ke input file.
- Login cepat via `fetch('/api/auth/sign-in/email', {method:'POST', body: JSON {email,password}})`.
- ⚠️ **Jangan `db:seed` di database `.env`** (berisi data asli). Uji dengan PostgreSQL lokal sementara: `initdb` (C:\Program Files\PostgreSQL\18\bin) di folder temp port 55432, set `DATABASE_URL`+`DIRECT_URL` ke sana, `npx prisma migrate deploy`, `npm run db:seed:dummy`, `npm run db:ktu`; Supabase Storage diganti server tiruan lewat `SUPABASE_URL` (jangan menulis ke bucket asli).

---

### Data asli (29 Nov 2026)
- Data dummy **diganti** data asli `db_gps_ssh.csv` (di folder induk, **tidak di-commit**): 17 region / 6 PSM, 73 estate, 84 divisi, 3.419 GPS (Aktif 3.224 · Repair 106 · Afkir 76 · Hilang 13), 408 kasus impor (302 selesai, 106 aktif), 92 akun placeholder.
- **Nama pemanen disamarkan** (`Pemanen SMSE-0006`); diverifikasi tidak ada nama asli di DB.
- Fitur baru: kolom Divisi/Pemanen/Kepemilikan + filter PSM + cari divisi/pemanen di Database GPS, badge Afkir, **Edit perangkat** (OPTR: No. aset, divisi, tgl install, tgl beli/garansi), **Edit user** (nama/email), label "Data impor" + kronologi di Detail Kasus, timeline menandai tahap sebelum tahap aktif sebagai selesai.
- Perbaikan: Vendor kini melihat kasus impor (cakupan vendor = step SEND_TO_VENDOR **atau** tahap Vendor/QC/ROSIT pasca-QC **atau** kasus impor yang punya log vendor).
- Diuji: dashboard 3 role dengan data asli, riwayat perangkat impor, Vendor melanjutkan kasus impor → QC OPTR.

### Permintaan senior (2 Des 2026)
- **"Lihat detail"** di semua tabel kasus → **popup Detail Laporan** (mockup hal. 15): status, info, timeline, tombol *Lanjut Laporan* (→ halaman Detail Kasus) & *Kerjakan [tahap]* bila role pemegang tahap. Komponen: `src/components/case-detail-popup.tsx`, data dari `getCaseSummaryAction`.
- **"Lihat riwayat"** di Database GPS → **popup Riwayat perangkat** (panel di bawah tabel dihapus). Edit perangkat & keputusan IMEI lama terbuka di atas popup dan memuat ulang isinya. `?imei=` di URL membuka popup otomatis. Komponen: `database-gps/device-selection.tsx`, data dari `getDeviceHistoryAction`.
- `Modal` kini dirender lewat portal ke `<body>` (tidak mewarisi gaya tabel), bisa ditutup dengan ×, klik latar, atau Esc.
- **Warna merek PT SMART Tbk** (diambil dari smart-tbk.com): merah utama `#A80A0F`, merah logo `#D63937`/`#ED1C24`, abu `#404041`. Didefinisikan sebagai `brand-*` dan `ink-*` di `src/app/globals.css`; semua `blue-*` diganti `brand-*`; badge informasi (tahap) memakai abu `ink-*` agar tidak terbaca sebagai error. Garis merah di atas header/popup/login, "PT SMART Tbk" di sidebar & login.
- ⚠️ **Data online sudah mulai dipakai** (ada kasus baru GPS-2026-270 dibuat 30 Nov setelah impor) → **jangan jalankan `npm run db:import`/`db:seed` lagi** tanpa persetujuan user.

## 7. Status git

- Branch `main` (Advanced), semua sudah di-push ke `isitPEPL/gps-asset-management`. Commit fitur terakhir: `746d300` (stok backup flow senior); commit setelahnya hanya dokumentasi. Cek terbaru dengan `git log --oneline -5`.
- Branch `simple` (Simple, dibekukan) di worktree `../optr-simple`; tag `v1-simple` = titik beku asli.
- Riwayat `main`: init → Fase 1 → perbaikan Tailwind/performa → Fase 2 → dokumentasi DB → tambal keamanan → handoff → GPS Kembali/Beredar → deploy Vercel + cron → data asli GPS SSH → popup Detail Laporan/Riwayat + warna merek → trustedOrigins domain baru → Divisi/Asisten Divisi → Advanced (sidebar, dashboard grafik) → stok backup per estate (Q60–Q64) → stok backup flow senior (Q65–Q72).
- `.env` di-ignore; `.env.example` di-commit.

---

## 8. Yang AKAN dibuat (belum dikerjakan)

### 8.1 Deploy ke Vercel — ✅ SELESAI (10 Nov 2026)
- **URL produksi: https://optr-gps-asset-management-system.vercel.app** (link lama smart-optr-gps-tracker.vercel.app dialihkan; Vercel akun `isitpepl`, team/scope `pepl4`, paket Hobby, region fungsi `bom1`).
- Diuji di produksi: login, dashboard 4 role, ganti role demo (~1 dtk), buat laporan + upload foto + kirim ke ROSIT (halaman ~1,3 dtk), endpoint cron (401 tanpa kunci, OK dengan kunci).
- Env production (11): `DATABASE_URL` (connection_limit=1), `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (diisi `https://smart-optr-gps-tracker.vercel.app` saat deploy 10 Nov; **belum diverifikasi** apakah sudah diganti ke domain baru — login di domain baru tetap jalan karena `trustedOrigins` juga memakai `VERCEL_PROJECT_PRODUCTION_URL`, lihat bagian "Dua versi"), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_BUCKET`, `NEXT_PUBLIC_DEMO_MODE=true`, `DEMO_PASSWORD`, `SEED_PASSWORD`, `CRON_SECRET`. Diunggah dari `.env` lewat CLI (nilai tidak pernah ditulis di chat).
- **Cron anti-pause** aktif: `vercel.json` → `/api/cron/keepalive` setiap hari 03:00 UTC (10:00 WIB), dilindungi `CRON_SECRET`.
- **Git belum tersambung ke Vercel** (Vercel GitHub App belum diberi akses ke repo private) → push ke GitHub **tidak** otomatis deploy. Cara deploy sekarang, dari folder proyek:
  ```cmd
  npx vercel deploy --prod --yes
  ```
  Opsional (dilakukan user): Vercel dashboard → project → Settings → Git → Connect Git Repository → izinkan Vercel GitHub App mengakses `isitPEPL/gps-asset-management`; setelah itu setiap push ke `main` otomatis deploy.
- Ubah env: `npx vercel env add NAMA production` (lalu deploy ulang). Lihat daftar: `npx vercel env ls production`.
- Migrasi DB baru: jalankan `npm run db:deploy` dari laptop (DB produksi = DB Supabase yang sama dengan lokal).
- ⚠️ Lokal dan produksi **memakai database yang sama** → `npm run db:seed` di laptop juga mereset data di situs online.
- Vercel Hobby **non-komersial** — cukup untuk demo; untuk operasional resmi pindah ke Pro atau server perusahaan.

### 8.2 Fase 3
Sudah selesai di Advanced (lihat bagian "Versi Advanced" & "Permintaan senior"):
- ✅ **Dashboard Monitoring** — dibuat sebagai dashboard grafik Advanced (recharts 3.11.2, berjalan di Node 22.11), dipakai **semua role** dengan cakupan wilayah masing-masing (bukan hanya OPTR & ROSIT seperti rencana awal). Tanpa widget SLA. *Catatan:* grafik **total biaya per estate** (`docs/queries.sql` q13–q14) belum ada di dashboard.
- ✅ **Popup "Detail Laporan"** (mockup hal. 15) — selesai 2 Des.

Belum dikerjakan:
- **PDF per kasus** (Download Laporan): info, timeline, hasil checklist tiap tahap, catatan, thumbnail foto — di halaman detail & halaman tahap (mockup hal. 9 "Print Laporan" / "Download Laporan").
- **Export Excel** untuk Daftar Kasus & Database GPS.
- **Notifikasi dalam aplikasi**: tabel `Notification` sudah ada tapi belum diisi/ditampilkan. Isi saat kasus pindah tahap (ke user pemegang tahap berikutnya sesuai wilayah) + ikon lonceng di header.
- **Export dashboard** PDF/gambar (digabung dengan pekerjaan PDF) dan **"kasus tertahan lama"** (menunggu senior, terkait SLA).

---

## 9. Pertanyaan terbuka untuk senior

Daftar lengkap (15 pertanyaan, prioritas di atas) ada di `docs/keputusan.md` → "Pertanyaan untuk senior". Paling penting:
1. **Siapa yang menentukan per kasus: GPS Kembali / GPS Beredar / Penggantian** (sekarang vendor).
2. Void / No Warranty perlu persetujuan biaya OPTR?
3. Dashboard Monitoring: siapa yang melihat, grafik apa?
4. Data asli (region, estate, user, IMEI) dalam Excel.

## 10. Masalah / keterbatasan yang diketahui

| # | Masalah | Dampak | Saran |
|---|---|---|---|
| 1 | Database di **Mumbai**; dari laptop ±365 ms/query, halaman dev 2–8 detik | Lambat saat dev lokal | Di Vercel `bom1` jauh lebih cepat. Opsional: buat project Supabase baru di Singapore + `sin1` |
| 2 | **Tailwind dikunci 4.1.14** | Tailwind 4.3 butuh Node ≥22.12 (`require(esm)` magic-string) → crash di Node 22.11 | Jangan upgrade Tailwind tanpa upgrade Node |
| 3 | Sisa 9 temuan `npm audit` (Prisma CLI `deepmerge-ts`/`effect`, ESLint `minimatch`) | Hanya alat dev, tidak jalan di produksi | Selesai bila naik Prisma 7 (major) — tugas tim IT |
| 4 | Warning `package.json#prisma` deprecated | Hanya warning | Pindah ke `prisma.config.ts` saat upgrade Prisma 7 |
| 5 | `npm run db:seed` **menghapus semua data** | Bahaya bila sudah ada data asli | Jangan jalankan di DB produksi setelah dipakai sungguhan |
| 6 | File di Storage tidak ikut terhapus saat seed/hapus kasus | Sisa file yatim (kecil) | Bersihkan manual di Supabase Storage bila perlu |
| 7 | Kelola User belum bisa **edit/hapus/nonaktifkan** user atau pindah estate; reset password pakai `window.prompt` | Fitur minimal | Tambah bila diminta senior |
| 8 | Belum ada **unit test** otomatis; pengujian manual di browser | Regresi tidak tertangkap otomatis | Kandidat: test untuk `workflow.ts`, `warranty.ts`, `stage-forms.ts` |
| 9 | Belum ada rate limit kustom / 2FA / reset password via email | Cukup untuk prototipe | Tim IT untuk produksi |
| 10 | Mode demo (`NEXT_PUBLIC_DEMO_MODE=true`) menampilkan akun & password demo di halaman login | Wajar untuk demo | Set `false` untuk pemakaian sungguhan |
| 11 | Layout mobile dasar (sidebar jadi menu horizontal) | Belum dioptimasi penuh | Cek bila asisten memakai HP di lapangan |
| 12 | Data asli: garansi semua perangkat kosong; Stok Backup kosong; kasus impor tidak punya checklist/foto/biaya | Saran warranty & grafik biaya belum bermakna | Minta tanggal beli per IMEI; tambahkan unit backup asli |
| 15 | `npm run db:seed` sekarang **mengimpor ulang data asli** (menghapus kasus yang dibuat di aplikasi) | Data kerja hilang bila dijalankan | Jangan jalankan setelah aplikasi dipakai; ⚠️ DB yang sama dipakai situs online |
| 16 | File CSV data perusahaan ada di folder induk (OneDrive) | Data sensitif | Jangan di-commit / dibagikan; `*.csv` sudah di `.gitignore` |
| 13 | Diagram ERD di chat sempat "putih di atas putih" | Hanya tampilan widget chat | Pakai `docs/database.md` (GitHub merender mermaid) |
| 14 | Proyek di folder **OneDrive** | `node_modules` ikut tersinkron, kadang lambat/lock file | Opsional pindah ke folder non-OneDrive |

---

## 11. Riwayat diskusi penting (agar tidak ditanyakan ulang)

- Hosting dipilih: Vercel (gratis) + Supabase (gratis); kode dibuat portable (Prisma, auth & storage tidak terkunci Supabase).
- ROSIT bisa banyak region (bukan satu). REGMIS = ROSIT dengan label berbeda.
- SLA dibatalkan oleh senior. Notifikasi in-app saja.
- Q28 GPS Kembali vs Beredar → awalnya dipilih Beredar saja; **10 Nov direvisi: keduanya dua kasus berbeda** (ikuti foto flow warranty). Q43 vendor memilih per kasus (default, belum pasti), Q44 IMEI stok divalidasi per region, Q45 backup ROSIT tetap, Q46 biaya unit baru → estate kasus.
- Vendor **tidak** memilih unit dari daftar stok (user menolak usulan itu) — input IMEI manual.
- Tenggat demo: sekitar 1 minggu sejak 6 Nov 2026, "secepatnya".
- User bertanya cara run dari cmd → sudah dijelaskan (§3).
- Dev server: jangan jalankan dua `npm run dev` dari folder yang sama (berbagi `.next` → error EPERM / 500). Bila rusak: hentikan server, hapus `.next`, jalankan ulang.
