# Backend PRD — Yayasan Motivator Qur'an Content Operations (StudioFlow)

**Versi:** 1.0 · **Status:** Phase 0 (Menunggu Persetujuan SOT)  
**Tech Stack Disetujui:** Node.js + Express.js + MySQL 8+ (`mysql2/promise` — **tanpa ORM**)  
**Referensi Skema:** `sot_backend/database/demoData.sql`  
**Referensi Frontend:** `docs/PRD.md`, `docs/UI_GUIDELINE.md`, `src/data/mockData.js`

---

## 1. Product Vision
Membangun layanan REST API backend yang andal, aman, dan modular untuk menggantikan seluruh penyimpanan sementara front-end (`localStorage` & `IndexedDB`) pada aplikasi **Yayasan Motivator Qur'an — Content Operations (StudioFlow)**. Backend ini menjadi sumber kebenaran tunggal (*single source of truth*) bagi autentikasi **Invite-Only RBAC 5 Peran**, kalender konten dinamis, alur produksi 8 tahap dengan mekanisme **Estafet 2-Tahap**, **Recall Otomatis saat Revisi**, **Undo ACC (`Kembalikan Alur`)**, pemisahan permanen **Brief Asli vs Catatan Revisi**, penyimpanan **Multi-File Media** (Video/Gambar/Audio), notifikasi tertarget, komunikasi tim (Channel, Grup Kustom, DM 1-on-1), serta laporan kinerja tim kreatif.

## 2. Problem Statement
Saat ini aplikasi front-end telah lengkap secara interaksi UI, namun masih memiliki keterbatasan operasional:
1. Seluruh data konten, jadwal, notifikasi, dan chat hanya tersimpan di `localStorage` per browser sehingga tidak tersinkronisasi antar perangkat anggota tim.
2. Autentikasi Invite-Only dan kontrol akses RBAC masih berupa simulasi client-side tanpa hashing password nyata (`bcrypt`) maupun token sesi server (`JWT`).
3. File media (video mentah, desain, audio) tersimpan di `IndexedDB` lokal sehingga tidak dapat diakses lintas anggota (misal Talent → Editor → Ketua Tim) di perangkat berbeda.
4. Laporan kinerja & metrik alur produksi belum diagregasi dari transaksi database relasional yang persisten.

## 3. Goals & Non-Goals

### Goals
- Menyediakan autentikasi **Invite-Only** nyata (`POST /auth/login`, `POST /auth/activate`, `GET /auth/me`) dengan `bcrypt` password hashing dan `JWT Bearer` token serta middleware RBAC 5 peran (`Ketua Tim`, `Copywriter`, `Talent`, `Editor`, `Desain Grafis`).
- Mengelola seluruh entitas operasional dalam MySQL 8+ menggunakan raw SQL terparameterisasi (`mysql2/promise`) dan transaksi ACID pada mutasi multi-tabel (ACC, Revisi+Recall, Undo ACC, Batch ACC, Publikasi).
- Menjaga pemisahan permanen antara `brief_arahan` (konten asli) dan `catatan_revisi` (khusus divisi yang direvisi).
- Mendukung unggah banyak file sekaligus (*multi-file upload* tanpa batas jumlah tetap) untuk Video, Gambar/Desain, dan Audio/Backsound serta sinkronisasi otomatis media ter-ACC ke katalog **Aset & File**.
- Menyediakan endpoint lengkap untuk **Diskusi Tim** (Channel Utama, Grup Kustom, DM 1-on-1, read-receipts) dan **Laporan Evaluasi** khusus Ketua Tim.

### Non-Goals (Di Luar Lingkup Versi 1.0)
- Tidak menggunakan ORM (`Prisma`, `Sequelize`, `TypeORM`, `Knex`).
- Tidak membangun server signaling/SFU WebRTC khusus untuk panggilan suara/video (fitur Meeting Room frontend tetap memanfaatkan browser WebRTC lokal hingga fase real-time berikutnya disetujui).
- Tidak membangun integrasi auto-posting ke API resmi Instagram/TikTok/YouTube.
- Tidak membangun layanan pengiriman email SMTP produksi atau push notification mobile (notifikasi disajikan melalui REST polling/endpoint).

## 4. Target Consumer / Actor & Matriks RBAC
Konsumen utama adalah aplikasi web SPA front-end (Vite) yang beroperasi dengan 5 peran inti:

| Peran (`member_role`) | Hak Akses Utama | Pembatasan Server-Side |
|---|---|---|
| **Ketua Tim (Super Admin)** | Akses penuh seluruh modul: Manajemen Tim (Invite/Edit Role/Hapus), Buat & ACC Jadwal, Papan 8 Tahap, ACC Satuan/Massal, Revisi (+ Recall), Undo ACC (`Kembalikan Alur`), Publikasi Live Link, Aset, Diskusi, & Laporan | Tidak boleh menghapus akun Ketua Tim miliknya sendiri yang sedang aktif |
| **Copywriter** | Dashboard, Kalender (ajukan usulan), Papan 4 Kolom pribadi, isi `script_text`/`caption_text`, estafet 2-tahap + urgensi, Aset, Notifikasi tertarget, Diskusi (Channel/Grup/DM) | Ditolak `403` pada `/users` (Manajemen Tim), `/reports`, ACC/Recall/Undo Ketua, & Publikasi |
| **Talent** | Dashboard, Kalender (ajukan usulan), Papan 4 Kolom pribadi, unggah multi-file raw footage/audio & link, estafet 2-tahap + urgensi, Aset, Notifikasi, Diskusi | Ditolak `403` pada `/users`, `/reports`, ACC/Recall/Undo Ketua, & Publikasi |
| **Editor** | Dashboard, Kalender (ajukan usulan), Papan 4 Kolom pribadi, baca naskah & bahan mentah Talent, unggah multi-file hasil edit & link, estafet 2-tahap, Aset, Notifikasi, Diskusi | Ditolak `403` pada `/users`, `/reports`, ACC/Recall/Undo Ketua, & Publikasi |
| **Desain Grafis** | Dashboard, Kalender (ajukan usulan), Papan 4 Kolom pribadi, unggah multi-file desain/thumbnail/carousel & link, estafet 2-tahap, Aset, Notifikasi, Diskusi | Ditolak `403` pada `/users`, `/reports`, ACC/Recall/Undo Ketua, & Publikasi |

## 5. Database Schema Overview
Skema relasional didefinisikan penuh pada `sot_backend/database/demoData.sql` (MySQL 8+, `InnoDB`, `utf8mb4_unicode_ci`) terdiri dari **16 tabel**:
1. `users` — Akun tim, kredensial hash, peran RBAC, status Invite-Only (`Menunggu Aktivasi`, `Aktif`, `Tidak aktif`).
2. `workspace_configs` — Konfigurasi operasional workspace (nama organisasi, zona waktu, batas ukuran upload, kebijakan invite-only).
3. `workspace_options` — Opsi dinamis platform, kategori konten, dan roster nama personel per divisi.
4. `content_items` — Entitas inti konten (jadwal produksi/publikasi, `brief_arahan`, script/caption, URL referensi/raw/output/live, urgensi, metadata tahap sebelumnya).
5. `content_division_slots` — Status kerja per divisi (`copywriter`, `talent`, `editor`, `desainGrafis`), penerima estafet 2-tahap, dan `catatan_revisi` terpisah.
6. `content_stage_history` — Tumpukan riwayat perpindahan tahap untuk fitur **Undo ACC (`Kembalikan Alur`)**.
7. `media_assets` — Metadata berkas multi-file (Video, Gambar/Desain, Audio/Backsound, Dokumen) terhubung ke konten/divisi maupun unggahan langsung.
8. `activity_logs` — Jejak aktivitas terbaru tim pada dashboard.
9. `notifications` — Notifikasi bertarget peran/pengguna (deadline, tugas baru, estafet, revisi, recall, undo ACC, publikasi).
10. `chat_rooms` — Ruang diskusi (`channel`, `group`, `dm`).
11. `chat_room_members` — Daftar keanggotaan grup kustom dan pasangan DM 1-on-1.
12. `chat_messages` — Riwayat pesan diskusi tim.
13. `chat_message_reads` — Status baca per pesan per email pengguna (menghitung badge *unread* akurat).
14. `report_platform_snapshots` — Snapshot performa per platform.
15. `report_member_snapshots` — Snapshot ketepatan waktu per anggota.
16. `report_period_snapshots` — Snapshot tren produksi bulanan.

## 6. Functional Requirements (FR)

