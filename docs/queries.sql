-- =====================================================================
-- Contoh query relasi antar tabel, satu per halaman UI.
-- Bisa langsung dijalankan di Supabase → SQL Editor (PostgreSQL).
-- Nama tabel/kolom memakai tanda kutip karena dibuat oleh Prisma (camelCase).
-- Nilai contoh (email, IMEI, nomor kasus) diambil dari data demo seed.
-- =====================================================================


-- name: q01_dashboard_rosit_ringkasan
-- Halaman: Dashboard ROSIT (kartu Total / Aktif / Selesai / Diteruskan ke vendor)
-- Relasi: user (ROSIT) 1─N Region 1─N Case
SELECT
  COUNT(*)                                                                    AS total_laporan,
  COUNT(*) FILTER (WHERE c.stage NOT IN ('SELESAI', 'SELESAI_DI_ESTATE'))     AS kasus_aktif,
  COUNT(*) FILTER (WHERE c.stage IN ('SELESAI', 'SELESAI_DI_ESTATE'))         AS selesai,
  COUNT(*) FILTER (WHERE c.stage IN ('PERBAIKAN_VENDOR', 'QC_OPTR', 'ROSIT_PASCA_QC', 'PENERIMAAN')) AS diteruskan_ke_vendor
FROM "Case" c
JOIN "Region" r ON r.id = c."regionId"
JOIN "user"   u ON u.id = r."rositId"
WHERE u.email = 'rosit@demo.local';


-- name: q02_daftar_kasus
-- Halaman: Daftar Kasus / tabel di dashboard
-- Relasi: Case N─1 Device, Case N─1 Device (pengganti), Case N─1 Estate, Case N─1 Region, Case N─1 user (pelapor)
SELECT
  c.number                         AS kasus,
  COALESCE(dr.imei, d.imei)        AS imei_aktif,
  r.code                           AS region,
  e.code                           AS estate,
  rep.name                         AS pelapor,
  c."damageType"                   AS kerusakan,
  c."warrantyStatus"               AS garansi,
  c.stage                          AS tahap,
  c."reportedAt"                   AS dilaporkan
FROM "Case" c
JOIN "Device"      d   ON d.id   = c."deviceId"
LEFT JOIN "Device" dr  ON dr.id  = c."replacementDeviceId"
JOIN "Estate"      e   ON e.id   = c."estateId"
JOIN "Region"      r   ON r.id   = c."regionId"
JOIN "user"        rep ON rep.id = c."reporterId"
ORDER BY c."updatedAt" DESC
LIMIT 10;


-- name: q03_menunggu_tindakan_saya
-- Halaman: Banner "N kasus menunggu tindakan Anda" (contoh untuk OPTR)
-- Relasi: tahap yang dipegang role ditentukan aplikasi (src/lib/workflow.ts)
SELECT c.number, e.code AS estate, c.stage
FROM "Case" c
JOIN "Estate" e ON e.id = c."estateId"
WHERE c.stage IN ('PEMERIKSAAN_OPTR', 'QC_OPTR')
ORDER BY c."reportedAt";


-- name: q04_detail_kasus_isian_per_tahap
-- Halaman: Detail Kasus → "Hasil pemeriksaan per tahap" + jumlah lampiran
-- Relasi: Case 1─N CaseStep N─1 user (pengisi), CaseStep 1─N Attachment
SELECT
  s.stage,
  s.action,
  u.name                     AS diisi_oleh,
  u.role,
  s."submittedAt",
  s.notes,
  s.checklist,
  s.data,
  COUNT(a.id)                AS jumlah_lampiran
FROM "Case" c
JOIN "CaseStep"        s ON s."caseId" = c.id
JOIN "user"            u ON u.id       = s."actorId"
LEFT JOIN "Attachment" a ON a."stepId" = s.id
WHERE c.number = 'GPS-2026-007'
GROUP BY s.id, u.id
ORDER BY s."submittedAt";


-- name: q05_detail_kasus_log_aktivitas
-- Halaman: Detail Kasus → "Log aktivitas" / timeline
-- Relasi: Case 1─N ActivityLog N─1 user
SELECT l."createdAt", l.role, u.name AS pelaksana, u.jabatan, l.description
FROM "ActivityLog" l
JOIN "Case" c ON c.id = l."caseId"
JOIN "user" u ON u.id = l."actorId"
WHERE c.number = 'GPS-2026-007'
ORDER BY l."createdAt";


-- name: q06_database_gps_daftar
-- Halaman: Database GPS per IMEI (tabel) + sisa garansi
-- Relasi: Device N─1 Estate (pengguna), Estate N─1 Region, Device N─1 Vendor, Device N─1 Region (stok backup)
SELECT
  d.imei,
  COALESCE(d."assetNo", d."backupCode")                         AS no_aset,
  CASE WHEN d.kind = 'BACKUP' THEN 'Stok ' || br.code ELSE e.code END AS lokasi,
  COALESCE(r.code, br.code)                                     AS region,
  v.name                                                        AS vendor,
  d."installDate"::date                                         AS tgl_install,
  GREATEST(0, (d."warrantyStart" + INTERVAL '1 year')::date - CURRENT_DATE) AS sisa_garansi_hari,
  d.status
