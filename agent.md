# agent.md — Kontrak Kerja Agen Backend

## 1. Project Identity
- **Proyek:** Backend REST API — **Yayasan Motivator Qur'an Content Operations (StudioFlow)**
- **Stack Terkunci:** Node.js (ESM) + Express.js + MySQL 8+ (`mysql2/promise`) — **tanpa ORM**
- **Direktori SOT Backend:** `sot_backend/`
- **Direktori Aplikasi Backend:** `backend/` *(hanya boleh dibuat/diubah mulai Phase 1 setelah SOT Phase 0 disetujui eksplisit oleh pengguna)*

---

## 2. Urutan Prioritas Source of Truth (SOT)
Bila terjadi perbedaan detail, ikuti hierarki prioritas berikut dari tertinggi ke terendah:
1. **Instruksi eksplisit terbaru dari pengguna.**
2. **Dokumen SOT Backend:**
   - `sot_backend/database/demoData.sql` (kebenaran skema tabel, nama kolom, ENUM, relasi FK, & seed data)
   - `sot_backend/docs/API_SPECH.md` (kebenaran path endpoint, payload request/response, HTTP status code)
   - `sot_backend/docs/prd.md` (kebenaran aturan bisnis, RBAC 5 peran, FR & NFR)
   - `sot_backend/docs/implementation_plan.md` (kebenaran struktur folder & batas scope per phase)
3. **`sot_backend/agent.md`** (kontrak kerja ini).
4. **Referensi Frontend** (`docs/PRD.md`, `src/data/mockData.js`) sebagai rujukan keselarasan perilaku UI.

Jika ditemukan konflik antar dokumen SOT atau requirement yang ambigu, **hentikan bagian terkait dan ajukan pertanyaan singkat kepada pengguna** sebelum menulis kode.

---

## 3. Aturan Wajib (Mandatory Rules)
1. **Baca SOT Sebelum Mengubah Kode:** Wajib membaca `demoData.sql`, `prd.md`, `implementation_plan.md`, dan `API_SPECH.md` pada phase terkait sebelum menulis kode.
2. **Pemisahan Layer Ketat:**
   - `routes/` → hanya mendaftarkan path, middleware auth/RBAC/upload, dan handler controller.
   - `controllers/` → hanya parsing `req` (`params`, `query`, `body`, `files`, `user`), memanggil `services/`, dan mengembalikan response via `utils/response.js`. **Dilarang menulis query SQL di controller.**
   - `services/` → seluruh business logic, aturan RBAC domain, validasi state alur produksi, koordinasi transaksi (`withTransaction`), dan pemanggilan multiple repositories. **Dilarang menulis raw SQL di service.**
   - `repositories/` → khusus eksekusi raw SQL parameterized via `mysql2/promise` (menerima `conn` opsional untuk mendukung transaksi dari service). **Dilarang menyimpan business logic atau HTTP error di repository.**
3. **Parameterized Queries 100%:** Setiap input pengguna, filter query, atau parameter dinamis wajib menggunakan placeholder `?` milik `mysql2/promise`.
4. **Transaksi ACID untuk Mutasi Multi-Tabel:** Operasi yang mengubah lebih dari 1 tabel (aktivasi akun, buat konten + 4 slot, submit estafet + notifikasi + history, ACC/Batch ACC + approve media, Revisi + Recall + notifikasi, Undo ACC, hapus user + fallback assign, buat grup chat + anggota + pesan pembuka) wajib menggunakan `withTransaction()` (`beginTransaction` → `commit` / `rollback` + `release`).
5. **Integritas Domain Kritis:**
   - `content_items.brief_arahan` **tidak boleh pernah ditimpa** oleh catatan revisi; catatan revisi hanya boleh ditulis ke `content_division_slots.catatan_revisi` milik divisi terkait.
   - Pesan error login/aktivasi untuk email yang belum didaftarkan Ketua Tim wajib mempertahankan kalimat exact: `"Email belum terdaftar. Hubungi Ketua Tim untuk mendapatkan akses."`
   - Seluruh respons wajib memakai envelope standar `{ success, message, data, meta }`.
6. **Validasi Jujur:** Jangan mengklaim server berjalan, migrasi berhasil, atau endpoint lulus uji sebelum benar-benar menjalankannya dan melaporkan hasilnya apa adanya.
7. **Phase-Gate Wajib (Stop Condition):**
   - Kerjakan **hanya** scope phase yang sedang aktif sesuai `implementation_plan.md`.
   - Setelah menyelesaikan 1 phase, laporkan daftar file yang dibuat/diubah, hasil validasi/uji, batasan, dan akhiri dengan format:
     **`Menunggu persetujuan Phase N+1.`**
   - **Dilarang keras** melompat atau memulai phase berikutnya tanpa persetujuan eksplisit pengguna.

---

## 4. Larangan Keras (Hard Prohibitions)
- **DILARANG menggunakan ORM atau Query Builder** (`Prisma`, `Sequelize`, `TypeORM`, `MikroORM`, `Knex`, `Drizzle`, `Mongoose`). Wajib murni `mysql2/promise`.
- **DILARANG menggabungkan variabel ke string SQL** (string concatenation `+` atau template literal `${...}` untuk nilai input di query SQL).
- **DILARANG memasukkan kredensial nyata, JWT secret produksi, atau file `.env`** ke dalam repositori Git (hanya `.env.example`).
- **DILARANG menaruh kode bisnis atau query SQL di `controllers/` atau `routes/`.**
- **DILARANG mengubah kode front-end (`src/`, `index.html`, `package.json` root)** selama fase pembangunan backend kecuali diminta secara eksplisit oleh pengguna.
- **DILARANG menambahkan dependency npm di luar daftar yang disetujui** (`express`, `mysql2`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`, `multer`, `helmet`) tanpa izin pengguna.

