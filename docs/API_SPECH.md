# REST API Specification (`API_SPECH.md`) — Yayasan Motivator Qur'an Content Operations

**Base Path:** `/api/v1` · **Format:** `application/json` (kecuali unggah media: `multipart/form-data`)  
**Autentikasi:** `Authorization: Bearer <JWT_TOKEN>`  
**Skema Acuan:** `sot_backend/database/demoData.sql`

---

## 1. Standard Response Envelope & HTTP Status Codes

### Success Response
```json
{
  "success": true,
  "message": "Data berhasil diambil.",
  "data": {},
  "meta": {
    "timestamp": "2026-10-16T09:30:00+07:00"
  }
}
```

### Error Response
```json
{
  "success": false,
  "message": "Catatan perbaikan wajib diisi saat mengembalikan tugas untuk Revisi.",
  "data": null,
  "meta": {
    "error_code": "VALIDATION_ERROR",
    "errors": [
      { "field": "revision_note", "message": "Wajib diisi" }
    ],
    "timestamp": "2026-10-16T09:30:00+07:00"
  }
}
```

### HTTP Status Codes
| Code | Makna | Contoh Penggunaan |
|---|---|---|
| `200` | OK | GET, PATCH, aksi workflow (ACC, Revisi, Undo, Publikasi) |
| `201` | Created | POST konten, undangan user, grup chat, upload media, pesan chat |
| `400` | Bad Request | JSON tidak valid / parameter query tidak valid |
| `401` | Unauthorized | Token JWT tidak ada, kedaluwarsa, atau kredensial salah |
| `403` | Forbidden | Peran tidak diizinkan (misal Copywriter mengakses `/users` atau `/reports`) |
| `404` | Not Found | `content_id`, `user_id`, `asset_id`, atau `room_id` tidak ditemukan |
| `409` | Conflict | Email sudah terdaftar atau opsi duplikat |
| `422` | Unprocessable Entity | Validasi domain gagal (misal revisi tanpa catatan, aktivasi email belum diundang) |
| `500` | Internal Server Error | Kegagalan tak terduga server / transaksi database |

---

## 2. Health Check

