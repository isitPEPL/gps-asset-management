# Skema Database — GPS Worker Tracker Maintenance

Database: **PostgreSQL** (Supabase), dikelola lewat Prisma.
- Sumber kebenaran skema: [`prisma/schema.prisma`](../prisma/schema.prisma)
- SQL `CREATE TABLE` lengkap (bisa dijalankan langsung): [`docs/schema.sql`](schema.sql)
- Contoh query relasi per halaman (sudah diuji ke database): [`docs/queries.sql`](queries.sql)

Total **15 tabel**, dikelompokkan menjadi 4 bagian:

| Kelompok | Tabel | Fungsi |
|---|---|---|
| Login (dikelola Better Auth) | `user`, `session`, `account`, `verification` | Akun, sesi login, password (hash) |
| Master data | `Region`, `Estate`, `Vendor` | Wilayah dan vendor |
| Perangkat | `Device`, `DeviceEvent`, `BackupLoan` | GPS per IMEI, riwayat, peminjaman backup |
| Kasus / laporan | `Case`, `CaseStep`, `ActivityLog`, `Attachment`, `Notification` | Alur laporan kerusakan dari estate sampai selesai |

---

## 1. Peta halaman UI → tabel

| Halaman (mockup) | Tabel yang dibaca | Tabel yang ditulis |
|---|---|---|
| Login | `user`, `account`, `session` | `session` |
| Dashboard per role (hal. 1–4) | `Case`, `Device`, `Estate`, `Region`, `user` | – |
| Buat Laporan → Pengecekan Awal (hal. 5) | `Device`, `Estate` | `Case`, `ActivityLog` |
| Berita Acara / form tiap tahap (hal. 6–12) | `Case`, `CaseStep`, `Device` | `CaseStep`, `Attachment`, `Case`, `Device`, `DeviceEvent`, `ActivityLog`, `BackupLoan` |
| Daftar Kasus (hal. 14) | `Case`, `Device`, `Estate`, `Region` | – |
| Detail Kasus / Detail Laporan (hal. 15–16) | `Case`, `CaseStep`, `ActivityLog`, `Attachment`, `user` | – |
| Database GPS per IMEI (hal. 13) | `Device`, `DeviceEvent`, `Estate`, `Region`, `Vendor`, `BackupLoan` | `Device`, `DeviceEvent` (tambah / import / keputusan OPTR) |
| Stok Backup (hal. 17–18) | `Device` (BACKUP), `BackupLoan`, `Estate`, `Case` | `BackupLoan`, `DeviceEvent`, `ActivityLog` |
| Kelola User | `user`, `Estate`, `Region`, `Vendor` | `user`, `account`, `Estate.asistenId`, `Region.rositId` |
| Dashboard Monitoring (hal. 19, Fase 3) | `Case`, `Device`, `Estate` | – |

---

## 2. ERD lengkap

