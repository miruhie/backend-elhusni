# Menjalankan Backend

Backend menggunakan Node.js, Express, dan MySQL melalui `mysql2/promise`. Backend dijalankan dari root repository ini; file frontend yang ada tidak perlu dipindah atau diubah.

## Persiapan

- Node.js 20 atau lebih baru dan npm.
- MySQL 8+ yang dapat dijangkau dari komputer backend.
- Salin `.env.example` menjadi `.env`, lalu isi konfigurasi lokal Anda. Nilai pada file contoh hanyalah placeholder.

| Variable | Kegunaan | Default |
| --- | --- | --- |
| `NODE_ENV` | Mode runtime; gunakan `production` saat deploy | `development` |
| `HOST` | Alamat bind server | `127.0.0.1` |
| `PORT` | Port HTTP backend | `3000` |
| `CORS_ORIGINS` | Daftar origin frontend dipisah koma | `http://localhost:5173` |
| `JWT_SECRET` | Kunci HMAC untuk access token, minimal 32 karakter acak | wajib untuk login |
| `JWT_EXPIRES_IN_SECONDS` | Masa berlaku access token dalam detik | `3600` |
| `PROOF_STORAGE_DIR` | Folder privat untuk bukti pembayaran | `.private_uploads` |
| `PROOF_MAX_FILE_SIZE_BYTES` | Ukuran unggahan maksimum | `5242880` (5 MiB) |
| `AVATAR_STORAGE_DIR` | Folder publik untuk foto profil | `public/avatars` |
| `AVATAR_MAX_FILE_SIZE_BYTES` | Ukuran maksimum foto profil | `2097152` (2 MiB) |
| `AVATAR_PUBLIC_BASE_URL` | Base URL publik API untuk membuat `avatar_url` absolut | `http://localhost:3000` |
| `DB_HOST` | Host MySQL | `127.0.0.1` |
| `DB_PORT` | Port MySQL | `3306` |
| `DB_USER` | Pengguna MySQL | kosong |
| `DB_PASSWORD` | Kata sandi MySQL | kosong |
| `DB_NAME` | Nama database | kosong |
| `DB_POOL_LIMIT` | Batas koneksi pool | `10` |
| `DB_CONNECT_TIMEOUT_MS` | Timeout koneksi dalam milidetik | `5000` |

Koneksi memakai charset `utf8mb4` dan timezone UTC. Jangan commit `.env` atau memasukkan kredensial aktif ke `.env.example`.

Buat secret lokal dengan `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`, lalu masukkan hasilnya ke `.env`. Seed demo menggunakan hash password placeholder, jadi login baru berfungsi setelah `password_hash` akun diganti dengan hash bcrypt yang valid.

## Install dan jalankan

```sh
npm install
npm run dev
```

Untuk menjalankan mode biasa gunakan `npm start`. Server bind sesuai `HOST` dan `PORT`.

## Health check

`GET http://localhost:3000/api/v1/health` melakukan `SELECT 1` melalui pool. Respons 200 menunjukkan `data.status` dan `data.database` bernilai `ok`; jika database tidak tersedia, respons 503 menggunakan status `degraded` dan `database: unavailable`. Semua respons memakai envelope `{ success, message, data, meta }` dan `meta.requestId`.

## Phase 2

