# Panduan Integrasi Frontend — Yayasan Motivator Qur'an Content Operations (StudioFlow)

Dokumen ini menjadi acuan kesiapan koneksi antara aplikasi SPA frontend (Vite) dengan Backend REST API (`backend/`) tanpa mengubah kode frontend sebelum disetujui.

---

## 1. Menjalankan Backend & Database Seed

1. Salin template konfigurasi lingkungan di folder `backend/`:
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Pastikan service MySQL 8+ aktif dan sesuaikan nilai `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, serta `CORS_ORIGIN` (default: `http://localhost:5173`) pada `backend/.env`.
3. Install dependency & jalankan seed awal (16 tabel + 7 akun demo dengan hash `bcryptjs`):
   ```bash
   npm install
   npm run db:seed
   ```
4. Jalankan server API:
   ```bash
   npm run dev
   ```
5. Verifikasi koneksi server & MySQL:
   ```bash
   curl http://localhost:4000/api/v1/health
   ```

---

## 2. Konfigurasi Lingkungan Frontend (`VITE_API_BASE_URL`)

Tambahkan variabel berikut pada file `.env` milik proyek frontend Vite (setelah integrasi disetujui):

```env
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

> Bila origin frontend berjalan pada port atau domain selain `http://localhost:5173`, daftarkan origin tersebut pada `CORS_ORIGIN` di `backend/.env` (mendukung multi-origin dipisahkan koma, misalnya `http://localhost:5173,http://127.0.0.1:5173`).

---

## 3. Contoh Klien HTTP (`apiClient.js`) untuk Frontend

Seluruh endpoint mengembalikan envelope seragam:
- **Sukses:** `{ success: true, message, data, meta }`
- **Gagal:** `{ success: false, message, data: null, meta: { error_code, errors?, timestamp } }`

```js
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1';

const TOKEN_STORAGE_KEY = 'ymq_auth_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function apiRequest(path, { method = 'GET', body, isMultipart = false } = {}) {
  const headers = {};
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!isMultipart && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : isMultipart ? body : JSON.stringify(body),
  });

  const payload = await response.json();

  if (!response.ok || !payload.success) {
    const error = new Error(payload.message || 'Permintaan API gagal.');
    error.status = response.status;
    error.errorCode = payload.meta?.error_code || 'API_ERROR';
    error.errors = payload.meta?.errors || null;
    throw error;
  }

  return payload;
}
```

### Contoh Unggah Multi-File Media (`POST /assets/upload`)

```js
export async function uploadMediaFiles(files, { contentId, roleKey, projectTitle } = {}) {
  const formData = new FormData();
  if (contentId) formData.append('content_id', contentId);
  if (roleKey) formData.append('role_key', roleKey);
  if (projectTitle) formData.append('project_title', projectTitle);

  for (const file of files) {
    formData.append('files[]', file);
  }

  return apiRequest('/assets/upload', {
    method: 'POST',
    body: formData,
    isMultipart: true,
  });
}
```

---

## 4. Peta Lengkap Endpoint Backend (`/api/v1`)

| Modul | Method & Path | Akses |
|---|---|---|
| **Health** | `GET /health` | Publik |
| **Auth** | `POST /auth/login`, `POST /auth/activate` | Publik |
| **Auth** | `GET /auth/me`, `POST /auth/logout` | Bearer Token |
| **Users** | `GET /users`, `POST /users/invite`, `PATCH /users/:userId`, `DELETE /users/:userId` | **Ketua Tim** |
| **Options** | `GET /options`, `POST /options/platforms`, `POST /options/categories`, `POST /options/roster` | Bearer Token |
| **Dashboard** | `GET /dashboard/overview` | Bearer Token |
| **Contents** | `GET /contents`, `GET /contents/:contentId`, `POST /contents` | Bearer Token |
| **Contents** | `PATCH /contents/:contentId`, `DELETE /contents/:contentId`, `POST /contents/:contentId/proposal/approve`, `POST /contents/:contentId/proposal/reject` | **Ketua Tim** |
| **Pipeline** | `GET /pipeline/board`, `POST /pipeline/:contentId/submit` | Bearer Token |
| **Pipeline** | `POST /pipeline/:contentId/approve`, `POST /pipeline/batch-approve`, `POST /pipeline/:contentId/revise`, `POST /pipeline/:contentId/undo`, `POST /pipeline/:contentId/publish` | **Ketua Tim** |
| **Assets** | `GET /assets`, `POST /assets/upload`, `GET /assets/:assetId/download`, `DELETE /assets/:assetId` | Bearer Token *(DELETE: Ketua / Pemilik)* |
| **Notifications** | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:notificationId/read` | Bearer Token |
| **Chat** | `GET /chat/rooms`, `POST /chat/groups`, `POST /chat/dm`, `GET /chat/rooms/:roomId/messages`, `POST /chat/rooms/:roomId/messages`, `POST /chat/rooms/:roomId/read` | Bearer Token *(Grup/DM: Anggota)* |
| **Reports** | `GET /reports/summary` | **Ketua Tim** |

---

## 5. Akun Demo Ter-Seed (`npm run db:seed`)

| Peran | Email | Password Demo |
|---|---|---|
| Ketua Tim | `ketua@tim.com` | `ketua123` |
| Copywriter | `copywriter@tim.com` | `copy123` |
| Copywriter (2) | `dendi@ymq.demo` | `demo123` |
| Talent | `talent@tim.com` | `talent123` |
| Editor | `editor@tim.com` | `editor123` |
| Editor (2) | `siti@ymq.demo` | `demo123` |
| Desain Grafis | `desain@tim.com` | `desain123` |

---

## 6. Catatan Transisi dari Penyimpanan Lokal Frontend
- Ganti pembacaan/penulisan `localStorage` untuk auth, user, konten, notifikasi, dan chat dengan pemanggilan endpoint di atas.
- Ganti penyimpanan media `IndexedDB` dengan `POST /api/v1/assets/upload` lalu gunakan `GET /api/v1/assets/:assetId/download` (tambahkan `?download=1` untuk unduh file) atau `Authorization` proxy/blob fetch untuk pratinjau `<video>`, `<audio>`, dan `<img>`.
- Tangani error `401` (`TOKEN_EXPIRED` / `INVALID_TOKEN`) secara global di `apiClient` untuk mengarahkan pengguna kembali ke layar Sign In.

