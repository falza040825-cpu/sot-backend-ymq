# Backend Implementation Plan — Yayasan Motivator Qur'an Content Operations

**Versi:** 1.0 · **Status:** Phase 0 (SOT Preparation — Menunggu Persetujuan)  
**Stack Terkunci:** Node.js (ESM) + Express.js + MySQL 8+ (`mysql2/promise`, **tanpa ORM**)  
**Prinsip Utama:** *Phase-Gated Delivery* — wajib berhenti dan meminta persetujuan eksplisit pengguna setelah menyelesaikan setiap phase.

---

## 1. Arsitektur Folder Modular Backend
Seluruh kode aplikasi backend akan dibangun di dalam folder `backend/` (terpisah dari front-end Vite) dengan pemisahan layer ketat (**Routes → Middleware → Controllers → Services → Repositories → MySQL Pool**):

```text
backend/
├── .env.example                  # Template variabel lingkungan (PORT, DB_*, JWT_*, UPLOAD_DIR)
├── package.json                  # Dependencies minimal: express, mysql2, bcryptjs, jsonwebtoken, cors, dotenv, multer, helmet
├── src/
│   ├── server.js                 # Entry point HTTP server & graceful shutdown pool DB
│   ├── app.js                    # Inisialisasi Express, global middlewares, mount /api/v1, error handler
│   ├── config/
│   │   ├── env.js                # Loader & validator variabel .env
│   │   └── db.js                 # mysql2/promise connection pool + helper withTransaction()
│   ├── middleware/
│   │   ├── authMiddleware.js     # Verifikasi JWT Bearer & inject req.user
│   │   ├── rbacMiddleware.js     # Guard requireRoles(['Ketua Tim', ...])
│   │   ├── uploadMiddleware.js   # Multer disk storage multi-file (Video/Gambar/Audio/Dokumen)
│   │   ├── validateMiddleware.js # Validasi payload request & sanitasi dasar
│   │   └── errorMiddleware.js    # 404 handler & global AppError formatter
│   ├── repositories/             # Khusus raw SQL parameterized (mysql2/promise), ZERO business logic
│   │   ├── userRepository.js
│   │   ├── optionRepository.js
│   │   ├── contentRepository.js
│   │   ├── slotRepository.js
│   │   ├── historyRepository.js
│   │   ├── assetRepository.js
│   │   ├── activityRepository.js
│   │   ├── notificationRepository.js
│   │   ├── chatRepository.js
│   │   └── reportRepository.js
│   ├── services/                 # Business logic, aturan RBAC, transaksi ACID lintas repository
│   │   ├── authService.js
│   │   ├── userService.js
│   │   ├── optionService.js
│   │   ├── dashboardService.js
│   │   ├── contentService.js
│   │   ├── pipelineService.js    # Estafet 2-tahap, ACC/Batch ACC, Revisi+Recall, Undo ACC, Publikasi
│   │   ├── assetService.js
│   │   ├── notificationService.js
│   │   ├── chatService.js
│   │   └── reportService.js
│   ├── controllers/              # Parse req -> panggil service -> kembalikan response envelope
│   │   ├── healthController.js
│   │   ├── authController.js
│   │   ├── userController.js
│   │   ├── optionController.js
│   │   ├── dashboardController.js
│   │   ├── contentController.js
│   │   ├── pipelineController.js
│   │   ├── assetController.js
│   │   ├── notificationController.js
│   │   ├── chatController.js
│   │   └── reportController.js
│   ├── routes/                   # Registrasi endpoint REST /api/v1/*
│   │   ├── index.js
│   │   ├── healthRoutes.js
│   │   ├── authRoutes.js
│   │   ├── userRoutes.js
│   │   ├── optionRoutes.js
│   │   ├── dashboardRoutes.js
│   │   ├── contentRoutes.js
│   │   ├── pipelineRoutes.js
│   │   ├── assetRoutes.js
│   │   ├── notificationRoutes.js
│   │   ├── chatRoutes.js
│   │   └── reportRoutes.js
│   └── utils/
│       ├── appError.js           # Kelas AppError(statusCode, message, errorCode, errors)
│       ├── response.js           # Helper sendSuccess() & sendError() envelope seragam
│       ├── roleConstants.js      # Konstanta 5 peran, 8 tahap Ketua, 4 kolom Anggota, status kanonik
│       └── seedRunner.js         # Skrip CLI opsional untuk seed demoData.sql + hash password demo bcrypt
└── uploads/                      # Direktori penyimpanan media lokal (di-ignore di git)
```