- **FR-01 — Health & Config Check:** Menyediakan `GET /api/v1/health` untuk memverifikasi status server Express dan konektivitas pool MySQL (`SELECT 1`).
- **FR-02 — Invite-Only Authentication & Session:**
  - `POST /api/v1/auth/login`: Validasi email + password terhadap `users` (`bcrypt.compare`); hanya izinkan `account_status = 'Aktif'`; kembalikan JWT Bearer + profil & izin RBAC. Email belum terdaftar wajib mengembalikan pesan exact: `"Email belum terdaftar. Hubungi Ketua Tim untuk mendapatkan akses."`
  - `POST /api/v1/auth/activate`: Validasi email praregistrasi dengan `account_status = 'Menunggu Aktivasi'`, simpan `full_name`, `initials`, `password_hash` (min 6 karakter), ubah status ke `Aktif`, dan catat log aktivitas + notifikasi.
  - `GET /api/v1/auth/me` & `POST /api/v1/auth/logout`: Ambil sesi aktif dan tutup sesi klien.
- **FR-03 — Manajemen Tim (Khusus Ketua Tim):**
  - Daftar anggota, undang email baru (`member_role` dari 4 divisi non-Ketua, default `Menunggu Aktivasi`), ubah role/status anggota, dan hapus anggota (blokir penghapusan akun Ketua Tim sendiri + fallback reassignment pada konten terkait).
- **FR-04 — Opsi Dinamis Workspace (Platform, Kategori & Roster Personel):**
  - Ambil & tambah platform kustom, kategori kustom, serta nama personel baru per divisi (`workspace_options`).
- **FR-05 — Dashboard & Ringkasan Statistik:**
  - `GET /api/v1/dashboard/overview`: Menghitung KPI utama (`planned`, `inProduction`, `completed`, `overdue`), jadwal tayang terdekat, tugas prioritas sesuai peran aktif, dan 6 aktivitas terbaru.
- **FR-06 — Kalender Konten & CRUD Konten Terpadu:**
  - Buat konten baru: Ketua Tim langsung menjadwalkan (status otomatis mengikuti divisi aktif pertama dan membuka `slot_state = 'todo'`), sedangkan Anggota Tim mengajukan usulan (`Menunggu ACC Ketua`, seluruh slot `locked`).
  - Simpan `brief_arahan` secara permanen saat pembuatan; dukung filter bulan/platform/kategori/status, ubah metadata (Ketua Tim), ACC/Tolak usulan jadwal, dan hapus konten permanen.
- **FR-07 — Alur Produksi 5 Peran (8 Kolom Ketua vs 4 Kolom Anggota):**
  - Papan Ketua Tim menampilkan 8 tahap end-to-end + ringkasan 6 metrik (`Belum Diproses`, `Sedang Diproses`, `Kiriman Urgensi PENTING`, `Perlu Pantau / ACC Ketua`, `Siap Tayang`, `Sudah Tayang`).
  - Papan Anggota Tim menampilkan 4 kolom fokus (`Tugas Baru`, `Menunggu ACC`, `Revisi`, `Selesai`) + ringkasan 4 metrik (`Belum Proses`, `Sedang Proses`, `Revisi`, `Selesai`), dengan *upstream gating* (divisi hilir tidak melihat tugas berstatus `locked`).
- **FR-08 — Pengiriman Kerja Fleksibel (2-Tahap Estafet + Urgensi + Tembusan Ketua):**
  - Anggota mengirim hasil kerja (`script_text`/`caption_text` untuk Copywriter; `attachments[]` multi-file dan/atau `link_url` untuk Talent/Editor/Desain Grafis).
  - Pilihan tujuan: `target_mode = 'ketua'` (Wajib ACC) atau `target_mode = 'direct'` + `direct_target_key` (divisi) + `direct_target_assignee` (nama personel spesifik) + `urgency_level` (`Biasa`, `Sedang`, `Penting`).
  - Estafet langsung otomatis mengaktifkan `slot_state = 'todo'` pada divisi tujuan, mencatat riwayat tahap, mengirim notifikasi ke penerima spesifik, dan tetap memunculkan tembusan + urgensi di papan Ketua Tim.