FROM "Device" d
LEFT JOIN "Estate" e  ON e.id  = d."userEstateId"
LEFT JOIN "Region" r  ON r.id  = e."regionId"
LEFT JOIN "Region" br ON br.id = d."backupRegionId"
LEFT JOIN "Vendor" v  ON v.id  = d."vendorId"
ORDER BY d.kind, d.imei
LIMIT 15;


-- name: q07_database_gps_jumlah_per_status
-- Halaman: Database GPS → badge Aktif / Repair / Backup / Hilang
SELECT status, COUNT(*) AS jumlah
FROM "Device"
GROUP BY status
ORDER BY status;


-- name: q08_riwayat_perangkat
-- Halaman: Database GPS → "Riwayat perangkat" untuk IMEI terpilih
-- Relasi: Device 1─N DeviceEvent N─1 Case (opsional)
SELECT ev."occurredAt", ev.description, c.number AS kasus
FROM "Device" d
JOIN "DeviceEvent" ev ON ev."deviceId" = d.id
LEFT JOIN "Case"   c  ON c.id = ev."caseId"
WHERE d.imei = '861234567890103'
ORDER BY ev."occurredAt" DESC;


-- name: q09_rantai_penggantian_imei
-- Halaman: Database GPS → "Menggantikan / Digantikan oleh IMEI"
-- Relasi: Device 1─0..1 Device (self-relation lewat kolom replacesId)
SELECT
  lama.imei        AS imei_lama,
  lama.status      AS status_imei_lama,
  baru.imei        AS imei_pengganti,
  baru."assetNo"   AS no_aset_sekarang,
  baru."warrantyStart"::date AS garansi_baru_mulai
FROM "Device" baru
JOIN "Device" lama ON lama.id = baru."replacesId"
ORDER BY baru."warrantyStart" DESC;


-- name: q10_stok_backup_inventaris
-- Halaman: Stok Backup → tabel inventaris (status Siap / Dipinjam)
-- Relasi: Device (BACKUP) N─1 Region, Device 1─N BackupLoan N─1 Estate, BackupLoan N─1 Case
SELECT
  d."backupCode",
  d.imei,
  r.code                                               AS region,
  CASE WHEN bl.id IS NULL THEN 'Siap di ROSIT' ELSE 'Dipinjam' END AS status,
  e.code                                               AS dipinjam_estate,
  c.number                                             AS kasus_terkait,
  bl."sentAt"::date                                    AS tgl_kirim
FROM "Device" d
JOIN "Region" r            ON r.id  = d."backupRegionId"
LEFT JOIN "BackupLoan" bl  ON bl."deviceId" = d.id AND bl."returnedAt" IS NULL
LEFT JOIN "Estate" e       ON e.id  = bl."estateId"
LEFT JOIN "Case"   c       ON c.id  = bl."caseId"
WHERE d.kind = 'BACKUP'
ORDER BY d."backupCode";


-- name: q11_kasus_butuh_backup
-- Halaman: Stok Backup → "Kasus yang butuh backup"
-- Unit sudah meninggalkan estate (di OPTR / vendor) dan belum ada pinjaman backup aktif.
SELECT c.number, e.code AS estate, d.imei, c.stage
FROM "Case" c
JOIN "Estate" e ON e.id = c."estateId"
JOIN "Device" d ON d.id = c."deviceId"
WHERE c.stage IN ('PEMERIKSAAN_OPTR', 'PERBAIKAN_VENDOR', 'QC_OPTR', 'ROSIT_PASCA_QC')
  AND NOT EXISTS (
    SELECT 1 FROM "BackupLoan" bl WHERE bl."caseId" = c.id AND bl."returnedAt" IS NULL
  )
ORDER BY c."reportedAt";


-- name: q12_wilayah_per_user
-- Halaman: Sidebar "WILAYAH" + Kelola User
-- Relasi: user 0..1─1 Estate (asisten), user 1─N Region (ROSIT), user N─1 Vendor
SELECT
  u.name,
  u.role,
  u.jabatan,
  ea.code                                    AS estate_asisten,
  STRING_AGG(r.code, ', ' ORDER BY r.code)   AS region_rosit,
  v.name                                     AS vendor
FROM "user" u
LEFT JOIN "Estate" ea ON ea."asistenId" = u.id
LEFT JOIN "Region" r  ON r."rositId"    = u.id
LEFT JOIN "Vendor" v  ON v.id           = u."vendorId"
GROUP BY u.id, ea.code, v.name
ORDER BY u.role, u.name;


-- name: q13_biaya_per_estate
-- Halaman: (Fase 3) Dashboard Monitoring → total biaya Void / No Warranty per estate
-- Relasi: Case.costEstateId → Estate (dibebankan ke estate pengguna terakhir)
SELECT e.code AS estate, c."warrantyStatus", COUNT(*) AS kasus, SUM(c."repairCost") AS total_biaya
FROM "Case" c
JOIN "Estate" e ON e.id = c."costEstateId"
WHERE c."warrantyStatus" IN ('VOID', 'NO_WARRANTY')
GROUP BY e.code, c."warrantyStatus"
ORDER BY total_biaya DESC;


-- name: q14_kasus_per_tahap_dan_jenis
-- Halaman: (Fase 3) Dashboard Monitoring → grafik Kasus per Tahap & Kerusakan per Jenis
SELECT c.stage, c."damageType", COUNT(*) AS jumlah
FROM "Case" c
WHERE c."isDraft" = false
GROUP BY ROLLUP (c.stage, c."damageType")
ORDER BY c.stage, c."damageType";