---

## 2. Tahapan Implementasi (*Phase-Gated*)

### Phase 0 — Source of Truth (SOT) & Konversi SQL *(Aktif Sekarang)*
**Tujuan:** Menetapkan seluruh kontrak produk, skema MySQL, spesifikasi API, aturan agen, dan prompt eksekusi sebelum satu baris kode backend ditulis.
- **Deliverables:**
  1. `sot_backend/database/demoData.sql`
  2. `sot_backend/docs/prd.md`
  3. `sot_backend/docs/implementation_plan.md`
  4. `sot_backend/docs/API_SPECH.md`
  5. `sot_backend/agent.md`
  6. `EXECUTION_PROMPT_BACKEND_PHASE_1.md`
- **Gate Approval:** Berhenti total; jangan buat `backend/package.json` atau `backend/src/*.js` sampai pengguna menyetujui SOT Phase 0.

---

### Phase 1 — Project Foundation, Database Pool & Health Check
**Tujuan:** Menyiapkan fondasi Express.js, koneksi MySQL pool `mysql2/promise`, utilitas transaksi & error handling, serta memastikan skema `demoData.sql` berjalan mulus.
- **Scope:**
  - Setup `backend/package.json`, `.env.example`, `src/config/env.js`, `src/config/db.js` (termasuk `withTransaction`).
  - Setup `src/utils/appError.js`, `src/utils/response.js`, `src/utils/roleConstants.js`, dan `src/middleware/errorMiddleware.js`.
  - Setup `src/app.js`, `src/server.js`, `src/routes/index.js`, `src/routes/healthRoutes.js`, `src/controllers/healthController.js`.
  - Implementasi `GET /api/v1/health` (cek koneksi DB `SELECT 1` + statistik tabel inti).
  - Setup `src/utils/seedRunner.js` untuk mengimpor `demoData.sql` dan mengisi hash bcrypt nyata untuk 7 akun demo.
- **Verifikasi:** Server menyala tanpa error, `GET /api/v1/health` mengembalikan `200 OK` dengan status database `connected`.
- **Gate Approval:** Berhenti & tunggu persetujuan pengguna sebelum masuk Phase 2.

---

