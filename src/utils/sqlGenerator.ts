export const MYSQL_SCHEMA_SQL = `-- ====================================================================
-- SKEMA DATABASE PERSATUAN PERANGKAT DESA INDONESIA (PPDI) KAB. BANDUNG
-- Engine: MySQL 8.0+ / MariaDB 10.6+
-- Charset: utf8mb4_unicode_ci
-- ====================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. TABEL ref_kecamatan
CREATE TABLE IF NOT EXISTS \`ref_kecamatan\` (
  \`id_kecamatan\` VARCHAR(10) NOT NULL COMMENT 'Kode Wilayah Kemendagri e.g. 32.04.05',
  \`nama_kecamatan\` VARCHAR(100) NOT NULL,
  PRIMARY KEY (\`id_kecamatan\`),
  KEY \`idx_nama_kecamatan\` (\`nama_kecamatan\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. TABEL ref_desa
CREATE TABLE IF NOT EXISTS \`ref_desa\` (
  \`id_desa\` VARCHAR(20) NOT NULL COMMENT 'Kode Kemendagri e.g. 32.04.05.2001',
  \`id_kecamatan\` VARCHAR(10) NOT NULL,
  \`nama_desa\` VARCHAR(100) NOT NULL,
  \`alamat_kantor_desa\` TEXT NULL,
  PRIMARY KEY (\`id_desa\`),
  KEY \`idx_desa_kecamatan\` (\`id_kecamatan\`),
  KEY \`idx_nama_desa\` (\`nama_desa\`),
  CONSTRAINT \`fk_desa_kecamatan\` FOREIGN KEY (\`id_kecamatan\`) 
    REFERENCES \`ref_kecamatan\` (\`id_kecamatan\`) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. TABEL ref_jabatan
CREATE TABLE IF NOT EXISTS \`ref_jabatan\` (
  \`id_jabatan\` INT AUTO_INCREMENT NOT NULL,
  \`nama_jabatan\` VARCHAR(100) NOT NULL,
  \`kategori_jabatan\` ENUM('Sekretariat', 'Pelaksana Teknis', 'Pelaksana Kewilayahan', 'Kepala Desa') NOT NULL,
  PRIMARY KEY (\`id_jabatan\`),
  KEY \`idx_kategori_jabatan\` (\`kategori_jabatan\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. TABEL anggota (Data Induk Perangkat Desa)
CREATE TABLE IF NOT EXISTS \`anggota\` (
  \`id_anggota\` INT(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key Integer Auto Increment',
  \`nik\` VARCHAR(16) NOT NULL COMMENT '16 digit NIK KTP',
  \`nipd\` VARCHAR(30) NULL COMMENT 'Nomor Induk Perangkat Desa (28 digit)',
  \`nama_lengkap\` VARCHAR(150) NOT NULL,
  \`gelar_depan\` VARCHAR(30) NULL,
  \`gelar_belakang\` VARCHAR(50) NULL,
  \`tempat_lahir\` VARCHAR(100) NOT NULL,
  \`tanggal_lahir\` DATE NOT NULL COMMENT 'Dasar kalkulasi pensiun 60 tahun',
  \`jenis_kelamin\` ENUM('L', 'P') NOT NULL,
  \`agama\` VARCHAR(30) NOT NULL DEFAULT 'Islam',
  \`pendidikan_terakhir\` ENUM('SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'S1', 'S2', 'S3') NOT NULL,
  \`no_hp_wa\` VARCHAR(20) NOT NULL COMMENT 'Nomor WA aktif untuk notifikasi',
  \`email\` VARCHAR(100) NULL,
  \`foto\` VARCHAR(255) NULL,
  \`alamat_rumah\` TEXT NOT NULL,
  \`status_pernikahan\` ENUM('Kawin', 'Belum Kawin', 'Cerai Hidup', 'Cerai Mati') NOT NULL DEFAULT 'Kawin',
  \`kode_kecamatan\` VARCHAR(10) NULL COMMENT 'Kode Kecamatan e.g. 32.04.05 / 320405',
  \`nomor_urut\` INT NULL COMMENT 'Nomor urut independen per kecamatan',
  \`no_kta\` VARCHAR(50) NULL COMMENT 'Format: 32.04.[KodeKec 2-digit].[KodeDesa 4-digit].[NomorUrut 4-digit]',
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_anggota\`),
  UNIQUE KEY \`uq_anggota_nik\` (\`nik\`),
  UNIQUE KEY \`uq_anggota_no_kta\` (\`no_kta\`),
  KEY \`idx_anggota_kecamatan_urut\` (\`kode_kecamatan\`, \`nomor_urut\`),
  KEY \`idx_anggota_tgl_lahir\` (\`tanggal_lahir\`),
  KEY \`idx_anggota_nama\` (\`nama_lengkap\`),
  KEY \`idx_anggota_hp\` (\`no_hp_wa\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. TABEL riwayat_jabatan (Rekam Jejak Karir & SK)
CREATE TABLE IF NOT EXISTS \`riwayat_jabatan\` (
  \`id_riwayat\` INT(11) NOT NULL AUTO_INCREMENT,
  \`id_anggota\` INT(11) NOT NULL,
  \`id_desa\` VARCHAR(20) NOT NULL,
  \`id_jabatan\` INT NOT NULL,
  \`periode\` INT(11) NULL COMMENT 'Periodisasi Kepala Desa (1, 2, 3) wajib diisi bagi id_jabatan = 10; NULL untuk lainnya',
  \`no_sk_pengangkatan\` VARCHAR(100) NOT NULL,
  \`tgl_sk_pengangkatan\` DATE NOT NULL,
  \`tmt_jabatan\` DATE NOT NULL COMMENT 'Terhitung Mulai Tanggal',
  \`status_aktif\` ENUM('Aktif', 'Purna Tugas', 'Meninggal Dunia', 'Diberhentikan', 'Mutasi') NOT NULL DEFAULT 'Aktif',
  \`file_sk\` VARCHAR(255) NULL COMMENT 'Path / URL file PDF SK',
  \`keterangan\` TEXT NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_riwayat\`),
  KEY \`idx_riwayat_anggota\` (\`id_anggota\`),
  KEY \`idx_riwayat_desa\` (\`id_desa\`),
  KEY \`idx_riwayat_jabatan\` (\`id_jabatan\`),
  KEY \`idx_riwayat_status\` (\`status_aktif\`),
  CONSTRAINT \`fk_riwayat_anggota\` FOREIGN KEY (\`id_anggota\`) 
    REFERENCES \`anggota\` (\`id_anggota\`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT \`fk_riwayat_desa\` FOREIGN KEY (\`id_desa\`) 
    REFERENCES \`ref_desa\` (\`id_desa\`) ON UPDATE CASCADE,
  CONSTRAINT \`fk_riwayat_jabatan\` FOREIGN KEY (\`id_jabatan\`) 
    REFERENCES \`ref_jabatan\` (\`id_jabatan\`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. TABEL keanggotaan_ppdi (KTA & Organisasi)
CREATE TABLE IF NOT EXISTS \`keanggotaan_ppdi\` (
  \`id_ppdi\` INT(11) NOT NULL AUTO_INCREMENT,
  \`id_anggota\` INT(11) NOT NULL,
  \`no_kta\` VARCHAR(50) NOT NULL COMMENT 'Format: 32.04.[KodeKec].[KodeDesa].[NoUrut]',
  \`tgl_bergabung\` DATE NOT NULL,
  \`jabatan_pengurus\` VARCHAR(100) NOT NULL DEFAULT 'Anggota Biasa',
  \`status_kta\` ENUM('Aktif', 'Pending', 'Non-Aktif') NOT NULL DEFAULT 'Aktif',
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_ppdi\`),
  UNIQUE KEY \`uq_ppdi_no_kta\` (\`no_kta\`),
  UNIQUE KEY \`uq_ppdi_anggota\` (\`id_anggota\`),
  KEY \`idx_ppdi_status\` (\`status_kta\`),
  CONSTRAINT \`fk_ppdi_anggota\` FOREIGN KEY (\`id_anggota\`) 
    REFERENCES \`anggota\` (\`id_anggota\`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. TABEL iuran_anggota (Keuangan Transaksional)
CREATE TABLE IF NOT EXISTS \`iuran_anggota\` (
  \`id_iuran\` VARCHAR(36) NOT NULL,
  \`id_anggota\` INT(11) NOT NULL,
  \`tahun\` SMALLINT NOT NULL,
  \`bulan\` TINYINT NOT NULL COMMENT '1-12',
  \`jumlah\` DECIMAL(12,2) NOT NULL DEFAULT 35000.00,
  \`tgl_bayar\` DATETIME NOT NULL,
  \`bukti_trf\` VARCHAR(255) NULL,
  \`status_verifikasi\` ENUM('Pending', 'Lunas', 'Ditolak') NOT NULL DEFAULT 'Pending',
  \`catatan\` VARCHAR(255) NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_iuran\`),
  KEY \`idx_iuran_anggota\` (\`id_anggota\`),
  KEY \`idx_iuran_periode\` (\`tahun\`, \`bulan\`),
  KEY \`idx_iuran_status\` (\`status_verifikasi\`),
  CONSTRAINT \`fk_iuran_anggota\` FOREIGN KEY (\`id_anggota\`) 
    REFERENCES \`anggota\` (\`id_anggota\`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. TABEL roles (Tingkatan Hak Akses)
CREATE TABLE IF NOT EXISTS \`roles\` (
  \`id_role\` INT AUTO_INCREMENT NOT NULL,
  \`nama_role\` VARCHAR(50) NOT NULL,
  PRIMARY KEY (\`id_role\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. TABEL users (Akses Sistem & RBAC)
CREATE TABLE IF NOT EXISTS \`users\` (
  \`id_user\` INT AUTO_INCREMENT NOT NULL,
  \`username\` VARCHAR(50) NOT NULL,
  \`email\` VARCHAR(100) NOT NULL,
  \`nama\` VARCHAR(150) NULL,
  \`password\` VARCHAR(255) NOT NULL,
  \`id_role\` VARCHAR(50) NOT NULL DEFAULT 'Anggota',
  \`id_anggota\` INT(11) NULL,
  \`id_kecamatan_scope\` VARCHAR(20) NULL,
  \`id_kecamatan\` VARCHAR(10) NULL,
  \`id_desa\` VARCHAR(20) NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`update_at\` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_user\`),
  UNIQUE KEY \`uq_user_username\` (\`username\`),
  UNIQUE KEY \`uq_user_email\` (\`email\`),
  KEY \`idx_user_role\` (\`id_role\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. TABEL pendaftaran_perangkat_desa (Formulir Pendaftaran & Approval Online)
CREATE TABLE IF NOT EXISTS \`pendaftaran_perangkat_desa\` (
  \`id_pendaftaran\` INT AUTO_INCREMENT NOT NULL,
  \`nik\` VARCHAR(16) NOT NULL,
  \`nama_lengkap\` VARCHAR(150) NOT NULL,
  \`tempat_lahir\` VARCHAR(50) NOT NULL,
  \`tanggal_lahir\` DATE NOT NULL,
  \`jenis_kelamin\` ENUM('L', 'P') NOT NULL DEFAULT 'L',
  \`agama\` VARCHAR(20) DEFAULT 'Islam',
  \`pendidikan_terakhir\` VARCHAR(20) DEFAULT 'S1',
  \`no_hp_wa\` VARCHAR(20) NOT NULL,
  \`email\` VARCHAR(100) NULL,
  \`alamat_rumah\` TEXT NULL,
  \`foto\` LONGTEXT NULL,
  \`status_pernikahan\` VARCHAR(30) DEFAULT 'Kawin',
  \`id_kecamatan\` VARCHAR(20) NOT NULL,
  \`id_desa\` VARCHAR(20) NOT NULL,
  \`id_jabatan\` INT NOT NULL DEFAULT 1,
  \`no_sk_pengangkatan\` VARCHAR(100) NULL,
  \`tgl_sk_pengangkatan\` DATE NULL,
  \`tmt_jabatan\` DATE NULL,
  \`file_sk\` LONGTEXT NULL,
  \`status_approval\` ENUM('Menunggu', 'Disetujui', 'Ditolak') DEFAULT 'Menunggu',
  \`catatan_approval\` TEXT NULL,
  \`tgl_pendaftaran\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  \`tgl_approval\` DATETIME NULL,
  \`approved_by\` VARCHAR(50) NULL,
  PRIMARY KEY (\`id_pendaftaran\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. TABEL whatsapp_senders (Penyimpan Pengirim & Konfigurasi Gateway Fonnte)
CREATE TABLE IF NOT EXISTS \`whatsapp_senders\` (
  \`id_sender\` INT AUTO_INCREMENT NOT NULL,
  \`sender_label\` VARCHAR(100) NOT NULL DEFAULT 'Gateway Utama PPDI',
  \`sender_number\` VARCHAR(30) NOT NULL DEFAULT '' COMMENT 'Nomor WhatsApp device Fonnte',
  \`provider\` VARCHAR(30) NOT NULL DEFAULT 'fonnte',
  \`fonnte_token\` VARCHAR(255) NOT NULL DEFAULT '',
  \`webhook_url\` VARCHAR(500) NULL,
  \`webhook_secret\` VARCHAR(255) NULL,
  \`country_code\` VARCHAR(10) NOT NULL DEFAULT '62',
  \`is_enabled\` TINYINT(1) NOT NULL DEFAULT 0,
  \`auto_reply_enabled\` TINYINT(1) NOT NULL DEFAULT 1,
  \`is_default\` TINYINT(1) NOT NULL DEFAULT 1,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id_sender\`),
  KEY \`idx_wa_sender_number\` (\`sender_number\`),
  KEY \`idx_wa_sender_default\` (\`is_default\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. TABEL whatsapp_logs (Log Pengirim, Pesan Keluar/Masuk & Callback Webhook)
CREATE TABLE IF NOT EXISTS \`whatsapp_logs\` (
  \`id\` VARCHAR(64) NOT NULL,
  \`timestamp\` VARCHAR(40) NOT NULL,
  \`direction\` ENUM('outbound', 'inbound', 'status') NOT NULL DEFAULT 'outbound',
  \`provider\` VARCHAR(30) NOT NULL DEFAULT 'fonnte',
  \`sender_number\` VARCHAR(30) NULL COMMENT 'Nomor pengirim gateway',
  \`target_or_sender\` VARCHAR(50) NOT NULL COMMENT 'Nomor tujuan / pengirim masuk',
  \`sender_name\` VARCHAR(150) NULL,
  \`id_anggota\` INT(11) NULL,
  \`category\` VARCHAR(50) NULL,
  \`status\` VARCHAR(30) NOT NULL DEFAULT 'sent',
  \`message\` TEXT NOT NULL,
  \`fonnte_id\` VARCHAR(100) NULL,
  \`batch_id\` VARCHAR(64) NULL COMMENT 'ID batch pengiriman massal',
  \`raw_payload\` LONGTEXT NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_wa_logs_created\` (\`created_at\`),
  KEY \`idx_wa_logs_direction\` (\`direction\`),
  KEY \`idx_wa_logs_status\` (\`status\`),
  KEY \`idx_wa_logs_target\` (\`target_or_sender\`),
  KEY \`idx_wa_logs_fonnte_id\` (\`fonnte_id\`),
  KEY \`idx_wa_logs_batch_id\` (\`batch_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ====================================================================
-- VIEWS OPTIMASI & AGREGASI DATABASE (8 LIVE VIEWS)
-- ====================================================================

-- View 1: Data Anggota Aktif Lengkap dengan Teritorial
CREATE OR REPLACE VIEW \`v_anggota_aktif_kabupaten\` AS
SELECT 
    a.id_anggota,
    a.nik,
    a.nipd,
    CONCAT(IFNULL(CONCAT(a.gelar_depan, ' '), ''), a.nama_lengkap, IFNULL(CONCAT(', ', a.gelar_belakang), '')) AS nama_bergelar,
    a.nama_lengkap,
    a.tanggal_lahir,
    TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) AS usia,
    (60 - TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE())) AS sisa_tahun_pensiun,
    a.no_hp_wa,
    k.id_kecamatan,
    k.nama_kecamatan,
    d.id_desa,
    d.nama_desa,
    j.id_jabatan,
    j.nama_jabatan,
    j.kategori_jabatan,
    rj.no_sk_pengangkatan,
    rj.tmt_jabatan,
    kp.no_kta,
    kp.status_kta,
    kp.jabatan_pengurus
FROM anggota a
JOIN riwayat_jabatan rj ON a.id_anggota = rj.id_anggota AND rj.status_aktif = 'Aktif'
JOIN ref_desa d ON rj.id_desa = d.id_desa
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
JOIN ref_jabatan j ON rj.id_jabatan = j.id_jabatan
LEFT JOIN keanggotaan_ppdi kp ON a.id_anggota = kp.id_anggota;

-- View 2: Peringatan Dini Batas Purna Tugas (Usia 60 Tahun)
CREATE OR REPLACE VIEW \`v_purna_tugas_alert\` AS
SELECT 
    a.id_anggota,
    a.nik,
    a.nama_lengkap,
    a.no_hp_wa,
    a.tanggal_lahir,
    DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR) AS tanggal_purna_tugas,
    PERIOD_DIFF(EXTRACT(YEAR_MONTH FROM DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR)), EXTRACT(YEAR_MONTH FROM CURDATE())) AS sisa_bulan_pensiun,
    k.nama_kecamatan,
    d.nama_desa,
    j.nama_jabatan,
    CASE 
        WHEN DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR) <= CURDATE() THEN 'Sudah Purna Tugas'
        WHEN PERIOD_DIFF(EXTRACT(YEAR_MONTH FROM DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR)), EXTRACT(YEAR_MONTH FROM CURDATE())) <= 6 THEN 'Kritis (<6 Bulan)'
        WHEN PERIOD_DIFF(EXTRACT(YEAR_MONTH FROM DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR)), EXTRACT(YEAR_MONTH FROM CURDATE())) <= 12 THEN 'Siaga (<1 Tahun)'
        WHEN PERIOD_DIFF(EXTRACT(YEAR_MONTH FROM DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR)), EXTRACT(YEAR_MONTH FROM CURDATE())) <= 24 THEN 'Waspada (<2 Tahun)'
        ELSE 'Aman'
    END AS status_peringatan
FROM anggota a
JOIN riwayat_jabatan rj ON a.id_anggota = rj.id_anggota AND rj.status_aktif = 'Aktif'
JOIN ref_desa d ON rj.id_desa = d.id_desa
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
JOIN ref_jabatan j ON rj.id_jabatan = j.id_jabatan
WHERE j.id_jabatan NOT IN (9, 10)
  AND j.kategori_jabatan NOT IN ('Kepala Desa', 'Staf Desa')
  AND LOWER(j.nama_jabatan) NOT LIKE '%kepala desa%'
  AND LOWER(j.nama_jabatan) NOT LIKE '%kades%'
  AND LOWER(j.nama_jabatan) NOT LIKE '%staf%'
ORDER BY sisa_bulan_pensiun ASC;

-- View 3: Monitoring Pensiun Perangkat Desa
CREATE OR REPLACE VIEW \`v_monitoring_pensiun_perangkat\` AS
SELECT 
    a.id_anggota,
    a.nik,
    a.nipd,
    a.nama_lengkap,
    a.jenis_kelamin,
    a.no_hp_wa,
    d.id_desa,
    d.nama_desa,
    k.id_kecamatan,
    k.nama_kecamatan,
    j.nama_jabatan,
    a.tanggal_lahir,
    TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) AS usia_sekarang,
    DATE_ADD(a.tanggal_lahir, INTERVAL 60 YEAR) AS tanggal_pensiun_60,
    (60 - TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE())) AS sisa_tahun_pensiun,
    CASE 
        WHEN TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) >= 60 THEN 'Sudah Mencapai Usia Pensiun'
        WHEN TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) = 59 THEN 'Pensiun Tahun Ini (Siap-siap Regenerasi)'
        WHEN TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) = 58 THEN '2 Tahun Menuju Pensiun'
        WHEN TIMESTAMPDIFF(YEAR, a.tanggal_lahir, CURDATE()) = 57 THEN '3 Tahun Menuju Pensiun'
        ELSE 'Masa Bakti Masih Panjang'
    END AS status_pensiun_kategori
FROM anggota a
JOIN riwayat_jabatan r ON a.id_anggota = r.id_anggota
JOIN ref_desa d ON r.id_desa = d.id_desa
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
JOIN ref_jabatan j ON r.id_jabatan = j.id_jabatan
WHERE r.status_aktif = 'Aktif'
  AND j.id_jabatan NOT IN (9, 10)
  AND j.kategori_jabatan NOT IN ('Kepala Desa', 'Staf Desa')
  AND LOWER(j.nama_jabatan) NOT LIKE '%kepala desa%'
  AND LOWER(j.nama_jabatan) NOT LIKE '%kades%'
  AND LOWER(j.nama_jabatan) NOT LIKE '%staf%';

-- View 4: Rekap PPDI per Kecamatan
CREATE OR REPLACE VIEW \`v_rekap_ppdi_kecamatan\` AS
SELECT 
    k.id_kecamatan,
    k.nama_kecamatan,
    COUNT(DISTINCT r.id_anggota) AS total_terdaftar,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' THEN 1 ELSE 0 END) AS total_aktif,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' AND a.jenis_kelamin = 'L' THEN 1 ELSE 0 END) AS total_laki_laki,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' AND a.jenis_kelamin = 'P' THEN 1 ELSE 0 END) AS total_perempuan,
    SUM(CASE WHEN r.status_aktif <> 'Aktif' OR p.status_kta <> 'Aktif' THEN 1 ELSE 0 END) AS total_non_aktif
FROM ref_kecamatan k
LEFT JOIN ref_desa d ON k.id_kecamatan = d.id_kecamatan
LEFT JOIN riwayat_jabatan r ON d.id_desa = r.id_desa
LEFT JOIN anggota a ON r.id_anggota = a.id_anggota
LEFT JOIN keanggotaan_ppdi p ON a.id_anggota = p.id_anggota
GROUP BY k.id_kecamatan, k.nama_kecamatan;

-- View 5: Rekap PPDI per Desa
CREATE OR REPLACE VIEW \`v_rekap_ppdi_desa\` AS
SELECT 
    d.id_desa,
    d.nama_desa,
    k.id_kecamatan,
    k.nama_kecamatan,
    COUNT(DISTINCT r.id_anggota) AS total_terdaftar,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' THEN 1 ELSE 0 END) AS total_aktif,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' AND a.jenis_kelamin = 'L' THEN 1 ELSE 0 END) AS total_laki_laki,
    SUM(CASE WHEN r.status_aktif = 'Aktif' AND p.status_kta = 'Aktif' AND a.jenis_kelamin = 'P' THEN 1 ELSE 0 END) AS total_perempuan,
    SUM(CASE WHEN r.status_aktif <> 'Aktif' OR p.status_kta <> 'Aktif' THEN 1 ELSE 0 END) AS total_non_aktif
FROM ref_desa d
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
LEFT JOIN riwayat_jabatan r ON d.id_desa = r.id_desa
LEFT JOIN anggota a ON r.id_anggota = a.id_anggota
LEFT JOIN keanggotaan_ppdi p ON a.id_anggota = p.id_anggota
GROUP BY d.id_desa, d.nama_desa, k.id_kecamatan, k.nama_kecamatan;

-- View 6: Rekap Iuran per Kecamatan
CREATE OR REPLACE VIEW \`v_rekap_iuran_kecamatan\` AS
SELECT 
    k.id_kecamatan,
    k.nama_kecamatan,
    i.tahun,
    i.bulan,
    COUNT(DISTINCT r.id_anggota) AS total_wajib_iuran,
    SUM(CASE WHEN i.status_verifikasi = 'Lunas' THEN 1 ELSE 0 END) AS total_lunas,
    SUM(CASE WHEN i.status_verifikasi = 'Pending' THEN 1 ELSE 0 END) AS total_pending,
    SUM(CASE WHEN i.status_verifikasi = 'Ditolak' OR i.status_verifikasi IS NULL THEN 1 ELSE 0 END) AS total_belum_bayar,
    SUM(CASE WHEN i.status_verifikasi = 'Lunas' THEN i.jumlah ELSE 0.00 END) AS total_nominal_terkumpul
FROM ref_kecamatan k
JOIN ref_desa d ON k.id_kecamatan = d.id_kecamatan
JOIN riwayat_jabatan r ON d.id_desa = r.id_desa AND r.status_aktif = 'Aktif'
JOIN anggota a ON r.id_anggota = a.id_anggota
LEFT JOIN iuran_anggota i ON a.id_anggota = i.id_anggota
GROUP BY k.id_kecamatan, k.nama_kecamatan, i.tahun, i.bulan;

-- View 7: Rekap Iuran per Desa
CREATE OR REPLACE VIEW \`v_rekap_iuran_desa\` AS
SELECT 
    d.id_desa,
    d.nama_desa,
    k.id_kecamatan,
    k.nama_kecamatan,
    i.tahun,
    i.bulan,
    COUNT(DISTINCT r.id_anggota) AS total_wajib_iuran,
    SUM(CASE WHEN i.status_verifikasi = 'Lunas' THEN 1 ELSE 0 END) AS total_lunas,
    SUM(CASE WHEN i.status_verifikasi = 'Pending' THEN 1 ELSE 0 END) AS total_pending,
    SUM(CASE WHEN i.status_verifikasi = 'Ditolak' OR i.status_verifikasi IS NULL THEN 1 ELSE 0 END) AS total_belum_bayar,
    SUM(CASE WHEN i.status_verifikasi = 'Lunas' THEN i.jumlah ELSE 0.00 END) AS total_nominal_terkumpul
FROM ref_desa d
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
JOIN riwayat_jabatan r ON d.id_desa = r.id_desa AND r.status_aktif = 'Aktif'
JOIN anggota a ON r.id_anggota = a.id_anggota
LEFT JOIN iuran_anggota i ON a.id_anggota = i.id_anggota
GROUP BY d.id_desa, d.nama_desa, k.id_kecamatan, k.nama_kecamatan, i.tahun, i.bulan;

-- View 8: Antrean Verifikasi Kecamatan
CREATE OR REPLACE VIEW \`v_antrean_verifikasi_kecamatan\` AS
SELECT 
    k.id_kecamatan,
    k.nama_kecamatan,
    d.id_desa,
    d.nama_desa,
    a.id_anggota,
    a.nik,
    a.nipd,
    a.nama_lengkap,
    a.jenis_kelamin,
    a.no_hp_wa,
    j.nama_jabatan,
    r.no_sk_pengangkatan,
    r.tgl_sk_pengangkatan,
    r.tmt_jabatan,
    r.file_sk,
    p.status_kta AS status_verifikasi,
    a.created_at AS tanggal_pengajuan
FROM anggota a
JOIN riwayat_jabatan r ON a.id_anggota = r.id_anggota
JOIN ref_desa d ON r.id_desa = d.id_desa
JOIN ref_kecamatan k ON d.id_kecamatan = k.id_kecamatan
JOIN ref_jabatan j ON r.id_jabatan = j.id_jabatan
JOIN keanggotaan_ppdi p ON a.id_anggota = p.id_anggota
WHERE (p.status_kta = 'Pending_Verifikasi' OR p.status_kta = 'Pending') AND r.status_aktif = 'Aktif';
`;

