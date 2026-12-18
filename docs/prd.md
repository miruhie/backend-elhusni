# Product Requirements Document — Backend

## Product Vision
Menyediakan backend aman dan konsisten bagi portal keuangan El-Husni Center untuk mengelola siswa, tagihan, pembayaran, verifikasi, kuitansi, dan laporan.

## Problem Statement
Frontend React saat ini memakai konstanta lokal dan state prototipe. Data tidak persisten, autentikasi hanya simulasi, alur unggah bukti tidak tersimpan, serta angka dasbor tidak dihitung dari transaksi.

## Goals
- Mengganti data dummy dengan REST API `/api/v1` yang didukung MySQL 8+ dan `mysql2/promise` tanpa ORM.
- Mendukung aktor admin dan orang tua dengan akses berbasis peran.
- Menjaga jejak pembayaran, verifikasi, dan penerbitan kuitansi secara transaksional.
- Mempertahankan nama, ID siswa, status, periode, dan nominal yang dikenali UI.

## Non-Goals
- Integrasi payment gateway sungguhan, pengiriman WA/email, penyimpanan object cloud, multi-sekolah, dan migrasi UI bukan bagian backend awal.
- SQL demo bukan kredensial siap produksi dan bukan pengganti migrasi terkelola.
- Statistik agregat historis lengkap tidak dapat disimpulkan dari lima siswa demo.

## Target Consumer / Actor
- Admin sekolah: mengelola siswa/tagihan, melihat ringkasan, meninjau bukti, mengirim pengingat (catatan aktivitas), dan melihat laporan.
- Orang tua: melihat hanya siswa yang terhubung kepadanya, tagihan dan riwayat, membuat instruksi pembayaran, mengirim bukti, serta mengambil kuitansi.
- Frontend React: consumer HTTP JSON dengan envelope standar.

## Database Schema Overview
Implementasi kanonik demo ada di `database/demoData.sql`. Tabel: `school_configuration` (nama sekolah/tahun ajaran), `users` (admin/parent, hash kata sandi), `students` (student_number dan kelas), `invoices` (tagihan/status), `payment_methods`, `payments` (instruksi, bukti, status/verifikator), `receipts` (nomor kuitansi unik), `audit_logs` (jejak perubahan). Relasi: siswa ke wali opsional; tagihan ke siswa; pembayaran ke tagihan dan metode; kuitansi satu per pembayaran; audit ke pengguna. Tabel operasional sengaja terpisah dari entitas dummy yang hanya ada di UI.

Seed memuat lima siswa: Nadia Azzahra HS-2024-018/Kelas 5A; Muhammad Farhan HS-2023-064/Kelas 6B; Aisyah Rahma HS-2025-102/Kelas 4A; Zahra Amalia HS-2024-039/Kelas 5B; Rafi Kurniawan HS-2022-011/Kelas 6A. Tagihan memuat SPP Mei Rp850.000, uang kegiatan Rp275.000, SPP April/Maret Rp850.000 dan buku paket Rp320.000. Label UI “Menunggu Verifikasi”, “Belum Bayar”, “Lunas” dipetakan ke `pending_verification`, `unpaid`, `paid`; payment status berbeda dan tidak boleh dianggap sinonim. Ringkasan UI statis (Rp42.850.000, 8 antrean, 131 siswa, dst.) bukan hasil seed dan API wajib menghitung berdasarkan data aktual.

## Functional Requirements
- **FR-01 Authentication:** login kredensial, hash password, JWT access token, logout/revoke sesuai strategi sesi, identitas dan role tersedia ke UI. Dilarang mengembalikan hash.
- **FR-02 Authorization:** endpoint admin dibatasi role admin; orang tua hanya membaca data siswa dengan `parent_user_id` miliknya.
- **FR-03 Health:** endpoint health mengembalikan status layanan dan DB secara aman tanpa rahasia.
- **FR-04 Dashboard:** agregasi pemasukan terverifikasi, tagihan menunggu verifikasi, pengeluaran (jika modul pengeluaran ditambahkan kemudian), siswa aktif, pendapatan bulanan, distribusi metode; setiap statistik memiliki periode dan sumber yang jelas.
- **FR-05 Student CRUD:** daftar, detail, buat, ubah, nonaktifkan siswa; pencarian nama/nomor, filter status/kelas dan paginasi. Nomor siswa unik.
- **FR-06 Invoice CRUD:** daftar/detail/buat/ubah/batalkan tagihan; filter siswa/status/periode; validasi nominal positif, tanggal dan keterkaitan siswa.
- **FR-07 Payment initiation:** orang tua dapat membuat instruksi untuk tagihan miliknya dan memilih metode aktif. Validasi status dan nilai terutang.
- **FR-08 Proof submission:** orang tua mengirim metadata bukti berkas; batas/validasi berkas mengikuti policy deployment, simpan hanya storage key, jangan percaya nama/path dari klien.
- **FR-09 Verification:** admin melihat antrean, menyetujui atau menolak dengan alasan; perubahan payment/invoice/receipt/audit atomik. Persetujuan membuat satu kuitansi unik dan menandai tagihan lunas.
- **FR-10 Receipts/history:** daftar riwayat terotorisasi, detail kuitansi, endpoint unduh/print metadata. Tidak mengarang PDF jika renderer belum tersedia.
- **FR-11 Reminders:** membuat catatan pengingat (actor, siswa/tagihan/waktu); pengiriman eksternal di luar lingkup.
- **FR-12 Reports:** laporan pembayaran dan status tagihan dengan rentang tanggal, metode, kelas; agregasi dan total dapat direkonsiliasi dengan daftar.
- **FR-13 Configuration:** baca/ubah konfigurasi sekolah dan metode bayar (admin).
- **FR-14 Audit:** catat perubahan sensitif tanpa data rahasia.

## Non-Functional Requirements
- Semua nilai parameter SQL memakai placeholder `?`/parameter binding; identifier/order-by dinamis dipilih dari allowlist. Tidak ada interpolasi/concatenation input ke SQL.
- Gunakan transaksi InnoDB untuk operasi multi-tabel, terutama verifikasi, rollback saat gagal, dan cegah verifikasi ganda.
- Response konsisten `{ success, message, data, meta }`; tanggal ISO 8601, uang JSON number atau string desimal yang konsisten (pilih string desimal agar presisi).
- Error terpusat: validasi 400/422, autentikasi 401, izin 403, tidak ditemukan 404, konflik 409, kegagalan tak terduga 500 tanpa stack/SQL ke klien.
- Rahasia via environment, password hash adaptif, JWT secret kuat, validasi input, rate limit auth, CORS terbatas, upload aman, log tanpa token/Pii berlebihan.
- Pool koneksi terkonfigurasi, timeout, graceful shutdown, indeks pada filter/foreign key, pagination dibatasi.
- Waktu tersimpan konsisten (UTC untuk timestamp), tampilan memakai Asia/Jakarta. Semua endpoint versi `/api/v1`.