```mermaid
erDiagram
  user ||--o{ Region : "ROSIT memegang"
  user |o--o| Estate : "Asisten memegang"
  Vendor ||--o{ user : "akun vendor"
  user ||--o{ session : login
  user ||--o{ account : kredensial
  Region ||--|{ Estate : berisi
  Estate ||--o{ Device : "pemilik"
  Estate ||--o{ Device : "pengguna"
  Region ||--o{ Device : "stok backup"
  Vendor ||--o{ Device : memasok
  Device |o--o| Device : "diganti oleh (replacesId)"
  Device ||--o{ DeviceEvent : riwayat
  Device ||--o{ BackupLoan : dipinjamkan
  Estate ||--o{ BackupLoan : menerima
  Device ||--o{ Case : "dilaporkan"
  Device |o--o{ Case : "unit pengganti"
  Estate ||--o{ Case : lokasi
  Region ||--o{ Case : region
  user ||--o{ Case : pelapor
  Case ||--o{ CaseStep : "isian per tahap"
  user ||--o{ CaseStep : pengisi
  Case ||--o{ ActivityLog : log
  user ||--o{ ActivityLog : pelaksana
  Case ||--o{ Attachment : lampiran
  CaseStep |o--o{ Attachment : "dilampirkan di"
  Case |o--o{ DeviceEvent : terkait
  Case |o--o{ BackupLoan : terkait
  Case |o--o{ Notification : terkait
  user ||--o{ Notification : penerima

  user {
    text id PK
    text name
    text email UK
    text role "ASISTEN_KEBUN | ROSIT | OPTR | VENDOR"
    text jabatan "ROSIT | REGMIS"
    text vendorId FK
  }
  Region {
    text id PK
    text code UK "JAMBI 1"
    text psm "kelompok PSM"
    text rositId FK
  }
  Estate {
    text id PK
    text code UK "SBNE"
    text regionId FK
    text asistenId FK,UK
  }
  Vendor {
    text id PK
    text name UK "CAVEO"
  }
  Device {
    text id PK
    text imei UK
    text assetNo UK
    DeviceKind kind
    DeviceStatus status
    text backupCode UK
    text backupRegionId FK
    text ownerEstateId FK
    text userEstateId FK
    text division "SMSE1"
    text ownership
    text vendorId FK
    timestamp installDate
    timestamp warrantyStart
    text replacesId FK,UK
  }
  DeviceEvent {
    text id PK
    text deviceId FK
    text caseId FK
    timestamp occurredAt
    text description
  }
  BackupLoan {
    text id PK
    text deviceId FK
    text estateId FK
    text caseId FK
    timestamp sentAt
    timestamp returnedAt
  }
  Case {
    text id PK
    text number UK
    CaseStage stage
    text deviceId FK
    text replacementDeviceId FK
    text estateId FK
    text regionId FK
    text reporterId FK
    WarrantyStatus warrantyStatus
    CaseOutcome outcome
    int repairCost
    text costEstateId
    timestamp closedAt
  }
  CaseStep {
    text id PK
    text caseId FK
    CaseStage stage
    text actorId FK
    jsonb checklist
    jsonb data
    text action
  }
  ActivityLog {
    text id PK
    text caseId FK
    text actorId FK
    CaseStage stage
    text description
  }
  Attachment {
    text id PK
    text caseId FK
    text stepId FK
    text path
  }
  Notification {
    text id PK
    text userId FK
    text caseId FK
    timestamp readAt
  }
```

---

## 3. Daftar relasi

Notasi: **1─N** = satu ke banyak, **1─1** = satu ke satu, **0..1** = boleh kosong.

| # | Dari | Ke | Kolom (FK) | Jenis | Arti bisnis |
|---|---|---|---|---|---|
| R1 | `Region` | `Estate` | `Estate.regionId` | 1─N | Satu region berisi banyak estate |
| R2 | `user` (ROSIT) | `Region` | `Region.rositId` | 1─N | Satu ROSIT/REGMIS bisa memegang banyak region; **satu region hanya satu ROSIT** |
| R3 | `user` (Asisten) | `Estate` | `Estate.asistenId` (UNIQUE) | 1─1 | Satu estate tepat satu Asisten Kebun |
| R4 | `Vendor` | `user` | `user.vendorId` | 1─N | Akun milik vendor (CAVEO) |
| R5 | `Estate` | `Device` | `Device.ownerEstateId` | 1─N | Estate pemilik GPS |
| R6 | `Estate` | `Device` | `Device.userEstateId` | 1─N | Estate yang sedang memakai GPS (model GPS Beredar) |
| R7 | `Region` | `Device` | `Device.backupRegionId` | 1─N | Unit backup milik stok region (ROSIT) |
| R8 | `Vendor` | `Device` | `Device.vendorId` | 1─N | Vendor pemasok |
| R9 | `Device` | `Device` | `Device.replacesId` (UNIQUE) | 0..1─0..1 | IMEI baru menggantikan IMEI lama (self-relation) |
| R10 | `Device` | `DeviceEvent` | `DeviceEvent.deviceId` | 1─N | Riwayat perangkat |
| R11 | `Device` | `BackupLoan` | `BackupLoan.deviceId` | 1─N | Riwayat peminjaman unit backup |
| R12 | `Estate` | `BackupLoan` | `BackupLoan.estateId` | 1─N | Estate penerima backup |
| R13 | `Device` | `Case` | `Case.deviceId` | 1─N | GPS yang dilaporkan rusak |
| R14 | `Device` | `Case` | `Case.replacementDeviceId` | 0..1─N | Unit pengganti dari vendor |
| R15 | `Estate` / `Region` | `Case` | `Case.estateId`, `Case.regionId` | 1─N | Lokasi kasus (regionId disimpan agar filter ROSIT cepat) |
| R16 | `user` | `Case` | `Case.reporterId` | 1─N | Pelapor (Asisten Kebun) |
| R17 | `Case` | `CaseStep` | `CaseStep.caseId` | 1─N | Isian tiap tahap; tahap bisa terisi berkali-kali bila bolak-balik (QC tidak lolos) |
| R18 | `user` | `CaseStep` | `CaseStep.actorId` | 1─N | Siapa yang mengisi tahap |
| R19 | `Case` | `ActivityLog` | `ActivityLog.caseId` | 1─N | Timeline / log aktivitas |
| R20 | `Case` / `CaseStep` | `Attachment` | `Attachment.caseId`, `Attachment.stepId` | 1─N | Foto & dokumen (file di Supabase Storage, DB hanya simpan `path`) |
| R21 | `Case` | `DeviceEvent`, `BackupLoan` | `caseId` | 0..1─N | Riwayat & peminjaman yang terkait kasus tertentu |
| R22 | `user` | `Notification` | `Notification.userId` | 1─N | Notifikasi dalam aplikasi (Fase 3) |