### `GET /api/v1/health` *(Publik)*
Memeriksa kesehatan server Express & koneksi pool MySQL (`SELECT 1`).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Service healthy",
  "data": {
    "service": "ymq-content-ops-api",
    "version": "1.0.0",
    "database": "connected",
    "uptime_seconds": 142
  },
  "meta": { "timestamp": "2026-10-16T09:00:00+07:00" }
}
```

---

## 3. Authentication (Invite-Only & JWT Bearer)

### `POST /api/v1/auth/login` *(Publik)*
Hanya akun dengan `account_status = 'Aktif'` yang dapat masuk. Peran otomatis dideteksi dari `users.member_role`.

**Request:**
```json
{
  "email": "ketua@tim.com",
  "password": "ketua123"
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Login berhasil.",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expires_in": "24h",
    "user": {
      "user_id": "u-01",
      "full_name": "Helza",
      "initials": "HZ",
      "email": "ketua@tim.com",
      "member_role": "Ketua Tim",
      "account_status": "Aktif",
      "avatar_class": "av-sand",
      "permissions": {
        "can_create_content": true,
        "can_approve": true,
        "can_manage_users": true,
        "can_view_reports": true
      }
    }
  },
  "meta": { "timestamp": "2026-10-16T09:05:00+07:00" }
}
```

**Error `401` (Email belum terdaftar — pesan exact SOT):**
```json
{
  "success": false,
  "message": "Email belum terdaftar. Hubungi Ketua Tim untuk mendapatkan akses.",
  "data": null,
  "meta": { "error_code": "EMAIL_NOT_REGISTERED" }
}
```

### `POST /api/v1/auth/activate` *(Publik — Invite-Only)*
Mengaktifkan akun praregistrasi yang berstatus `Menunggu Aktivasi`.

**Request:**
```json
{
  "email": "budi@tim.com",
  "full_name": "Budi Santoso",
  "password": "budiPassword9"
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Aktivasi berhasil! Akun aktif sebagai Editor. Silakan Sign In.",
  "data": {
    "user_id": "u-1760601200",
    "full_name": "Budi Santoso",
    "initials": "BS",
    "email": "budi@tim.com",
    "member_role": "Editor",
    "account_status": "Aktif"
  },
  "meta": { "timestamp": "2026-10-16T09:10:00+07:00" }
}
```

### `GET /api/v1/auth/me` *(Bearer Token)*
Mengembalikan profil user login terbaru beserta matriks izin RBAC.

### `POST /api/v1/auth/logout` *(Bearer Token)*
Menutup sesi klien (stateless JWT logout confirmation).

---

## 4. Manajemen Tim / Users *(Khusus `Ketua Tim`)*

### `GET /api/v1/users`
Mengambil seluruh daftar anggota tim beserta ringkasan jumlah per status (`Aktif`, `Menunggu Aktivasi`, `Tidak aktif`).

### `POST /api/v1/users/invite`
Mendaftarkan email anggota baru dengan `account_status = 'Menunggu Aktivasi'` (`member_role` hanya boleh `Copywriter`, `Talent`, `Editor`, atau `Desain Grafis`).

**Request:**
```json
{
  "email": "dinda@tim.com",
  "member_role": "Editor"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Undangan anggota baru didaftarkan (Menunggu Aktivasi).",
  "data": {
    "user_id": "u-1760602000",
    "full_name": "(Menunggu Aktivasi)",
    "initials": "DI",
    "email": "dinda@tim.com",
    "member_role": "Editor",
    "account_status": "Menunggu Aktivasi",
    "joined_label": "Menunggu aktivasi"
  },
  "meta": { "timestamp": "2026-10-16T09:15:00+07:00" }
}
```

### `PATCH /api/v1/users/:userId`
Mengubah `member_role` dan/atau `account_status` anggota.

### `DELETE /api/v1/users/:userId`
Menghapus anggota (blokir `422` bila mencoba menghapus akun Ketua Tim sendiri; otomatis mengalihkan penugasan konten ke anggota aktif fallback dalam transaksi).

---

## 5. Opsi Dinamis Workspace *(Bearer Token)*

### `GET /api/v1/options`
Mengembalikan daftar `platforms`, `categories`, dan `roster` per divisi (`copywriter`, `talent`, `editor`, `desainGrafis`) dari `workspace_options` + `users` aktif.

### `POST /api/v1/options/platforms` · `POST /api/v1/options/categories` · `POST /api/v1/options/roster`
Menambah opsi platform baru, kategori baru, atau nama personel baru untuk divisi tertentu (`{ "option_label": "LinkedIn" }` atau `{ "role_key": "editor", "option_label": "Dinda" }`).

---

## 6. Dashboard Overview *(Bearer Token)*

### `GET /api/v1/dashboard/overview`
Mengembalikan ringkasan KPI, jadwal terdekat, tugas prioritas sesuai peran aktif, dan 6 aktivitas terbaru.

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Ringkasan dashboard berhasil dimuat.",
  "data": {
    "stats": {
      "planned": 13,
      "in_production": 8,
      "completed": 3,
      "overdue": 2
    },
    "upcoming_schedules": [
      {
        "content_id": "cnt-01",
        "title": "Flash sale kelas tahsin batch baru",
        "platform_name": "TikTok",
        "category_name": "Promosi",
        "pub_date": "2026-10-20"
      }
    ],
    "priority_tasks": [],
    "recent_activities": [
      {
        "activity_id": "act-1",
        "actor_name": "Nadia Putri",
        "action_text": "mengirim naskah ke Siap Edit",
        "target_title": "Kuis interaktif tajwid praktis",
        "time_label": "12 menit lalu"
      }
    ]
  },
  "meta": { "role": "Ketua Tim" }
}
```

---

## 7. Kalender Konten & CRUD Konten *(Bearer Token)*

### `GET /api/v1/contents`
Query opsional: `?month=2026-10&platform=Instagram&category=Edukasi&status=Siap%20Edit&search=tajwid`.
Mengembalikan daftar `content_items` lengkap dengan `assigned_team` (`content_division_slots`) dan `attachments` (`media_assets`).

