# Implementation Plan — Backend

## Phase Gates
Setiap phase berakhir dengan ringkasan perubahan, bukti verifikasi, daftar risiko dan permintaan approval. Berhenti setelah satu phase selesai; jangan mulai phase berikutnya sebelum persetujuan eksplisit user.

### Phase 0 — SOT Approval
Tinjau `agent.md`, PRD, API spec, dan SQL. Rekonsiliasi asumsi/kontrak UI. Gate: user menyetujui baseline SOT.

### Phase 1 — Foundation & DB Pool
Inspeksi repo dan lingkungan; siapkan package server dan scripts, konfigurasi environment, Express app/server, pool `mysql2/promise`, pemeriksaan koneksi, error middleware, request ID, JSON parsing/limit, CORS aman, endpoint health. Jangan implementasi domain. Gate: start server dan health/DB check berhasil, rahasia tidak tercetak.

### Phase 2 — Auth & Dashboard
Users repository/service/controller, login JWT, middleware auth/role, endpoint current user dan agregasi dashboard. Gate: role/access dan angka agregat tervalidasi terhadap DB.

### Phase 3 — Master Data
Student CRUD dan konfigurasi/metode pembayaran, validasi, pencarian/paginasi, audit. Gate: CRUD/admin authorization dan scope orang tua.

### Phase 4 — Invoice & Parent Portal
Invoice CRUD, daftar tagihan dan riwayat orang tua, ownership scoping dan status mapping. Gate: aturan nominal/status dan query terlindungi.

### Phase 5 — Payment Flow
Buat instruksi pembayaran, unggah bukti sesuai storage adapter yang disetujui, antrean verifikasi, approve/reject transaksional dan receipt unik. Gate: uji alur konkurensi, rollback, dan idempotensi.

### Phase 6 — Receipts, History & Reports
Endpoint kuitansi, histori, laporan terfilter dan agregasi bulanan/metode; pengingat sebagai audit/event internal. Gate: rekonsiliasi report terhadap transaksi sumber.

### Final Verification
Tinjau seluruh kontrak API/SOT, validasi skema dan seed, keamanan query/role, dokumentasi env dan cara menjalankan. Jalankan hanya verifikasi yang diotorisasi; tutup dengan daftar hasil dan approval untuk rilis.

## Suggested Modular Architecture
```text
backend/
  src/
    app.js
    server.js
    config/       # env, database pool, CORS
    middleware/   # auth, roles, validation, errors, request id
    repositories/ # SQL terparameterisasi dan akses data
    services/     # aturan bisnis dan transaksi
    controllers/  # HTTP mapping dan envelope
    routes/       # router /api/v1
    utils/        # errors, pagination, response helpers, logger
  database/      # migrations/seeds as adopted
  .env.example
```
Repository hanya mengurus SQL; service aturan domain/transaksi; controller HTTP. Konfigurasi pool menggunakan `mysql2/promise`, tanpa ORM.