Aturan hapus (`ON DELETE`, sesuai [`schema.sql`](schema.sql)):
- **CASCADE** (ikut terhapus): `CaseStep`, `ActivityLog`, `Attachment`, `Notification` bila `Case` dihapus; `DeviceEvent` bila `Device` dihapus; `session`, `account`, `Notification` bila `user` dihapus.
- **RESTRICT** (tidak bisa dihapus selama masih dipakai): relasi wajib, mis. `Estate` yang masih punya `Case`, `Device` yang masih punya `Case` / `BackupLoan`, `user` yang pernah melapor atau mengisi tahap. Ini menjaga riwayat tidak hilang.
- **SET NULL** (kolom dikosongkan): relasi opsional, mis. `Estate.asistenId`, `Region.rositId`, `Device.userEstateId`, `Case.replacementDeviceId`, `DeviceEvent.caseId`.

---

## 4. Kamus data (kolom penting)

### `Case` — satu laporan kerusakan
| Kolom | Tipe | Keterangan |
|---|---|---|
| `number` | text, UNIQUE | `GPS-{tahun}-{urut 3 digit}`, mis. GPS-2026-014 |
| `year`, `seq` | int, UNIQUE bersama | Penomoran urut per tahun |
| `stage` | enum `CaseStage` | Posisi kasus **saat ini** (riwayat lengkap ada di `CaseStep` & `ActivityLog`) |
| `isDraft` / `draftData` | bool / jsonb | Berita acara disimpan sebagai draf, belum dikirim |
| `pemanen`, `damageType`, `chronology` | text | Isi Berita Acara |
| `damageCategory` | text | HUMAN_ERROR / DEVICE_ERROR / LAINNYA (diisi vendor) |
| `warrantyStatus` | enum | COVER / VOID / NO_WARRANTY (keputusan vendor) |
| `outcome` | enum `CaseOutcome` | KEMBALI / BEREDAR / BARU — hasil perbaikan vendor (GPS Kembali, GPS Beredar dari stok region, unit baru) |
| `repairCost`, `costEstateId` | int, text | Biaya Void/No Warranty & estate yang dibebankan (pemilik / pengguna terakhir / estate kasus, mengikuti `outcome`) |
| `closedAt` | timestamp | Terisi saat kasus ditutup |
| `isImported` | bool | Kasus diimpor dari data GPS SSH (tanpa checklist/foto; kronologi di `chronology`) |

### `CaseStep` — isian satu tahap
| Kolom | Tipe | Keterangan |
|---|---|---|
| `stage`, `action` | enum, text | Tahap yang diisi dan tombol yang ditekan (mis. `SEND_TO_OPTR`, `QC_FAIL`) |
| `checklist` | jsonb | `{ "charger": { "checked": true, "result": "Normal" }, ... }` — item dari `src/lib/checklists.ts` |
| `data` | jsonb | Field khusus tahap: kronologi, RCA, sparepart, IMEI pengganti, diterima oleh, dll. |
| `notes` | text | Catatan / temuan teknis |