- `POST /api/v1/auth/login` menerima username/email, atau nomor siswa yang tertaut ke akun parent, beserta password. Respons berisi JWT Bearer.
- `GET /api/v1/auth/me` memerlukan token dan menyertakan siswa tertaut untuk parent.
- `PATCH /api/v1/auth/me` mengubah nama, email, dan telepon untuk akun token aktif.
- Jalankan `database/migrations/20261216_settings.sql` sekali pada database yang sudah ada untuk menambah theme/avatar/preferensi, tabel `bimbel_settings`, dan data default. Seed `database/demoData.sql` sudah mencakup struktur dan data tersebut untuk instalasi baru.
- Endpoint settings ada di `/api/v1/settings` dan alias `/api/settings`; semua memerlukan token. Orang tua internal ber-role `parent` ditampilkan sebagai `orang_tua` dalam payload Settings.
- `POST /api/v1/auth/logout` memerlukan token. Access token bersifat stateless dan tetap berlaku sampai kedaluwarsa; klien harus membuang token saat logout.
- `GET /api/v1/dashboard/summary` dan `/activity` memerlukan role admin. Ringkasan default memakai bulan UTC saat ini; rentang dapat dikirim dengan `from` dan `to` (`YYYY-MM-DD`).
- `GET /api/v1/students` tersedia untuk admin dan parent; parent hanya menerima siswa tertaut. Admin dapat membuat, mengubah, dan menonaktifkan siswa.
- `DELETE /api/v1/students/:studentId` menghapus fisik siswa yang belum memiliki invoice; 409 melindungi histori finansial. Untuk menonaktifkan tanpa menghapus data, gunakan `PATCH` dengan `studentStatus: "inactive"`. Route `/permanent` tetap tersedia sebagai alias.
- `GET /api/v1/configuration` serta `GET /api/v1/payment-methods` memerlukan token. Perubahan konfigurasi dan metode pembayaran hanya untuk admin.
- Mutasi master data dicatat ke `audit_logs` secara transaksional. Nomor siswa dan kode metode yang duplikat menghasilkan 409.
- `GET /api/v1/invoices` dan `GET /api/v1/invoices/:invoiceId` tersedia untuk admin/parent; hasil parent hanya mencakup invoice siswa tertaut. Admin dapat membuat, mengubah tagihan berstatus `unpaid`, dan membatalkan tagihan berstatus `unpaid`.
- Perubahan nominal tagihan menerima string desimal positif maksimal dua angka pecahan. Status `paid`, `pending_verification`, atau `cancelled` tidak dapat diedit; hanya `unpaid` dapat dibatalkan.
- `GET /api/v1/students/:studentId/payments/history` menampilkan tagihan beserta pembayaran yang tercatat dan mengikuti cakupan kepemilikan parent. Siswa di luar cakupan parent menghasilkan 404.
- Parent membuat instruksi melalui `POST /api/v1/invoices/:invoiceId/payments`, lalu mengirim multipart field `proof` ke `POST /api/v1/payments/:paymentId/proof`. Berkas dibatasi 5 MiB secara default dan signature konten harus cocok dengan JPG, PNG, atau PDF.
- Bukti disimpan di filesystem lokal pada folder privat dan dapat diambil lewat `GET /api/v1/payments/:paymentId/proof` setelah pemeriksaan role/ownership. API JSON tidak mengirim storage key atau nama/path dari upload.
- Admin dapat membaca antrean melalui `GET /api/v1/payments`, menyetujui lewat `/api/v1/payments/:paymentId/verify` (`{"decision":"approve"}`), atau menolak lewat `/api/v1/payments/:paymentId/reject` (`{"reason":"..."}`). Approval, status invoice, kuitansi unik, dan audit berubah atomik.
- `GET /api/v1/receipts` dan `GET /api/v1/receipts/:receiptId` tersedia untuk admin/parent dengan scope kepemilikan. Endpoint unduhan memeriksa izin dahulu, lalu mengembalikan 501 sampai renderer PDF disediakan.
- `GET /api/v1/reports/payments?from=YYYY-MM-DD&to=YYYY-MM-DD` menyediakan daftar terpaginasikan, total verified, status count, pendapatan per bulan, dan distribusi metode. `GET /api/v1/reports/invoices` menyediakan daftar dan ringkasan jumlah/nominal per status.
- `POST /api/v1/invoices/:invoiceId/reminders` hanya membuat event audit internal berstatus `not_sent`; endpoint tidak mengirim pesan eksternal.
- Login dibatasi 10 percobaan per IP dalam 15 menit per proses server.