### `GET /api/v1/contents/:contentId`
Mengambil detail 1 konten beserta `brief_arahan`, 4 slot divisi (`catatan_revisi` terpisah per slot), `attachments[]`, dan `stage_history[]`.

### `POST /api/v1/contents`
- Jika pemanggil adalah **Ketua Tim**: konten langsung aktif (`workflow_status` otomatis dari divisi aktif pertama; slot divisi aktif pertama berstatus `todo`, lainnya `locked`).
- Jika pemanggil adalah **Anggota Tim**: konten dibuat sebagai usulan (`workflow_status = 'Menunggu ACC Ketua'`, seluruh slot `locked`).

**Request:**
```json
{
  "title": "Kajian Tafsir Surat Al-Kahfi",
  "platform_name": "Instagram",
  "category_name": "Edukasi",
  "prod_date": "2026-10-20",
  "pub_date": "2026-10-25",
  "deadline_date": "2026-10-24",
  "priority_level": "Tinggi",
  "brief_arahan": "Buat reels 60 detik dengan hook pertanyaan refleksi Jumat.",
  "inspiration_url": "https://www.instagram.com/reel/ref-alkahfi",
  "assigned_team": {
    "copywriter":   { "is_enabled": true,  "assignee_name": "Nadia Putri" },
    "talent":       { "is_enabled": true,  "assignee_name": "Didin" },
    "editor":       { "is_enabled": true,  "assignee_name": "Raka Pratama" },
    "desainGrafis": { "is_enabled": false, "assignee_name": "" }
  }
}
```

### `PATCH /api/v1/contents/:contentId` *(Ketua Tim)*
Memperbarui metadata (`title`, `platform_name`, `category_name`, `prod_date`, `pub_date`, `deadline_date`, `priority_level`, `brief_arahan`, `workflow_status`, `is_overdue`). Tidak pernah menimpa `catatan_revisi`.

### `DELETE /api/v1/contents/:contentId` *(Ketua Tim)*
Menghapus konten permanen beserta slot & histori (cascade) dan mencatat notifikasi.

### `POST /api/v1/contents/:contentId/proposal/approve` *(Ketua Tim)*
Menyetujui usulan jadwal `Menunggu ACC Ketua`, membuka divisi pertama menjadi `todo`, dan mencatat riwayat tahap (`ide -> <first_role>`).

### `POST /api/v1/contents/:contentId/proposal/reject` *(Ketua Tim)*
Menolak/minta revisi ide usulan dengan `{ "revision_note": "..." }` (disimpan ke `catatan_revisi` slot terkait, **tanpa** menimpa `brief_arahan`).

---

## 8. Alur Produksi / Pipeline Engine *(Bearer Token)*

### `GET /api/v1/pipeline/board`
Query opsional: `?platform=Instagram`.
- **Ketua Tim:** Mengembalikan `columns` (8 tahap: `ide`, `copywriter`, `talent`, `editor`, `desainGrafis`, `review`, `siap`, `published`) + `summary` 6 metrik (`belum_diproses`, `sedang_diproses`, `urgent_penting`, `perlu_pantau_acc`, `siap_tayang`, `sudah_tayang`).
- **Anggota Tim:** Mengembalikan `columns` (4 kolom: `todo`, `waiting_acc`, `revision`, `done`) terfilter ketat untuk peran login + `summary` 4 metrik (`belum_proses`, `sedang_proses`, `revisi`, `selesai`).

### `POST /api/v1/pipeline/:contentId/submit` *(Anggota Divisi Terkait)*
Mengirim hasil kerja fleksibel (Wajib ACC Ketua atau Estafet 2-Tahap ke Divisi + Personel Spesifik + Urgensi + Tembusan Ketua).

**Request (Contoh Estafet 2-Tahap Copywriter → Editor Dinda dengan Urgensi Penting):**
```json
{
  "role_key": "copywriter",
  "script_text": "Hook: Jangan tunggu sempat untuk membuka Al-Qur'an...",
  "caption_text": "Luangkan 5 menit hari ini. #YMQ",
  "target_mode": "direct",
  "direct_target_key": "editor",
  "direct_target_assignee": "Dinda",
  "urgency_level": "Penting"
}
```

