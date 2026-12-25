# Yayasan Motivator Qur'an — Content Operations (StudioFlow) Backend API

Backend REST API untuk manajemen operasional konten tim kreatif **Yayasan Motivator Qur'an (StudioFlow)** dibangun dengan **Node.js (ESM) + Express.js + MySQL 8+ (`mysql2/promise`, tanpa ORM)**.

## Arsitektur & Struktur Folder

```text
sot_backend/
├── agent.md                                  # Kontrak kerja & aturan layer backend
├── database/
│   └── demoData.sql                          # Skema 16 tabel MySQL 8+ (InnoDB, utf8mb4) & seed data
├── docs/
│   ├── prd.md                                # Product Requirements Document (FR, NFR, RBAC 5 Peran)
│   ├── implementation_plan.md                # Arsitektur modular & fase implementasi (Phase 0–5)
│   └── API_SPECH.md                          # Spesifikasi kontrak 42 endpoint REST /api/v1
└── backend/
    ├── .env.example                          # Template environment variables
    ├── package.json                          # 8 dependency inti (tanpa ORM)
    ├── FRONTEND_INTEGRATION.md               # Panduan koneksi frontend (VITE_API_BASE_URL)
    ├── ymq-content-ops.postman_collection.json # Koleksi Postman v2.1 (11 folder, 47 request)
    └── src/
        ├── config/                           # env.js & db.js (pool mysql2/promise + withTransaction)
        ├── middleware/                       # authMiddleware, rbacMiddleware, uploadMiddleware, validateMiddleware, errorMiddleware
        ├── repositories/                     # 10 repository raw SQL 100% terparameterisasi
        ├── services/                         # 10 service business logic, RBAC & transaksi ACID
        ├── controllers/                      # 11 controller (envelope respons seragam)
        ├── routes/                           # 11 modul router di bawah /api/v1
        └── utils/                            # appError, response, roleConstants, seedRunner
```

## Modul Endpoint Utama (`/api/v1` — 42 Endpoint)

1. **Health Check:** `GET /health`
2. **Auth (Invite-Only & JWT Bearer):** `POST /auth/login`, `POST /auth/activate`, `GET /auth/me`, `POST /auth/logout`
3. **Manajemen Tim (Ketua Tim):** `GET /users`, `POST /users/invite`, `PATCH /users/:userId`, `DELETE /users/:userId`
4. **Workspace Options:** `GET /options`, `POST /options/{platforms,categories,roster}`
5. **Dashboard:** `GET /dashboard/overview`
6. **Kalender Konten:** `GET /contents`, `GET /contents/:contentId`, `POST /contents`, `PATCH /contents/:contentId`, `DELETE /contents/:contentId`, `POST /contents/:contentId/proposal/{approve,reject}`
7. **Alur Produksi 5-Peran (Pipeline Engine):** `GET /pipeline/board`, `POST /pipeline/:contentId/submit` (Estafet 2-Tahap + Urgensi + Tembusan Ketua), `POST /pipeline/:contentId/approve`, `POST /pipeline/batch-approve`, `POST /pipeline/:contentId/revise` (Recall Otomatis tanpa menimpa `brief_arahan`), `POST /pipeline/:contentId/undo` (Undo ACC), `POST /pipeline/:contentId/publish`
8. **Multi-File Media Assets:** `GET /assets`, `POST /assets/upload`, `GET /assets/:assetId/download`, `DELETE /assets/:assetId`
9. **Notifikasi Tertarget:** `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:notificationId/read`
10. **Diskusi Tim (Channel, Grup & DM 1-on-1):** `GET /chat/rooms`, `POST /chat/groups`, `POST /chat/dm`, `GET /chat/rooms/:roomId/messages`, `POST /chat/rooms/:roomId/messages`, `POST /chat/rooms/:roomId/read`
11. **Laporan & Evaluasi (Ketua Tim):** `GET /reports/summary`

## Cara Menjalankan Secara Lokal

```bash
cd backend
cp .env.example .env
npm install
npm run db:seed
npm run dev
```

- Server default berjalan di `http://localhost:4000/api/v1`.
- Import `backend/ymq-content-ops.postman_collection.json` ke Postman untuk menguji seluruh endpoint secara langsung.

## Akun Demo (`npm run db:seed`)

| Peran | Email | Password |
|---|---|---|
| Ketua Tim | `ketua@tim.com` | `ketua123` |
| Copywriter | `copywriter@tim.com` | `copy123` |
| Talent | `talent@tim.com` | `talent123` |
| Editor | `editor@tim.com` | `editor123` |
| Desain Grafis | `desain@tim.com` | `desain123` |