### Phase 2 — Invite-Only Authentication, RBAC Middleware & Dashboard Overview
**Tujuan:** Mengaktifkan autentikasi JWT nyata, aktivasi akun Invite-Only, manajemen tim khusus Ketua Tim, opsi dinamis, dan ringkasan Dashboard.
- **Scope:**
  - `authMiddleware.js` (JWT verify) & `rbacMiddleware.js` (`requireRoles`).
  - Modul **Auth:** `POST /api/v1/auth/login`, `POST /api/v1/auth/activate`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`.
  - Modul **Users / Manajemen Tim (Ketua Tim only):** `GET /api/v1/users`, `POST /api/v1/users/invite`, `PATCH /api/v1/users/:userId`, `DELETE /api/v1/users/:userId`.
  - Modul **Workspace Options:** `GET /api/v1/options`, `POST /api/v1/options/platforms`, `POST /api/v1/options/categories`, `POST /api/v1/options/roster`.
  - Modul **Dashboard:** `GET /api/v1/dashboard/overview`.
- **Verifikasi:** Uji skenario Invite-Only (tolak email belum terdaftar dengan pesan exact, tolak login sebelum aktivasi, aktivasi akun baru → login sukses, blokir `403` akses `/users` dari Copywriter/Editor/Talent/Desain Grafis).
- **Gate Approval:** Berhenti & tunggu persetujuan pengguna sebelum masuk Phase 3.

---

### Phase 3 — Kalender Konten & Alur Produksi 5-Peran (Core Workflow Engine)
**Tujuan:** Membangun mesin produksi konten end-to-end dengan transaksi ACID penuh.
- **Scope:**
  - Modul **Contents / Kalender:** `GET /api/v1/contents`, `GET /api/v1/contents/:id`, `POST /api/v1/contents` (Ketua langsung aktif vs Anggota usulan `Menunggu ACC Ketua`), `PATCH /api/v1/contents/:id`, `DELETE /api/v1/contents/:id`, `POST /api/v1/contents/:id/proposal/approve`, `POST /api/v1/contents/:id/proposal/reject`.
  - Modul **Pipeline / Alur Produksi:**
    - `GET /api/v1/pipeline/board` (8 kolom + 6 metrik untuk Ketua Tim; 4 kolom + 4 metrik untuk Anggota Tim).
    - `POST /api/v1/pipeline/:id/submit` (kerja fleksibel, estafet 2-tahap divisi → personel spesifik, urgensi, tembusan Ketua).
    - `POST /api/v1/pipeline/:id/approve` (ACC satuan tanpa wajib catatan + sinkron media approved).
    - `POST /api/v1/pipeline/batch-approve` (ACC massal per kolom independen).
    - `POST /api/v1/pipeline/:id/revise` (wajib catatan revisi, **hanya** ke `catatan_revisi` divisi terkait tanpa menyentuh `brief_arahan`, + **Recall Otomatis** seluruh divisi downstream + notifikasi tertarget).
    - `POST /api/v1/pipeline/:id/undo` (**Kembalikan Alur / Undo ACC** menggunakan `content_stage_history` + tarik estafet + notifikasi pembatalan ACC sementara).
    - `POST /api/v1/pipeline/:id/publish` (`Siap Tayang` → `Dipublikasikan` + `live_post_url`).
- **Verifikasi:** Uji transaksi penuh siklus hidup konten (Buat → Estafet 2-Tahap → Revisi+Recall → Cek `brief_arahan` utuh → Batch ACC → Undo ACC → ACC Ulang → Publikasi).
- **Gate Approval:** Berhenti & tunggu persetujuan pengguna sebelum masuk Phase 4.

---

### Phase 4 — Multi-File Media Assets, Notifications, Diskusi Tim & Laporan
**Tujuan:** Melengkapi seluruh modul pendukung ruang kerja.
- **Scope:**
  - Modul **Media Assets:** `uploadMiddleware.js` (`multer` multi-file Video/Gambar/Audio/Dokumen), `GET /api/v1/assets`, `POST /api/v1/assets/upload`, `GET /api/v1/assets/:assetId/download`, `DELETE /api/v1/assets/:assetId`.
  - Modul **Notifications:** `GET /api/v1/notifications` (terfilter peran/user), `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`.
  - Modul **Diskusi Tim (Chat):** `GET /api/v1/chat/rooms` (3 bagian: Channel Utama, Grup Kustom, DM 1-on-1 + unread counts), `POST /api/v1/chat/groups`, `POST /api/v1/chat/dm`, `GET /api/v1/chat/rooms/:roomId/messages`, `POST /api/v1/chat/rooms/:roomId/messages`, `POST /api/v1/chat/rooms/:roomId/read`.
  - Modul **Reports (Ketua Tim only):** `GET /api/v1/reports/summary` (gabungan agregasi live SQL + snapshot historis platform/anggota/periode).
- **Verifikasi:** Uji batch upload 4 tipe file sekaligus, sinkronisasi ACC ke `/assets`, isolasi unread DM 1-on-1, pembuatan grup baru, dan guard `403` pada `/reports` untuk non-Ketua.
- **Gate Approval:** Berhenti & tunggu persetujuan pengguna sebelum masuk Phase 5.

---

### Phase 5 — Final Verification, Security Audit & Frontend Integration Readiness
**Tujuan:** Pengujian integrasi menyeluruh, audit keamanan SQL & RBAC, dan kesiapan integrasi front-end.
- **Scope:**
  - Audit seluruh repository: 0 ORM, 0 string concatenation pada SQL, semua mutasi kritis dalam transaksi ACID.
  - Uji beban & edge cases (duplikat email, invalid ENUM, file oversize, rollback saat query gagal, 401/403/404/422 konsisten).
  - Siapkan dokumentasi panduan koneksi API client untuk front-end (`VITE_API_BASE_URL`) tanpa mengubah front-end sebelum disetujui.
- **Gate Approval:** Laporan akhir & penutupan proyek backend.