**Request (Contoh Talent/Editor/Desain dengan Multi-File Attachments + Link):**
```json
{
  "role_key": "talent",
  "asset_ids": ["med-1760603001", "med-1760603002", "med-1760603003"],
  "link_url": "https://drive.google.com/drive/folders/raw-event-01",
  "target_mode": "ketua",
  "urgency_level": "Sedang"
}
```

### `POST /api/v1/pipeline/:contentId/approve` *(Ketua Tim)*
ACC satuan tanpa wajib catatan (`{ "role_key": "copywriter" | "talent" | "editor" | "desainGrafis" | "review" }`). Menyimpan histori Undo, meloloskan seluruh `media_assets` divisi ke `is_approved = 1`, dan membuka tahap berikutnya.

### `POST /api/v1/pipeline/batch-approve` *(Ketua Tim)*
ACC massal independen untuk 1 kolom spesifik dalam satu transaksi ACID.

**Request:**
```json
{
  "stage_id": "copywriter",
  "content_ids": ["cnt-02", "cnt-03"]
}
```

### `POST /api/v1/pipeline/:contentId/revise` *(Ketua Tim)*
Mengembalikan tugas ke kolom `Revisi` + **Recall Otomatis** seluruh divisi downstream yang terlanjur menerima estafet. **Wajib** mengisi `revision_note` dan **hanya** menulis ke `content_division_slots.catatan_revisi` (dilarang mengubah `brief_arahan`).

**Request:**
```json
{
  "role_key": "copywriter",
  "revision_note": "Perbaiki hook 3 detik pertama agar lebih emosional."
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Revisi dikirim untuk Copywriter & tugas ditarik otomatis dari Editor.",
  "data": {
    "content_id": "cnt-03",
    "revised_role_key": "copywriter",
    "recalled_roles": ["Editor"],
    "brief_arahan_unchanged": true
  },
  "meta": { "timestamp": "2026-10-16T10:15:00+07:00" }
}
```

### `POST /api/v1/pipeline/:contentId/undo` *(Ketua Tim — `↩ Kembalikan Alur`)*
Memundurkan kartu ke tahap sebelumnya berdasarkan `content_stage_history` (atau fallback urutan tahap), mengaktifkan kembali `todo` pada tahap sebelumnya, menarik estafet dari tahap sesudahnya, dan mengirim notifikasi pembatalan ACC sementara.

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Alur konten berhasil dikembalikan ke Proses Copywriter (Undo ACC).",
  "data": {
    "content_id": "cnt-03",
    "from_stage": "talent",
    "to_stage": "copywriter",
    "recalled_roles": ["Talent"]
  },
  "meta": { "timestamp": "2026-10-16T10:20:00+07:00" }
}
```

### `POST /api/v1/pipeline/:contentId/publish` *(Ketua Tim)*
Memindahkan `Siap Tayang` → `Dipublikasikan` + menyimpan `live_post_url`.

**Request:**
```json
{
  "live_post_url": "https://www.instagram.com/reel/ymq-live-123/"
}
```

---

## 9. Aset & Media Multi-File *(Bearer Token)*

### `GET /api/v1/assets`
Query opsional: `?category=Video|Gambar%20/%20Desain|Audio%20/%20Backsound|Dokumen&search=tajwid&approved_only=true`.

### `POST /api/v1/assets/upload` *(Multipart Multi-File)*
Form fields: `files[]` (multiple files tanpa batasan jumlah tetap; `.mp4`, `.mov`, `.webm`, `.jpg`, `.jpeg`, `.png`, `.webp`, `.mp3`, `.wav`, `.m4a`, `.pdf`, `.docx`, `.psd`, `.ai`), opsional `content_id`, `role_key`, `project_title`.

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "3 file media berhasil diunggah.",
  "data": {
    "uploaded": [
      {
        "asset_id": "med-1760604001",
        "file_name": "event-clip-01.mp4",
        "asset_category": "Video",
        "size_label": "24.5 MB",
        "is_approved": 0
      }
    ]
  },
  "meta": { "count": 3 }
}
```