export const LARAVEL_MIGRATION_CODE = `<?php
// Database/Migrations/create_ppdi_kabupaten_bandung_tables.php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('ref_kecamatan', function (Blueprint $table) {
            $table->string('id_kecamatan', 10)->primary();
            $table->string('nama_kecamatan', 100)->index();
        });

        Schema::create('ref_desa', function (Blueprint $table) {
            $table->string('id_desa', 20)->primary();
            $table->string('id_kecamatan', 10);
            $table->string('nama_desa', 100)->index();
            $table->text('alamat_kantor_desa')->nullable();
            $table->foreign('id_kecamatan')->references('id_kecamatan')->on('ref_kecamatan')->cascadeOnUpdate();
        });

        Schema::create('ref_jabatan', function (Blueprint $table) {
            $table->id('id_jabatan');
            $table->string('nama_jabatan', 100);
            $table->enum('kategori_jabatan', ['Sekretariat', 'Pelaksana Teknis', 'Pelaksana Kewilayahan', 'Kepala Desa'])->index();
        });

        Schema::create('anggota', function (Blueprint $table) {
            $table->integer('id_anggota', true);
            $table->string('nik', 16)->unique();
            $table->string('nipd', 30)->nullable();
            $table->string('nama_lengkap', 150)->index();
            $table->string('gelar_depan', 30)->nullable();
            $table->string('gelar_belakang', 50)->nullable();
            $table->string('tempat_lahir', 100);
            $table->date('tanggal_lahir')->index(); // Evaluasi Pensiun 60 thn
            $table->enum('jenis_kelamin', ['L', 'P']);
            $table->string('agama', 30)->default('Islam');
            $table->enum('pendidikan_terakhir', ['SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'S1', 'S2', 'S3']);
            $table->string('no_hp_wa', 20)->index();
            $table->string('email', 100)->nullable();
            $table->string('foto', 255)->nullable();
            $table->text('alamat_rumah');
            $table->enum('status_pernikahan', ['Kawin', 'Belum Kawin', 'Cerai Hidup', 'Cerai Mati'])->default('Kawin');
            $table->timestamps();
        });

        Schema::create('riwayat_jabatan', function (Blueprint $table) {
            $table->id('id_riwayat');
            $table->integer('id_anggota');
            $table->foreign('id_anggota')->references('id_anggota')->on('anggota')->cascadeOnDelete();
            $table->string('id_desa', 20);
            $table->unsignedBigInteger('id_jabatan');
            $table->integer('periode')->nullable()->comment('Periodisasi Kepala Desa (1, 2, 3) wajib diisi bagi id_jabatan = 10; NULL untuk lainnya');
            $table->string('no_sk_pengangkatan', 100);
            $table->date('tgl_sk_pengangkatan');
            $table->date('tmt_jabatan');
            $table->enum('status_aktif', ['Aktif', 'Purna Tugas', 'Meninggal Dunia', 'Diberhentikan', 'Mutasi'])->default('Aktif')->index();
            $table->string('file_sk', 255)->nullable();
            $table->text('keterangan')->nullable();
            $table->timestamps();

            $table->foreign('id_desa')->references('id_desa')->on('ref_desa')->cascadeOnUpdate();
            $table->foreign('id_jabatan')->references('id_jabatan')->on('ref_jabatan')->cascadeOnUpdate();
        });

        Schema::create('keanggotaan_ppdi', function (Blueprint $table) {
            $table->id('id_ppdi');
            $table->integer('id_anggota');
            $table->foreign('id_anggota')->references('id_anggota')->on('anggota')->cascadeOnDelete();
            $table->string('no_kta', 50)->unique();
            $table->date('tgl_bergabung');
            $table->string('jabatan_pengurus', 100)->default('Anggota Biasa');
            $table->enum('status_kta', ['Aktif', 'Pending', 'Non-Aktif'])->default('Aktif')->index();
            $table->timestamps();
        });

        Schema::create('iuran_anggota', function (Blueprint $table) {
            $table->uuid('id_iuran')->primary();
            $table->integer('id_anggota');
            $table->foreign('id_anggota')->references('id_anggota')->on('anggota')->cascadeOnDelete();
            $table->smallInteger('tahun')->index();
            $table->tinyInteger('bulan')->index();
            $table->decimal('jumlah', 12, 2)->default(35000);
            $table->dateTime('tgl_bayar');
            $table->string('bukti_trf', 255)->nullable();
            $table->enum('status_verifikasi', ['Pending', 'Lunas', 'Ditolak'])->default('Pending')->index();
            $table->string('catatan', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_senders', function (Blueprint $table) {
            $table->id('id_sender');
            $table->string('sender_label', 100)->default('Gateway Utama PPDI');
            $table->string('sender_number', 30)->default('')->index();
            $table->string('provider', 30)->default('fonnte');
            $table->string('fonnte_token', 255)->default('');
            $table->string('webhook_url', 500)->nullable();
            $table->string('webhook_secret', 255)->nullable();
            $table->string('country_code', 10)->default('62');
            $table->boolean('is_enabled')->default(false);
            $table->boolean('auto_reply_enabled')->default(true);
            $table->boolean('is_default')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('whatsapp_logs', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('timestamp', 40);
            $table->enum('direction', ['outbound', 'inbound', 'status'])->default('outbound')->index();
            $table->string('provider', 30)->default('fonnte');
            $table->string('sender_number', 30)->nullable();
            $table->string('target_or_sender', 50)->index();
            $table->string('sender_name', 150)->nullable();
            $table->integer('id_anggota')->nullable();
            $table->string('category', 50)->nullable();
            $table->string('status', 30)->default('sent')->index();
            $table->text('message');
            $table->string('fonnte_id', 100)->nullable()->index();
            $table->string('batch_id', 64)->nullable()->index();
            $table->longText('raw_payload')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void {
        Schema::dropIfExists('whatsapp_logs');
        Schema::dropIfExists('whatsapp_senders');
        Schema::dropIfExists('iuran_anggota');
        Schema::dropIfExists('keanggotaan_ppdi');
        Schema::dropIfExists('riwayat_jabatan');
        Schema::dropIfExists('anggota');
        Schema::dropIfExists('ref_jabatan');
        Schema::dropIfExists('ref_desa');
        Schema::dropIfExists('ref_kecamatan');
    }
};
`;