### `Device` — satu GPS per IMEI
| Kolom | Tipe | Keterangan |
|---|---|---|
| `imei` | text, UNIQUE | 15 digit |
| `assetNo` | text, UNIQUE, boleh kosong | Pindah ke IMEI baru saat unit diganti vendor |
| `kind` | enum | OPERASIONAL / BACKUP |
| `status` | enum | AKTIF, REPAIR, BACKUP, HILANG, DIGANTI_MENUNGGU, AFKIR |
| `backupCode` | text, UNIQUE | BCK-ROS-xxx (khusus unit backup) |
| `warrantyStart` | timestamp | Tanggal beli/penggantian; garansi berakhir +1 tahun (kosong untuk data impor) |
| `division` | text | Divisi di estate, mis. SMSE1 (data GPS SSH) |
| `ownership` | text | Kepemilikan dari data sumber: Estate / Estate-New / Estate-Penggantian / Vendor-Pinjaman |

### `BackupLoan` — peminjaman backup ROSIT
`returnedAt IS NULL` berarti unit **sedang dipinjam**. Otomatis terisi saat Asisten menutup kasus terkait.

### Enum
| Enum | Nilai |
|---|---|
| `CaseStage` | PENGECEKAN_AWAL, VERIFIKASI_ROSIT, PEMERIKSAAN_OPTR, PERBAIKAN_VENDOR, QC_OPTR, ROSIT_PASCA_QC, PENERIMAAN, SELESAI, SELESAI_DI_ESTATE |
| `DeviceStatus` | AKTIF, REPAIR, BACKUP, HILANG, DIGANTI_MENUNGGU, AFKIR |
| `DeviceKind` | OPERASIONAL, BACKUP |
| `WarrantyStatus` | COVER, VOID, NO_WARRANTY |
| `CaseOutcome` | KEMBALI, BEREDAR, BARU |

---

## 5. Contoh query relasi

Semua ada di [`docs/queries.sql`](queries.sql) dan sudah diuji ke database demo:

| Query | Halaman | Relasi yang dipakai |
|---|---|---|
| q01 | Dashboard ROSIT (kartu ringkasan) | user → Region → Case |
| q02 | Daftar Kasus | Case → Device (asli & pengganti), Estate, Region, user |
| q03 | Banner "menunggu tindakan saya" | Case → Estate |
| q04 | Detail Kasus: hasil per tahap | Case → CaseStep → user, CaseStep → Attachment |
| q05 | Detail Kasus: log aktivitas | Case → ActivityLog → user |
| q06 | Database GPS (tabel + sisa garansi) | Device → Estate → Region, Device → Vendor, Device → Region (backup) |
| q07 | Database GPS: jumlah per status | Device |
| q08 | Riwayat perangkat | Device → DeviceEvent → Case |
| q09 | Rantai penggantian IMEI | Device → Device (self-join) |
| q10 | Stok Backup: inventaris | Device → Region, Device → BackupLoan → Estate, Case |
| q11 | Stok Backup: kasus butuh backup | Case → Estate, Device, `NOT EXISTS` BackupLoan |
| q12 | Wilayah per user / Kelola User | user → Estate, Region, Vendor |
| q13 | Biaya per estate (Fase 3) | Case → Estate (costEstateId) |
| q14 | Kasus per tahap & jenis (Fase 3) | Case (GROUP BY ROLLUP) |

Contoh (q02 — Daftar Kasus):

```sql
SELECT c.number, COALESCE(dr.imei, d.imei) AS imei_aktif, r.code AS region,
       e.code AS estate, rep.name AS pelapor, c.stage
FROM "Case" c
JOIN "Device"      d   ON d.id   = c."deviceId"
LEFT JOIN "Device" dr  ON dr.id  = c."replacementDeviceId"
JOIN "Estate"      e   ON e.id   = c."estateId"
JOIN "Region"      r   ON r.id   = c."regionId"
JOIN "user"        rep ON rep.id = c."reporterId"
ORDER BY c."updatedAt" DESC;
```

> Catatan: nama tabel `"Case"`, `"Device"`, dst. ditulis dengan tanda kutip karena PostgreSQL membedakan huruf besar-kecil, dan `case` adalah kata kunci SQL.