### `GET /api/v1/assets/:assetId/download`
Mengirim stream berkas untuk pratinjau inline (`<video>`, `<audio>`, `<img>`) atau unduhan (`?download=1`).

### `DELETE /api/v1/assets/:assetId`
Menghapus metadata dari `media_assets` dan berkas fisik di disk (izinkan Ketua Tim atau pengunggah asli).

---

## 10. Notifikasi *(Bearer Token)*

### `GET /api/v1/notifications`
Mengembalikan notifikasi sesuai `target_role` / `target_user_id` (Ketua Tim melihat seluruh notifikasi) + `meta.unread_count`.

### `PATCH /api/v1/notifications/:notificationId/read`
Menandai 1 notifikasi sebagai dibaca (`is_read = 1`).

### `PATCH /api/v1/notifications/read-all`
Menandai seluruh notifikasi yang terlihat oleh user aktif sebagai dibaca.

---

## 11. Diskusi Tim (Channel, Grup Kustom & DM 1-on-1) *(Bearer Token)*

### `GET /api/v1/chat/rooms`
Mengembalikan 3 bagian siap render untuk halaman penuh & Floating Chat Widget:
- `channels`: `#umum-tim`, `#ide-konten`, `#revisi-editing` (dengan `unread_count`)
- `groups`: daftar grup kustom tempat user tergabung (dengan `member_count` & `unread_count`)
- `dm_contacts`: daftar seluruh anggota tim untuk chat 1-on-1 (dengan `room_id` deterministik & `unread_count`)
- `total_unread`: total pesan belum dibaca terisolasi per user.

### `POST /api/v1/chat/groups`
Membuat grup diskusi baru (`chat_rooms` + `chat_room_members` + pesan pembuka dalam transaksi).

**Request:**
```json
{
  "room_name": "Tim Dokumentasi Event",
  "room_description": "Koordinasi liputan kajian akbar YMQ",
  "member_emails": ["talent@tim.com", "editor@tim.com", "desain@tim.com"]
}
```

### `POST /api/v1/chat/dm`
Membuka atau membuat ruang DM 1-on-1 deterministik antara user aktif dan `partner_email`.

**Request:**
```json
{
  "partner_email": "talent@tim.com"
}
```

### `GET /api/v1/chat/rooms/:roomId/messages`
Mengambil daftar pesan dalam ruang chat (`channel`, `group`, atau `dm`) setelah memverifikasi keanggotaan ruang.

### `POST /api/v1/chat/rooms/:roomId/messages`
Mengirim pesan baru (`{ "body_text": "Halo Didin, raw footage sudah aman?" }`) dan otomatis menandai pengirim sudah membaca pada `chat_message_reads`.

### `POST /api/v1/chat/rooms/:roomId/read`
Menandai seluruh pesan di `roomId` sebagai sudah dibaca oleh email user aktif (`INSERT IGNORE INTO chat_message_reads`).

---

## 12. Laporan & Evaluasi *(Khusus `Ketua Tim`)*

### `GET /api/v1/reports/summary`
Query opsional: `?period=Okt%202026`.
Mengembalikan ringkasan evaluasi lintas platform, produktivitas & ketepatan waktu anggota tim, serta tren periode bulanan (gabungan agregasi live SQL + snapshot historis).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Laporan evaluasi berhasil dimuat.",
  "data": {
    "period_label": "Okt 2026",
    "live_totals": {
      "total_contents": 13,
      "published_count": 1,
      "ready_count": 2,
      "in_progress_count": 8,
      "overdue_count": 2
    },
    "by_platform": [
      { "platform_name": "Instagram", "planned_count": 22, "done_count": 14, "late_count": 2, "completion_rate": 64 }
    ],
    "by_member": [
      { "member_display": "Helza (Ketua Tim)", "done_count": 7, "ontime_count": 7, "late_count": 0, "ontime_rate": 100 }
    ],
    "by_period": [
      { "period_label": "Jul 2026", "total_planned": 36, "total_done": 28 }
    ]
  },
  "meta": { "timestamp": "2026-10-16T11:00:00+07:00" }
}
```