export const CODEIGNITER4_MIGRATION_CODE = `<?php
// app/Database/Migrations/2026-10-14-000001_CreatePpdiSchema.php

namespace App\\Database\\Migrations;

use CodeIgniter\\Database\\Migration;

class CreatePpdiSchema extends Migration {
    public function up() {
        // ref_kecamatan
        $this->forge->addField([
            'id_kecamatan' => ['type' => 'VARCHAR', 'constraint' => 10],
            'nama_kecamatan' => ['type' => 'VARCHAR', 'constraint' => 100],
        ]);
        $this->forge->addKey('id_kecamatan', true);
        $this->forge->createTable('ref_kecamatan', true);

        // ref_desa
        $this->forge->addField([
            'id_desa' => ['type' => 'VARCHAR', 'constraint' => 20],
            'id_kecamatan' => ['type' => 'VARCHAR', 'constraint' => 10],
            'nama_desa' => ['type' => 'VARCHAR', 'constraint' => 100],
            'alamat_kantor_desa' => ['type' => 'TEXT', 'null' => true],
        ]);
        $this->forge->addKey('id_desa', true);
        $this->forge->addForeignKey('id_kecamatan', 'ref_kecamatan', 'id_kecamatan', 'CASCADE', 'RESTRICT');
        $this->forge->createTable('ref_desa', true);

        // ref_jabatan
        $this->forge->addField([
            'id_jabatan' => ['type' => 'INT', 'auto_increment' => true],
            'nama_jabatan' => ['type' => 'VARCHAR', 'constraint' => 100],
            'kategori_jabatan' => ['type' => 'ENUM', 'constraint' => ['Sekretariat', 'Pelaksana Teknis', 'Pelaksana Kewilayahan', 'Kepala Desa']],
        ]);
        $this->forge->addKey('id_jabatan', true);
        $this->forge->createTable('ref_jabatan', true);

        // anggota
        $this->forge->addField([
            'id_anggota' => ['type' => 'INT', 'constraint' => 11, 'auto_increment' => true],
            'nik' => ['type' => 'VARCHAR', 'constraint' => 16, 'unique' => true],
            'nipd' => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
            'nama_lengkap' => ['type' => 'VARCHAR', 'constraint' => 150],
            'gelar_depan' => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
            'gelar_belakang' => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
            'tempat_lahir' => ['type' => 'VARCHAR', 'constraint' => 100],
            'tanggal_lahir' => ['type' => 'DATE'],
            'jenis_kelamin' => ['type' => 'ENUM', 'constraint' => ['L', 'P']],
            'agama' => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Islam'],
            'pendidikan_terakhir' => ['type' => 'ENUM', 'constraint' => ['SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'S1', 'S2', 'S3']],
            'no_hp_wa' => ['type' => 'VARCHAR', 'constraint' => 20],
            'email' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
            'foto' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'alamat_rumah' => ['type' => 'TEXT'],
            'status_pernikahan' => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Kawin'],
            'created_at datetime default current_timestamp',
            'updated_at datetime default current_timestamp on update current_timestamp',
        ]);
        $this->forge->addKey('id_anggota', true);
        $this->forge->createTable('anggota', true);
    }

    public function down() {
        $this->forge->dropTable('anggota', true);
        $this->forge->dropTable('ref_jabatan', true);
        $this->forge->dropTable('ref_desa', true);
        $this->forge->dropTable('ref_kecamatan', true);
    }
}
`;