- **FR-09 — Keputusan Ketua Tim (ACC Satuan, ACC Massal Per Kolom, Revisi + Recall Otomatis, Undo ACC, & Publikasi):**
  - **ACC & Lanjutkan (Satuan & Batch Per Kolom):** Tanpa wajib catatan; menyimpan snapshot ke `content_stage_history`, menandai slot `done`, meloloskan seluruh `media_assets` divisi menjadi `is_approved = 1`, dan membuka `todo` pada divisi berikutnya (atau `Menunggu Review` → `Siap Tayang`).
  - **Revisi + Recall Otomatis:** Wajib mengisi `revision_note`; menyimpan **hanya** ke `content_division_slots.catatan_revisi` (tidak pernah menimpa `content_items.brief_arahan`); mengembalikan slot ke `revision`, menarik otomatis (`locked`) seluruh divisi downstream yang terlanjur menerima estafet, serta mengirim notifikasi merah ke pengirim dan peringatan penundaan ke divisi downstream yang ditarik.
  - **Undo ACC (`↩ Kembalikan Alur`):** Memundurkan konten ke `previous_stage` berdasarkan `content_stage_history` (atau fallback urutan tahap), mengaktifkan kembali `todo` pada tahap sebelumnya, menarik estafet dari tahap sesudahnya (`locked`), dan mengirim notifikasi pembatalan ACC sementara.
  - **Publikasi Akhir:** Memindahkan konten `Siap Tayang` → `Dipublikasikan` beserta `live_post_url`.
- **FR-10 — Manajemen Aset & Multi-File Upload:**
  - Mendukung unggah banyak file sekaligus (`multipart/form-data`, tanpa batas jumlah file artifisial) untuk Video, Gambar/Desain, Audio/Backsound, dan Dokumen; filter kategori & pencarian; streaming preview/unduh berkas; hapus berkas.
- **FR-11 — Notifikasi Tertarget:**
  - Daftar notifikasi terfilter berdasarkan `target_role` / `target_user_id` (Ketua Tim melihat seluruh notifikasi), tandai satu dibaca, dan tandai semua dibaca.
- **FR-12 — Diskusi Tim (Channel, Grup Kustom & DM 1-on-1):**
  - Daftar 3 channel utama, grup kustom sesuai keanggotaan, dan daftar kontak DM 1-on-1; buat grup baru (`POST /api/v1/chat/groups`); buka/buat ruang DM deterministik (`dm::<emailA>__<emailB>`); kirim pesan; tandai ruang telah dibaca (`chat_message_reads`); hitung total *unread* terisolasi per peserta.
- **FR-13 — Laporan & Evaluasi (Khusus Ketua Tim):**
  - Menyediakan metrik agregat real-time & snapshot per platform, anggota tim, dan periode bulanan (`GET /api/v1/reports/summary`).

## 7. Non-Functional Requirements (NFR)
1. **Keamanan Query (Anti SQL Injection):** 100% query database wajib menggunakan *parameterized queries* (`?` placeholders) via `mysql2/promise`. Dilarang keras melakukan string concatenation / template literal variabel user ke dalam string SQL.
2. **Integritas Transaksi (ACID):** Seluruh mutasi multi-tabel (aktivasi akun, create konten + 4 slot, submit estafet + notifikasi + history, ACC/Batch ACC + approve aset, Revisi + Recall + notifikasi, Undo ACC, hapus user + reassignment) wajib dibungkus transaksi eksplisit (`conn.beginTransaction()`, `conn.commit()`, `conn.rollback()` + `conn.release()` di `finally`).
3. **Format Respons Seragam:** Seluruh endpoint mengembalikan envelope JSON konsisten: `{ success, message, data, meta }` (atau `{ success: false, message, error_code, errors }` untuk kegagalan).
4. **Error Handling Terpusat:** Menggunakan custom `AppError` dan global Express error middleware tanpa membocorkan stack trace atau detail SQL internal pada mode produksi (`NODE_ENV=production`).
5. **Keamanan Autentikasi & Upload:** Password di-hash menggunakan `bcrypt` (cost >= 10), JWT ditandatangani dengan `JWT_SECRET` dari `.env`, validasi MIME & ekstensi berkas pada upload media, serta CORS terkonfigurasi ke origin frontend yang diizinkan.
6. **Performa & Indeksasi:** Seluruh kolom filter utama (`workflow_status`, `pub_date`, `role_key`, `slot_state`, `room_id`, `target_role`) telah terindeks dan menggunakan `mysql2` connection pool (`connectionLimit >= 10`).

