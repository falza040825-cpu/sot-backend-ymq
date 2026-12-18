-- =============================================================================
-- Yayasan Motivator Qur'an — Content Operations (StudioFlow)
-- Backend Database Schema & Demo Seed Data (MySQL 8.0+)
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- Sumber Data Dummy Frontend: src/data/mockData.js & src/utils/mediaDb.js
-- Catatan:
--   * Seluruh nama kolom menghindari reserved keywords MySQL 8+.
--   * Password pada data seed menggunakan placeholder bcrypt hash untuk demo
--     (password plaintext demo didokumentasikan di komentar untuk kebutuhan dev).
--   * Idempoten: menggunakan CREATE TABLE IF NOT EXISTS & INSERT IGNORE / ON DUPLICATE KEY.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS ymq_content_ops
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ymq_content_ops;

SET NAMES utf8mb4;
SET time_zone = '+07:00';

-- -----------------------------------------------------------------------------
-- 1. Tabel Pengguna & Hak Akses RBAC (Invite-Only / Pre-Registered Email)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id          VARCHAR(40)  NOT NULL,
  full_name        VARCHAR(120) NOT NULL,
  initials         VARCHAR(8)   NOT NULL,
  email            VARCHAR(160) NOT NULL,
  password_hash    VARCHAR(255) NOT NULL DEFAULT '',
  member_role      ENUM('Ketua Tim', 'Copywriter', 'Talent', 'Editor', 'Desain Grafis') NOT NULL DEFAULT 'Copywriter',
  account_status   ENUM('Menunggu Aktivasi', 'Aktif', 'Tidak aktif') NOT NULL DEFAULT 'Menunggu Aktivasi',
  joined_label     VARCHAR(40)  NOT NULL DEFAULT 'Menunggu aktivasi',
  avatar_class     VARCHAR(32)  NOT NULL DEFAULT 'av-sand',
  is_primary_demo  TINYINT(1)   NOT NULL DEFAULT 0,
  is_pending_name  TINYINT(1)   NOT NULL DEFAULT 0,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_status (member_role, account_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. Tabel Konfigurasi Operasional Workspace
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_configs (
  config_key       VARCHAR(80)  NOT NULL,
  config_value     TEXT         NOT NULL,
  config_desc      VARCHAR(255) NOT NULL DEFAULT '',
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. Tabel Opsi Dinamis (Platform, Kategori Konten & Daftar Personel Divisi)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_options (
  option_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  option_kind      ENUM('platform', 'category', 'roster_person') NOT NULL,
  role_key         VARCHAR(32)     NOT NULL DEFAULT '',
  option_label     VARCHAR(120)    NOT NULL,
  is_default       TINYINT(1)      NOT NULL DEFAULT 0,
  display_order    INT             NOT NULL DEFAULT 0,
  created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (option_id),
  UNIQUE KEY uq_workspace_options (option_kind, role_key, option_label),
  KEY idx_workspace_options_kind (option_kind, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. Tabel Konten Operasional Terpadu (Kalender, Alur Produksi & Tugas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS content_items (
  content_id                    VARCHAR(40)  NOT NULL,
  title                         VARCHAR(220) NOT NULL,
  platform_name                 VARCHAR(80)  NOT NULL DEFAULT 'Instagram',
  category_name                 VARCHAR(80)  NOT NULL DEFAULT 'Edukasi',
  workflow_status               ENUM(
                                  'Menunggu ACC Ketua',
                                  'Ide',
                                  'Perlu Naskah',
                                  'Proses Copywriter',
                                  'Revisi Naskah',
                                  'Proses Talent',
                                  'Siap Edit',
                                  'Proses Editor',
                                  'Proses Desain Grafis',
                                  'Menunggu Review',
                                  'Siap Tayang',
                                  'Dipublikasikan'
                                ) NOT NULL DEFAULT 'Ide',
  prod_date                     DATE         NOT NULL,
  pub_date                      DATE         NOT NULL,
  deadline_date                 DATE         NOT NULL,
  priority_level                ENUM('Normal', 'Tinggi') NOT NULL DEFAULT 'Normal',
  owner_name                    VARCHAR(120) NOT NULL DEFAULT 'Helza',
  owner_user_id                 VARCHAR(40)  NULL,
  proposed_by                   VARCHAR(160) NOT NULL DEFAULT '',
  assignee_copywriter           VARCHAR(120) NOT NULL DEFAULT '',
  assignee_editor               VARCHAR(120) NOT NULL DEFAULT '',
  script_text                   LONGTEXT     NULL,
  caption_text                  LONGTEXT     NULL,
  brief_arahan                  TEXT         NULL COMMENT 'Brief asli saat jadwal dibuat; permanen terpisah dari catatan_revisi divisi',
  inspiration_url               VARCHAR(500) NOT NULL DEFAULT '',
  raw_footage_url               VARCHAR(500) NOT NULL DEFAULT '',
  output_url                    VARCHAR(500) NOT NULL DEFAULT '',
  live_post_url                 VARCHAR(500) NOT NULL DEFAULT '',
  pending_chairman_review_role  VARCHAR(32)  NOT NULL DEFAULT '',
  submission_urgency            ENUM('Biasa', 'Sedang', 'Penting') NOT NULL DEFAULT 'Biasa',
  previous_stage                VARCHAR(32)  NOT NULL DEFAULT '',
  previous_assignee             VARCHAR(120) NOT NULL DEFAULT '',
  is_overdue                    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at                    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (content_id),
  KEY idx_content_status_pub (workflow_status, pub_date),
  KEY idx_content_platform_cat (platform_name, category_name),
  KEY idx_content_urgency (submission_urgency, pending_chairman_review_role),
  CONSTRAINT fk_content_owner FOREIGN KEY (owner_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Tabel Slot Divisi per Konten (Copywriter, Talent, Editor, Desain Grafis)
--    Menyimpan progres per divisi, tujuan estafet 2-tahap, urgensi & catatan_revisi terpisah
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS content_division_slots (
  slot_id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  content_id             VARCHAR(40)     NOT NULL,
  role_key               ENUM('copywriter', 'talent', 'editor', 'desainGrafis') NOT NULL,
  is_enabled             TINYINT(1)      NOT NULL DEFAULT 0,
  assignee_name          VARCHAR(120)    NOT NULL DEFAULT '',
  assignee_user_id       VARCHAR(40)     NULL,
  is_done                TINYINT(1)      NOT NULL DEFAULT 0,
  slot_state             ENUM('locked', 'todo', 'waiting_acc', 'revision', 'done') NOT NULL DEFAULT 'locked',
  deliverable_text       TEXT            NULL,
  link_url               VARCHAR(500)    NOT NULL DEFAULT '',
  urgency_level          ENUM('Biasa', 'Sedang', 'Penting') NOT NULL DEFAULT 'Biasa',
  target_mode            ENUM('ketua', 'direct') NOT NULL DEFAULT 'ketua',
  direct_target_key      VARCHAR(32)     NOT NULL DEFAULT '',
  direct_target_assignee VARCHAR(120)    NOT NULL DEFAULT '',
  catatan_revisi         TEXT            NULL COMMENT 'Catatan revisi Ketua Tim khusus divisi ini (tidak menimpa brief_arahan)',
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (slot_id),
  UNIQUE KEY uq_content_role_slot (content_id, role_key),
  KEY idx_slots_role_state (role_key, slot_state),
  CONSTRAINT fk_slot_content FOREIGN KEY (content_id) REFERENCES content_items (content_id) ON DELETE CASCADE,
  CONSTRAINT fk_slot_assignee FOREIGN KEY (assignee_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. Tabel Riwayat Perpindahan Tahap (Mendukung Fitur Undo ACC / Kembalikan Alur)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS content_stage_history (
  history_id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  content_id                    VARCHAR(40)     NOT NULL,
  previous_stage                VARCHAR(32)     NOT NULL,
  previous_assignee             VARCHAR(120)    NOT NULL DEFAULT '',
  previous_status               VARCHAR(48)     NOT NULL,
  previous_pending_review_role  VARCHAR(32)     NOT NULL DEFAULT '',
  previous_urgency              ENUM('Biasa', 'Sedang', 'Penting') NOT NULL DEFAULT 'Biasa',
  previous_live_post_url        VARCHAR(500)    NOT NULL DEFAULT '',
  to_stage                      VARCHAR(32)     NOT NULL,
  next_role_key                 VARCHAR(32)     NOT NULL DEFAULT '',
  transition_reason             VARCHAR(64)     NOT NULL DEFAULT '',
  actor_user_id                 VARCHAR(40)     NULL,
  created_at                    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (history_id),
  KEY idx_stage_history_content (content_id, created_at),
  CONSTRAINT fk_history_content FOREIGN KEY (content_id) REFERENCES content_items (content_id) ON DELETE CASCADE,
  CONSTRAINT fk_history_actor FOREIGN KEY (actor_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. Tabel Aset & Lampiran Media Multi-File (Video, Gambar/Desain, Audio, Dokumen)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS media_assets (
  asset_id           VARCHAR(64)     NOT NULL,
  content_id         VARCHAR(40)     NULL,
  role_key           VARCHAR(32)     NOT NULL DEFAULT 'direct',
  file_name          VARCHAR(255)    NOT NULL,
  asset_category     ENUM('Video', 'Gambar / Desain', 'Audio / Backsound', 'Dokumen') NOT NULL DEFAULT 'Video',
  mime_type          VARCHAR(120)    NOT NULL DEFAULT 'application/octet-stream',
  file_size_bytes    BIGINT UNSIGNED NOT NULL DEFAULT 0,
  size_label         VARCHAR(32)     NOT NULL DEFAULT '0 B',
  storage_path       VARCHAR(500)    NOT NULL DEFAULT '',
  external_url       VARCHAR(500)    NOT NULL DEFAULT '',
  project_title      VARCHAR(220)    NOT NULL DEFAULT 'Upload Aset Langsung',
  uploader_name      VARCHAR(120)    NOT NULL DEFAULT 'Tim Kreatif',
  uploader_initials  VARCHAR(8)      NOT NULL DEFAULT 'TK',
  uploader_user_id   VARCHAR(40)     NULL,
  upload_date_label  VARCHAR(40)     NOT NULL DEFAULT 'Hari ini',
  is_approved        TINYINT(1)      NOT NULL DEFAULT 1,
  created_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id),
  KEY idx_assets_content_role (content_id, role_key),
  KEY idx_assets_category_approved (asset_category, is_approved),
  CONSTRAINT fk_asset_content FOREIGN KEY (content_id) REFERENCES content_items (content_id) ON DELETE SET NULL,
  CONSTRAINT fk_asset_uploader FOREIGN KEY (uploader_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. Tabel Log Aktivitas Tim
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_logs (
  activity_id        VARCHAR(64)  NOT NULL,
  actor_user_id      VARCHAR(40)  NULL,
  actor_name         VARCHAR(120) NOT NULL,
  actor_initials     VARCHAR(8)   NOT NULL DEFAULT 'MQ',
  avatar_class       VARCHAR(32)  NOT NULL DEFAULT 'av-sand',
  action_text        VARCHAR(255) NOT NULL,
  target_title       VARCHAR(255) NOT NULL,
  time_label         VARCHAR(40)  NOT NULL DEFAULT 'Baru saja',
  created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (activity_id),
  KEY idx_activity_created (created_at),
  CONSTRAINT fk_activity_actor FOREIGN KEY (actor_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. Tabel Notifikasi Berbasis Peran & Pengguna
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  notification_id    VARCHAR(64)  NOT NULL,
  notif_type         ENUM('deadline', 'revision', 'task', 'approval', 'publish') NOT NULL DEFAULT 'task',
  icon_glyph         VARCHAR(16)  NOT NULL DEFAULT '📋',
  title              VARCHAR(200) NOT NULL,
  body_text          TEXT         NOT NULL,
  time_label         VARCHAR(40)  NOT NULL DEFAULT 'Baru saja',
  is_read            TINYINT(1)   NOT NULL DEFAULT 0,
  target_route       VARCHAR(80)  NOT NULL DEFAULT 'Alur produksi',
  target_role        VARCHAR(40)  NOT NULL DEFAULT 'all',
  target_user_id     VARCHAR(40)  NULL,
  content_id         VARCHAR(40)  NULL,
  created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  KEY idx_notif_role_read (target_role, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (target_user_id) REFERENCES users (user_id) ON DELETE SET NULL,
  CONSTRAINT fk_notif_content FOREIGN KEY (content_id) REFERENCES content_items (content_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. Tabel Ruang Diskusi Tim (Channel Utama, Grup Kustom & DM 1-on-1)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_rooms (
  room_id            VARCHAR(120) NOT NULL,
  room_kind          ENUM('channel', 'group', 'dm') NOT NULL DEFAULT 'channel',
  room_name          VARCHAR(140) NOT NULL,
  room_title         VARCHAR(160) NOT NULL DEFAULT '',
  room_description   VARCHAR(320) NOT NULL DEFAULT '',
  created_by_user_id VARCHAR(40)  NULL,
  created_by_name    VARCHAR(120) NOT NULL DEFAULT 'Helza',
  created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id),
  KEY idx_chat_rooms_kind (room_kind),
  CONSTRAINT fk_chat_room_creator FOREIGN KEY (created_by_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_room_members (
  room_id            VARCHAR(120) NOT NULL,
  member_email       VARCHAR(160) NOT NULL,
  user_id            VARCHAR(40)  NULL,
  joined_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id, member_email),
  KEY idx_chat_member_email (member_email),
  CONSTRAINT fk_crm_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  message_id          VARCHAR(64)  NOT NULL,
  room_id             VARCHAR(120) NOT NULL,
  sender_user_id      VARCHAR(40)  NULL,
  sender_name         VARCHAR(120) NOT NULL,
  sender_email        VARCHAR(160) NOT NULL,
  sender_initials     VARCHAR(8)   NOT NULL DEFAULT 'TM',
  sender_role         VARCHAR(40)  NOT NULL DEFAULT 'Copywriter',
  sender_avatar_class VARCHAR(32)  NOT NULL DEFAULT 'av-sand',
  body_text           TEXT         NOT NULL,
  sent_time_label     VARCHAR(24)  NOT NULL DEFAULT '',
  created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  KEY idx_chat_msg_room_created (room_id, created_at),
  CONSTRAINT fk_chat_msg_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_msg_sender FOREIGN KEY (sender_user_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_message_reads (
  message_id         VARCHAR(64)  NOT NULL,
  reader_email       VARCHAR(160) NOT NULL,
  read_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id, reader_email),
  KEY idx_chat_reads_email (reader_email),
  CONSTRAINT fk_cmr_message FOREIGN KEY (message_id) REFERENCES chat_messages (message_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 11. Tabel Snapshot Evaluasi & Laporan Historis (Platform, Anggota & Periode)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_platform_snapshots (
  snapshot_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  period_label       VARCHAR(32)     NOT NULL DEFAULT 'Okt 2026',
  platform_name      VARCHAR(80)     NOT NULL,
  planned_count      INT UNSIGNED    NOT NULL DEFAULT 0,
  done_count         INT UNSIGNED    NOT NULL DEFAULT 0,
  late_count         INT UNSIGNED    NOT NULL DEFAULT 0,
  completion_rate    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (snapshot_id),
  UNIQUE KEY uq_rpt_platform_period (period_label, platform_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_member_snapshots (
  snapshot_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  period_label       VARCHAR(32)     NOT NULL DEFAULT 'Okt 2026',
  member_display     VARCHAR(160)    NOT NULL,
  initials           VARCHAR(8)      NOT NULL DEFAULT 'MQ',
  avatar_class       VARCHAR(32)     NOT NULL DEFAULT 'av-sand',
  done_count         INT UNSIGNED    NOT NULL DEFAULT 0,
  ontime_count       INT UNSIGNED    NOT NULL DEFAULT 0,
  late_count         INT UNSIGNED    NOT NULL DEFAULT 0,
  ontime_rate        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (snapshot_id),
  UNIQUE KEY uq_rpt_member_period (period_label, member_display)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_period_snapshots (
  snapshot_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  period_label       VARCHAR(32)     NOT NULL,
  display_order      INT             NOT NULL DEFAULT 0,
  total_planned      INT UNSIGNED    NOT NULL DEFAULT 0,
  total_done         INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (snapshot_id),
  UNIQUE KEY uq_rpt_period_label (period_label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- SEED DATA — Konversi 1:1 dari src/data/mockData.js
-- =============================================================================

-- 1. Workspace Configs
INSERT IGNORE INTO workspace_configs (config_key, config_value, config_desc) VALUES
  ('organization_name', 'Yayasan Motivator Qur''an', 'Nama organisasi pemilik ruang kerja'),
  ('workspace_label', 'Tim Kreatif YMQ', 'Label workspace aktif pada topbar & autentikasi'),
  ('default_timezone', 'Asia/Jakarta', 'Zona waktu operasional penjadwalan konten'),
  ('invite_only_enabled', 'true', 'Hanya email yang didaftarkan Ketua Tim yang dapat melakukan aktivasi akun'),
  ('max_upload_file_mb', '250', 'Batas ukuran per file media (Video/Gambar/Audio) pada unggahan backend');

-- 2. Users (7 Akun Demo Aktif)
-- Password dev referensi (diganti hash bcrypt nyata saat seed runner Phase 1/2):
--   ketua@tim.com      -> ketua123
--   copywriter@tim.com -> copy123
--   dendi@ymq.demo     -> demo123
--   talent@tim.com     -> talent123
--   editor@tim.com     -> editor123
--   desain@tim.com     -> desain123
--   siti@ymq.demo      -> demo123
INSERT IGNORE INTO users (
  user_id, full_name, initials, email, password_hash, member_role,
  account_status, joined_label, avatar_class, is_primary_demo, is_pending_name
) VALUES
  ('u-01', 'Helza',        'HZ', 'ketua@tim.com',      '$2b$10$DEMO_HASH_PLACEHOLDER_KETUA123',  'Ketua Tim',     'Aktif', 'Jan 2025', 'av-sand',  1, 0),
  ('u-02', 'Nadia Putri',  'NP', 'copywriter@tim.com', '$2b$10$DEMO_HASH_PLACEHOLDER_COPY123',   'Copywriter',    'Aktif', 'Feb 2025', 'av-sage',  1, 0),
  ('u-06', 'Dendi',        'DN', 'dendi@ymq.demo',     '$2b$10$DEMO_HASH_PLACEHOLDER_DEMO123',   'Copywriter',    'Aktif', 'Mar 2025', 'av-sage',  0, 0),
  ('u-07', 'Didin',        'DD', 'talent@tim.com',     '$2b$10$DEMO_HASH_PLACEHOLDER_TALENT123', 'Talent',        'Aktif', 'Mar 2025', 'av-sand',  1, 0),
  ('u-03', 'Raka Pratama', 'RP', 'editor@tim.com',     '$2b$10$DEMO_HASH_PLACEHOLDER_EDITOR123', 'Editor',        'Aktif', 'Feb 2025', 'av-lav',   1, 0),
  ('u-04', 'Dimas Akbar',  'DA', 'desain@tim.com',     '$2b$10$DEMO_HASH_PLACEHOLDER_DESAIN123', 'Desain Grafis', 'Aktif', 'Apr 2025', 'av-taupe', 1, 0),
  ('u-05', 'Siti Rahayu',  'SR', 'siti@ymq.demo',      '$2b$10$DEMO_HASH_PLACEHOLDER_DEMO123',   'Editor',        'Aktif', 'Jun 2025', 'av-lav',   0, 0);

-- 3. Dynamic Options (Platform, Kategori & Roster Personel per Divisi)
INSERT IGNORE INTO workspace_options (option_kind, role_key, option_label, is_default, display_order) VALUES
  ('platform', '', 'Semua Platform', 1, 1),
  ('platform', '', 'Instagram',      1, 2),
  ('platform', '', 'TikTok',         1, 3),
  ('platform', '', 'YouTube',        1, 4),
  ('category', '', 'Edukasi',        1, 1),
  ('category', '', 'Promosi',        1, 2),
  ('category', '', 'Informasi',      1, 3),
  ('category', '', 'Hiburan',        1, 4),
  ('roster_person', 'copywriter',   'Nadia Putri',  1, 1),
  ('roster_person', 'copywriter',   'Dendi',        1, 2),
  ('roster_person', 'talent',       'Didin',        1, 1),
  ('roster_person', 'talent',       'Udin',         1, 2),
  ('roster_person', 'talent',       'Helza',        1, 3),
  ('roster_person', 'editor',       'Raka Pratama', 1, 1),
  ('roster_person', 'editor',       'Dinda',        1, 2),
  ('roster_person', 'editor',       'Siti Rahayu',  1, 3),
  ('roster_person', 'desainGrafis', 'Dimas Akbar',  1, 1),
  ('roster_person', 'desainGrafis', 'Alya Kartika', 1, 2);

-- 4. Content Items (13 Konten Operasional Lengkap)
INSERT IGNORE INTO content_items (
  content_id, title, platform_name, category_name, workflow_status,
  prod_date, pub_date, deadline_date, priority_level,
  owner_name, owner_user_id, proposed_by, assignee_copywriter, assignee_editor,
  script_text, caption_text, brief_arahan,
  inspiration_url, raw_footage_url, output_url, live_post_url,
  pending_chairman_review_role, submission_urgency, is_overdue
) VALUES
  (
    'cnt-01', 'Flash sale kelas tahsin batch baru', 'TikTok', 'Promosi', 'Ide',
    '2026-10-16', '2026-10-20', '2026-10-18', 'Tinggi',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    '', '',
    'Buat hook 3 detik pertama yang menarik untuk calon santri baru.',
    'https://www.instagram.com/reel/demo-ymq-flashsale-tahsin',
    'https://drive.google.com/drive/folders/demo-ymq-flashsale-tahsin',
    '', '', '', 'Biasa', 0
  ),
  (
    'cnt-02', 'Update kurikulum 2027 Yayasan Motivator Qur''an', 'Instagram', 'Informasi', 'Perlu Naskah',
    '2026-10-15', '2026-10-22', '2026-10-17', 'Tinggi',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Draft pembuka: Alhamdulillah, Yayasan Motivator Qur''an resmi meluncurkan penyempurnaan kurikulum 2027.', '',
    'Lengkapi script carousel 6 slide dan caption ajakan daftar.',
    'https://www.instagram.com/reel/demo-ymq-kurikulum-2027',
    'https://drive.google.com/drive/folders/demo-ymq-kurikulum-2027',
    '', '', '', 'Biasa', 0
  ),
  (
    'cnt-03', 'Testimoni alumni batch 12', 'YouTube', 'Informasi', 'Perlu Naskah',
    '2026-10-14', '2026-10-19', '2026-10-16', 'Normal',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Opening testimoni: "Dulu terbata-bata, alhamdulillah sekarang lancar murojaah setiap pagi."',
    'Kisah nyata alumni batch 12 Yayasan Motivator Qur''an. Daftar batch berikutnya via link bio!',
    'Susun poin kutipan terbaik dari wawancara alumni.',
    'https://www.instagram.com/reel/demo-ymq-testimoni-b12',
    'https://drive.google.com/drive/folders/demo-ymq-testimoni-b12',
    '', '', 'copywriter', 'Penting', 0
  ),
  (
    'cnt-04', 'Cara menjaga istiqomah menghafal', 'Instagram', 'Edukasi', 'Revisi Naskah',
    '2026-10-12', '2026-10-17', '2026-10-16', 'Tinggi',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Slide 1: Lelah menjaga murojaah? Slide 2: Mulai dari 10 menit konsisten bakda subuh.',
    'Menjaga hafalan butuh strategi hati dan rutinitas yang realistis. #MotivatorQuran',
    'Buat carousel edukasi singkat tentang cara menjaga konsistensi murojaah harian.',
    'https://www.instagram.com/reel/demo-ymq-istiqomah-raw',
    'https://drive.google.com/drive/folders/demo-ymq-istiqomah-raw',
    '', '', '', 'Biasa', 1
  ),
  (
    'cnt-05', 'Kuis interaktif tajwid praktis', 'Instagram', 'Edukasi', 'Siap Edit',
    '2026-10-14', '2026-10-19', '2026-10-17', 'Normal',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    '[00:00-00:05] Host: Bisa tebak hukum bacaan ikhfa di ayat ini? [00:05-00:25] Tampilkan potongan ayat + hitung mundur 5 detik.',
    'Uji pemahaman tajwidmu hari ini bersama tim pengajar Yayasan Motivator Qur''an! Tulis jawabanmu di komentar.',
    'Gunakan overlay teks gold & crimson sesuai template resmi.',
    'https://www.instagram.com/reel/demo-ymq-kuis-tajwid-raw',
    'https://drive.google.com/drive/folders/demo-ymq-kuis-tajwid-raw',
    '', '', '', 'Biasa', 0
  ),
  (
    'cnt-06', 'Weekend class teaser bersama santri', 'Instagram', 'Promosi', 'Siap Edit',
    '2026-10-13', '2026-10-18', '2026-10-16', 'Tinggi',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Opening: B-roll kelas tahsin pagi. VO: Akhir pekan lebih tenang dan bermakna dengan bimbingan tahsin bersanad.',
    'Akhir pekan penuh berkah! Yuk gabung Weekend Class Yayasan Motivator Qur''an bulan ini. Klik tautan di bio.',
    'Sertakan musik latar akustik lembut tanpa vokal.',
    'https://www.instagram.com/reel/demo-ymq-weekend-teaser-raw',
    'https://drive.google.com/drive/folders/demo-ymq-weekend-teaser-raw',
    '', '', '', 'Biasa', 1
  ),
  (
    'cnt-07', 'Program unggulan bimbingan Qur''an', 'TikTok', 'Informasi', 'Siap Edit',
    '2026-10-11', '2026-10-16', '2026-10-16', 'Tinggi',
    'Helza', 'u-01', '', 'Dimas Akbar', 'Raka Pratama',
    'Scene 1: 3 program unggulan Yayasan Motivator Qur''an. Scene 2: Jadwal fleksibel online & offline.',
    'Kenali program bimbingan Al-Qur''an untuk anak, remaja, hingga dewasa di Yayasan Motivator Qur''an.',
    'Prioritas tayang pekan ini — segera tempel link final.',
    'https://www.instagram.com/reel/demo-ymq-program-unggulan-raw',
    'https://drive.google.com/drive/folders/demo-ymq-program-unggulan-raw',
    '', '', '', 'Biasa', 0
  ),
  (
    'cnt-08', 'Behind the scene persiapan kajian akbar', 'YouTube', 'Hiburan', 'Menunggu Review',
    '2026-10-10', '2026-10-21', '2026-10-16', 'Normal',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Vlog persiapan tim acara, soundcheck ustadz, dan ramah tamah panitia kajian bulanan.',
    'Intip keseruan balik layar persiapan Kajian Akbar Yayasan Motivator Qur''an bersama tim kreatif!',
    'Menunggu persetujuan akhir Ketua Tim sebelum dijadwalkan tayang.',
    'https://www.instagram.com/reel/demo-ymq-bts-kajian-raw',
    'https://drive.google.com/drive/folders/demo-ymq-bts-kajian-raw',
    'https://drive.google.com/file/d/demo-ymq-bts-kajian-final-v1/view',
    '', '', 'Biasa', 0
  ),
  (
    'cnt-09', 'Refleksi pagi tadabbur Al-Mulk', 'TikTok', 'Edukasi', 'Menunggu Review',
    '2026-10-10', '2026-10-17', '2026-10-16', 'Tinggi',
    'Helza', 'u-01', '', 'Nadia Putri', 'Siti Rahayu',
    'Tadabbur QS. Al-Mulk ayat 1-2: pengingat keikhlasan amal setiap pagi.',
    'Awali pagi dengan tadabbur dan murojaah ringan. Semoga Allah berkahi langkah kita hari ini.',
    'Audio & subtitle sudah disesuaikan oleh Editor.',
    'https://www.instagram.com/reel/demo-ymq-almulk-raw',
    'https://drive.google.com/drive/folders/demo-ymq-almulk-raw',
    'https://drive.google.com/file/d/demo-ymq-almulk-final-v2/view',
    '', '', 'Biasa', 0
  ),
  (
    'cnt-10', 'Tips menghafal efektif bagi pekerja', 'Instagram', 'Edukasi', 'Siap Tayang',
    '2026-10-08', '2026-10-10', '2026-10-10', 'Normal',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Gunakan metode 15 menit sebelum berangkat kerja dengan target 3 ayat per hari.',
    'Sibuk bekerja bukan penghalang dekat dengan Al-Qur''an. Simpan tips ini untuk jadwal harianmu!',
    'Disetujui Ketua Tim — siap publikasi terjadwal.',
    'https://www.instagram.com/reel/demo-ymq-tips-pekerja-raw',
    'https://drive.google.com/drive/folders/demo-ymq-tips-pekerja-raw',
    'https://drive.google.com/file/d/demo-ymq-tips-pekerja-final/view',
    '', '', 'Biasa', 0
  ),
  (
    'cnt-11', 'Story challenge sambung ayat', 'Instagram', 'Hiburan', 'Siap Tayang',
    '2026-10-13', '2026-10-18', '2026-10-17', 'Normal',
    'Helza', 'u-01', '', 'Dimas Akbar', 'Raka Pratama',
    'Format tanya jawab santai sambung ayat bersama asatidz muda di studio Yayasan Motivator Qur''an.',
    'Berapa ayat yang berhasil kamu sambung dengan benar? Share ke teman pengajianmu!',
    'Approved.',
    'https://www.instagram.com/reel/demo-ymq-sambung-ayat-raw',
    'https://drive.google.com/drive/folders/demo-ymq-sambung-ayat-raw',
    'https://drive.google.com/file/d/demo-ymq-sambung-ayat-final/view',
    '', '', 'Biasa', 0
  ),
  (
    'cnt-12', 'Di balik layar tim pengajar', 'YouTube', 'Hiburan', 'Dipublikasikan',
    '2026-10-06', '2026-10-12', '2026-10-12', 'Normal',
    'Helza', 'u-01', '', 'Nadia Putri', 'Raka Pratama',
    'Profil singkat keseharian pengajar tahfidz dan persiapan materi kelas daring.',
    'Mengenal lebih dekat para pengajar Yayasan Motivator Qur''an. Tonton selengkapnya di YouTube resmi kami.',
    'Sudah tayang sesuai jadwal.',
    'https://www.instagram.com/reel/demo-ymq-tim-pengajar-raw',
    'https://drive.google.com/drive/folders/demo-ymq-tim-pengajar-raw',
    'https://drive.google.com/file/d/demo-ymq-tim-pengajar-published/view',
    'https://www.youtube.com/watch?v=demo-ymq-tim-pengajar',
    '', 'Biasa', 0
  ),
  (
    'cnt-13', 'Usulan Reels: 3 Adab Membaca Al-Qur''an di Kantor', 'Semua Platform', 'Edukasi', 'Menunggu ACC Ketua',
    '2026-10-18', '2026-10-20', '2026-10-20', 'Normal',
    'Nadia Putri', 'u-02', 'Nadia Putri (Copywriter)', 'Nadia Putri', 'Raka Pratama',
    '', '',
    'Usulan konten ringan durasi 45 detik untuk pekerja kantoran, melibatkan Talent Didin dan Editor Raka.',
    'https://www.instagram.com/reel/demo-ref-adab-quran',
    '', '', '', '', 'Biasa', 0
  );

-- 5. Content Division Slots (Sesuai aturan buildDefaultAssignedTeam & hydrateInitialSlotStatuses)
INSERT IGNORE INTO content_division_slots (
  content_id, role_key, is_enabled, assignee_name, assignee_user_id,
  is_done, slot_state, deliverable_text, link_url, urgency_level, target_mode, catatan_revisi
) VALUES
  -- cnt-01 (Ide -> Copywriter todo, Talent & Editor locked)
  ('cnt-01', 'copywriter',   1, 'Nadia Putri',  'u-02', 0, 'todo',        '', '', 'Biasa', 'ketua', ''),
  ('cnt-01', 'talent',       1, 'Didin',        'u-07', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-01', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-01', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-02 (Carousel: Copywriter + Desain Grafis)
  ('cnt-02', 'copywriter',   1, 'Nadia Putri',  'u-02', 0, 'todo',        'Script: Draft pembuka kurikulum 2027', '', 'Biasa', 'ketua', ''),
  ('cnt-02', 'talent',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-02', 'editor',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-02', 'desainGrafis', 1, 'Dimas Akbar',  'u-04', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-03 (Seed urgensi PENTING menunggu ACC Ketua pada Copywriter)
  ('cnt-03', 'copywriter',   1, 'Nadia Putri',  'u-02', 0, 'waiting_acc', 'Script & Caption Testimoni alumni batch 12', '', 'Penting', 'ketua', ''),
  ('cnt-03', 'talent',       1, 'Didin',        'u-07', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-03', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-03', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-04 (Revisi Naskah -> catatan_revisi tersimpan HANYA di slot copywriter, brief_arahan tetap utuh)
  ('cnt-04', 'copywriter',   1, 'Nadia Putri',  'u-02', 0, 'revision',    'Slide 1-2 murojaah', '', 'Biasa', 'ketua', 'Tambahkan kutipan QS. Al-Qamar: 17 pada slide penutup.'),
  ('cnt-04', 'talent',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-04', 'editor',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-04', 'desainGrafis', 1, 'Dimas Akbar',  'u-04', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-05 (Siap Edit -> Copywriter & Talent done, Editor todo)
  ('cnt-05', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption Kuis interaktif tajwid', '', 'Biasa', 'ketua', ''),
  ('cnt-05', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage kuis tajwid', 'https://drive.google.com/drive/folders/demo-ymq-kuis-tajwid-raw', 'Biasa', 'ketua', ''),
  ('cnt-05', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'todo',        '', '', 'Biasa', 'ketua', ''),
  ('cnt-05', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-06 (Siap Edit -> Copywriter & Talent done, Editor todo)
  ('cnt-06', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption Weekend class teaser', '', 'Biasa', 'ketua', ''),
  ('cnt-06', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage weekend class', 'https://drive.google.com/drive/folders/demo-ymq-weekend-teaser-raw', 'Biasa', 'ketua', ''),
  ('cnt-06', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'todo',        '', '', 'Biasa', 'ketua', ''),
  ('cnt-06', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-07 (Siap Edit -> Copywriter & Talent done, Editor todo)
  ('cnt-07', 'copywriter',   1, 'Dimas Akbar',  'u-04', 1, 'done',        'Script & Caption Program unggulan', '', 'Biasa', 'ketua', ''),
  ('cnt-07', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage program unggulan', 'https://drive.google.com/drive/folders/demo-ymq-program-unggulan-raw', 'Biasa', 'ketua', ''),
  ('cnt-07', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'todo',        '', '', 'Biasa', 'ketua', ''),
  ('cnt-07', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-08 (Menunggu Review -> semua divisi aktif done)
  ('cnt-08', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption BTS Kajian Akbar', '', 'Biasa', 'ketua', ''),
  ('cnt-08', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage BTS Kajian', 'https://drive.google.com/drive/folders/demo-ymq-bts-kajian-raw', 'Biasa', 'ketua', ''),
  ('cnt-08', 'editor',       1, 'Raka Pratama', 'u-03', 1, 'done',        'Final Cut BTS Kajian v1', 'https://drive.google.com/file/d/demo-ymq-bts-kajian-final-v1/view', 'Biasa', 'ketua', ''),
  ('cnt-08', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-09 (Menunggu Review)
  ('cnt-09', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption Tadabbur Al-Mulk', '', 'Biasa', 'ketua', ''),
  ('cnt-09', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage Al-Mulk', 'https://drive.google.com/drive/folders/demo-ymq-almulk-raw', 'Biasa', 'ketua', ''),
  ('cnt-09', 'editor',       1, 'Siti Rahayu',  'u-05', 1, 'done',        'Final Cut Al-Mulk v2', 'https://drive.google.com/file/d/demo-ymq-almulk-final-v2/view', 'Biasa', 'ketua', ''),
  ('cnt-09', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-10 (Siap Tayang — Carousel)
  ('cnt-10', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption Tips menghafal pekerja', '', 'Biasa', 'ketua', ''),
  ('cnt-10', 'talent',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-10', 'editor',       0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-10', 'desainGrafis', 1, 'Dimas Akbar',  'u-04', 1, 'done',        'Carousel Final Tips Pekerja', 'https://drive.google.com/file/d/demo-ymq-tips-pekerja-final/view', 'Biasa', 'ketua', ''),
  -- cnt-11 (Siap Tayang)
  ('cnt-11', 'copywriter',   1, 'Dimas Akbar',  'u-04', 1, 'done',        'Script & Caption Sambung ayat', '', 'Biasa', 'ketua', ''),
  ('cnt-11', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage Sambung ayat', 'https://drive.google.com/drive/folders/demo-ymq-sambung-ayat-raw', 'Biasa', 'ketua', ''),
  ('cnt-11', 'editor',       1, 'Raka Pratama', 'u-03', 1, 'done',        'Final Cut Sambung ayat', 'https://drive.google.com/file/d/demo-ymq-sambung-ayat-final/view', 'Biasa', 'ketua', ''),
  ('cnt-11', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-12 (Dipublikasikan)
  ('cnt-12', 'copywriter',   1, 'Nadia Putri',  'u-02', 1, 'done',        'Script & Caption Tim pengajar', '', 'Biasa', 'ketua', ''),
  ('cnt-12', 'talent',       1, 'Didin',        'u-07', 1, 'done',        'Raw footage Tim pengajar', 'https://drive.google.com/drive/folders/demo-ymq-tim-pengajar-raw', 'Biasa', 'ketua', ''),
  ('cnt-12', 'editor',       1, 'Raka Pratama', 'u-03', 1, 'done',        'Final Published Video', 'https://drive.google.com/file/d/demo-ymq-tim-pengajar-published/view', 'Biasa', 'ketua', ''),
  ('cnt-12', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  -- cnt-13 (Menunggu ACC Ketua -> semua divisi locked)
  ('cnt-13', 'copywriter',   1, 'Nadia Putri',  'u-02', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-13', 'talent',       1, 'Didin',        'u-07', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-13', 'editor',       1, 'Raka Pratama', 'u-03', 0, 'locked',      '', '', 'Biasa', 'ketua', ''),
  ('cnt-13', 'desainGrafis', 0, '',             NULL,   0, 'locked',      '', '', 'Biasa', 'ketua', '');

-- 6. Media Assets (8 Aset Dummy Awal)
INSERT IGNORE INTO media_assets (
  asset_id, content_id, role_key, file_name, asset_category, mime_type,
  file_size_bytes, size_label, storage_path, external_url, project_title,
  uploader_name, uploader_initials, uploader_user_id, upload_date_label, is_approved
) VALUES
  ('ast-01', 'cnt-05', 'desainGrafis', 'Template_Carousel_YMQ_v3.psd', 'Gambar / Desain',   'image/vnd.adobe.photoshop',  4404019, '4.2 MB', '/uploads/Template_Carousel_YMQ_v3.psd', '#', 'Kuis interaktif tajwid praktis',          'Nadia Putri',  'NP', 'u-02', '14 Okt 2026', 1),
  ('ast-02', 'cnt-06', 'talent',       'RawFootage_WeekendClass.mp4',  'Video',             'video/mp4',                 327155712, '312 MB', '/uploads/RawFootage_WeekendClass.mp4',  '#', 'Weekend class teaser bersama santri',     'Raka Pratama', 'RP', 'u-03', '13 Okt 2026', 1),
  ('ast-03', 'cnt-02', 'direct',       'Brief_Kurikulum_2027.docx',    'Dokumen',           'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 38912, '38 KB', '/uploads/Brief_Kurikulum_2027.docx', '#', 'Update kurikulum 2027', 'Helza', 'HZ', 'u-01', '10 Okt 2026', 1),
  ('ast-04', 'cnt-08', 'desainGrafis', 'Thumbnail_BTS_Kajian.png',     'Gambar / Desain',   'image/png',                   1003520, '980 KB', '/uploads/Thumbnail_BTS_Kajian.png',     '#', 'Behind the scene persiapan kajian akbar', 'Nadia Putri',  'NP', 'u-02', '15 Okt 2026', 1),
  ('ast-05', 'cnt-03', 'copywriter',   'Panduan_Naskah_YMQ.docx',      'Dokumen',           'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 53248, '52 KB', '/uploads/Panduan_Naskah_YMQ.docx', '#', 'Testimoni alumni batch 12', 'Nadia Putri', 'NP', 'u-02', '12 Okt 2026', 1),
  ('ast-06', NULL,     'direct',       'Logo_Yayasan_YMQ_2026.ai',     'Gambar / Desain',   'application/postscript',      1887436, '1.8 MB', '/uploads/Logo_Yayasan_YMQ_2026.ai',     '#', 'Brand Guidelines YMQ',                    'Helza',        'HZ', 'u-01', '1 Sep 2026',  1),
  ('ast-07', 'cnt-01', 'desainGrafis', 'Banner_FlashSale_Tahsin.png',  'Gambar / Desain',   'image/png',                   2202009, '2.1 MB', '/uploads/Banner_FlashSale_Tahsin.png',  '#', 'Flash sale kelas tahsin batch baru',      'Dimas Akbar',  'DA', 'u-04', '16 Okt 2026', 1),
  ('ast-08', 'cnt-09', 'editor',       'BGM_Tadabbur_Akustik.mp3',     'Audio / Backsound', 'audio/mpeg',                  8808038, '8.4 MB', '/uploads/BGM_Tadabbur_Akustik.mp3',     '#', 'Refleksi pagi tadabbur Al-Mulk',          'Raka Pratama', 'RP', 'u-03', '5 Okt 2026',  1);

-- 7. Activity Logs (3 Aktivitas Awal)
INSERT IGNORE INTO activity_logs (
  activity_id, actor_user_id, actor_name, actor_initials, avatar_class, action_text, target_title, time_label
) VALUES
  ('act-1', 'u-02', 'Nadia Putri',  'NP', 'av-sage', 'mengirim naskah ke Siap Edit',         'Kuis interaktif tajwid praktis',         '12 menit lalu'),
  ('act-2', 'u-03', 'Raka Pratama', 'RP', 'av-lav',  'menempelkan output ke Menunggu Review', 'Behind the scene persiapan kajian akbar', '38 menit lalu'),
  ('act-3', 'u-01', 'Helza',        'HZ', 'av-sand', 'menyetujui konten untuk tayang',        'Tips menghafal efektif bagi pekerja',    '1 jam lalu');

-- 8. Notifications (5 Notifikasi Awal)
INSERT IGNORE INTO notifications (
  notification_id, notif_type, icon_glyph, title, body_text, time_label, is_read, target_route, target_role, content_id
) VALUES
  ('ntf-01', 'deadline', '⏰', 'Deadline hari ini',           'Weekend class teaser bersama santri berstatus Siap Edit membutuhkan hasil editan.', '08.00', 0, 'Manajemen tugas', 'Editor',     'cnt-06'),
  ('ntf-02', 'revision', '🔄', 'Revisi Naskah diminta',      'Helza meminta revisi naskah pada "Cara menjaga istiqomah menghafal" — tambah kutipan ayat.', '09.15', 0, 'Manajemen tugas', 'Copywriter', 'cnt-04'),
  ('ntf-03', 'task',     '🎬', 'Siap Edit untuk Editor',     'Nadia Putri menandai "Kuis interaktif tajwid praktis" sebagai Siap Edit.', '09.30', 0, 'Manajemen tugas', 'Editor',     'cnt-05'),
  ('ntf-04', 'approval', '👁', 'Menunggu Review Ketua Tim', 'Raka Pratama mengirim link output "Behind the scene persiapan kajian akbar".', '10.15', 0, 'Manajemen tugas', 'Ketua Tim',  'cnt-08'),
  ('ntf-05', 'publish',  '📡', 'Konten siap tayang',         '"Tips menghafal efektif bagi pekerja" disetujui oleh Helza.', '11.30', 1, 'Kalender konten', 'all',        'cnt-10');

-- 9. Chat Rooms (3 Channel Utama + 1 Grup Kustom Awal)
INSERT IGNORE INTO chat_rooms (
  room_id, room_kind, room_name, room_title, room_description, created_by_user_id, created_by_name
) VALUES
  ('umum-tim',       'channel', '#umum-tim',             'Koordinasi Harian Tim',      'Sinkronisasi jadwal tayang, prioritas mingguan, dan pengumuman operasional tim kreatif.', 'u-01', 'Helza'),
  ('ide-konten',     'channel', '#ide-konten',           'Brainstorming & Naskah',     'Diskusi ide hook, sudut pandang dakwah, riset tren TikTok/IG/YouTube, dan copywriting.',  'u-01', 'Helza'),
  ('revisi-editing', 'channel', '#revisi-editing',       'Produksi & Revisi Editing',  'Catatan potongan video, audio, teks layar, dan konfirmasi hasil final sebelum approval.', 'u-01', 'Helza'),
  ('grp-doc-event',  'group',   'Tim Dokumentasi Event', '5 anggota',                  'Koordinasi liputan foto, video mentah, dan audio dokumentasi kajian/event YMQ.',          'u-01', 'Helza');

INSERT IGNORE INTO chat_room_members (room_id, member_email, user_id) VALUES
  ('grp-doc-event', 'ketua@tim.com',      'u-01'),
  ('grp-doc-event', 'copywriter@tim.com', 'u-02'),
  ('grp-doc-event', 'talent@tim.com',     'u-07'),
  ('grp-doc-event', 'editor@tim.com',     'u-03'),
  ('grp-doc-event', 'desain@tim.com',     'u-04');

-- 10. Chat Messages (9 Pesan Awal) & Read Receipts
INSERT IGNORE INTO chat_messages (
  message_id, room_id, sender_user_id, sender_name, sender_email,
  sender_initials, sender_role, sender_avatar_class, body_text, sent_time_label
) VALUES
  ('msg-01', 'umum-tim',       'u-01', 'Helza',        'ketua@tim.com',      'HZ', 'Ketua Tim',  'av-sand', 'Assalamu''alaikum tim! Reminder target minggu ini: konten "Update kurikulum 2027" dan "Weekend class teaser" kita kunci sebelum Jumat jam 16.00 ya.', '09:05'),
  ('msg-02', 'umum-tim',       'u-02', 'Nadia Putri',  'copywriter@tim.com', 'NP', 'Copywriter', 'av-sage', 'Wa''alaikumussalam Kak Helza! Siap, draft 6 slide carousel Kurikulum 2027 sedang saya finalisasi caption-nya. Siang ini langsung saya pindahkan ke status Siap Edit.', '09:12'),
  ('msg-03', 'umum-tim',       'u-03', 'Raka Pratama', 'editor@tim.com',     'RP', 'Editor',     'av-lav',  'Siap mantap! Raw footage Weekend Class juga sudah saya rapikan di folder Drive. Begitu naskah Nadia masuk antrean Siap Edit, langsung saya gas potong.', '09:18'),
  ('msg-04', 'ide-konten',     'u-02', 'Nadia Putri',  'copywriter@tim.com', 'NP', 'Copywriter', 'av-sage', 'Untuk "Flash sale kelas tahsin batch baru" di TikTok, gimana kalau 3 detik pertama pakai hook pertanyaan: "Sering ragu panjang-pendek mad pas baca Al-Qur''an?"', '10:02'),
  ('msg-05', 'ide-konten',     'u-01', 'Helza',        'ketua@tim.com',      'HZ', 'Ketua Tim',  'av-sand', 'Hook-nya sangat relevan dan hangat! Tambahkan 1 kutipan testimoni singkat alumni batch 12 di pertengahan biar kepercayaan calon santri makin kuat.', '10:09'),
  ('msg-06', 'ide-konten',     'u-03', 'Raka Pratama', 'editor@tim.com',     'RP', 'Editor',     'av-lav',  'Setuju banget! Nanti di bagian hook saya kasih kinetic typography warna gold + BGM akustik biar feel-nya clean dan modern.', '10:15'),
  ('msg-07', 'revisi-editing', 'u-03', 'Raka Pratama', 'editor@tim.com',     'RP', 'Editor',     'av-lav',  'Halo Kak Helza & Nadia, cut pertama "Weekend class teaser bersama santri" sudah saya tempel tautan preview-nya. Boleh dicek pacing transisi detik 0:15–0:25 ya.', '10:34'),
  ('msg-08', 'revisi-editing', 'u-01', 'Helza',        'ketua@tim.com',      'HZ', 'Ketua Tim',  'av-sand', 'Sudah saya tonton Raka, visualnya keren! Minta tolong naikkan volume vokal narator +3dB di detik 0:18 dan perjelas subtitle CTA di akhir ya.', '10:41'),
  ('msg-09', 'revisi-editing', 'u-02', 'Nadia Putri',  'copywriter@tim.com', 'NP', 'Copywriter', 'av-sage', 'Untuk teks CTA penutupnya bisa pakai: "Daftar kelas weekend sekarang — link di bio!" biar ringkas dan langsung terbaca.', '10:47');

INSERT IGNORE INTO chat_message_reads (message_id, reader_email) VALUES
  ('msg-01', 'ketua@tim.com'),
  ('msg-01', 'copywriter@tim.com'),
  ('msg-01', 'editor@tim.com'),
  ('msg-02', 'copywriter@tim.com'),
  ('msg-02', 'ketua@tim.com'),
  ('msg-03', 'editor@tim.com'),
  ('msg-04', 'copywriter@tim.com'),
  ('msg-04', 'ketua@tim.com'),
  ('msg-05', 'ketua@tim.com'),
  ('msg-06', 'editor@tim.com'),
  ('msg-07', 'editor@tim.com'),
  ('msg-07', 'ketua@tim.com'),
  ('msg-08', 'ketua@tim.com'),
  ('msg-09', 'copywriter@tim.com');

-- 11. Report Snapshots (Platform, Member & Period)
INSERT IGNORE INTO report_platform_snapshots (period_label, platform_name, planned_count, done_count, late_count, completion_rate) VALUES
  ('Okt 2026', 'Instagram', 22, 14, 2, 64),
  ('Okt 2026', 'TikTok',    14,  8, 1, 57),
  ('Okt 2026', 'YouTube',   12,  6, 1, 50);

INSERT IGNORE INTO report_member_snapshots (period_label, member_display, initials, avatar_class, done_count, ontime_count, late_count, ontime_rate) VALUES
  ('Okt 2026', 'Helza (Ketua Tim)',        'HZ', 'av-sand',  7,  7, 0, 100),
  ('Okt 2026', 'Nadia Putri (Copywriter)', 'NP', 'av-sage', 10,  9, 1,  90),
  ('Okt 2026', 'Raka Pratama (Editor)',    'RP', 'av-lav',   9,  7, 2,  78),
  ('Okt 2026', 'Dimas Akbar (Copywriter)', 'DA', 'av-taupe', 6,  5, 1,  83);

INSERT IGNORE INTO report_period_snapshots (period_label, display_order, total_planned, total_done) VALUES
  ('Jul 2026', 1, 36, 28),
  ('Agu 2026', 2, 40, 32),
  ('Sep 2026', 3, 44, 30),
  ('Okt 2026', 4, 48, 28);

