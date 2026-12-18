# Operasional Backend

Panduan konfigurasi dan menjalankan server termasuk fitur Phase 1–6 ada di [backend-setup.md](./backend-setup.md).

API versi `/api/v1`. Cek kesiapan server dan koneksi MySQL lewat `GET /api/v1/health`. Fitur autentikasi memerlukan `JWT_SECRET` berisi minimal 32 karakter acak dan akun dengan hash bcrypt valid. Akun pada seed demo memakai hash placeholder dan tidak dapat dipakai login.
