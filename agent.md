# Backend Agent Contract

## Project Identity
Backend portal keuangan El-Husni Center. Stack yang ditetapkan: Express.js, MySQL 8+, driver `mysql2/promise`, SQL eksplisit, REST JSON `/api/v1`. SOT berada pada folder ini; frontend saat ini adalah `src/App.jsx`.

## Source of Truth Priority
1. Instruksi eksplisit user terbaru.
2. Dokumen SOT yang telah disetujui user: `docs/prd.md`, `docs/API_SPECH.md`, `database/demoData.sql`, `docs/implementation_plan.md`.
3. Kontrak perilaku/data pada frontend `src/App.jsx` untuk kebutuhan UI yang belum dirinci SOT.
4. Keputusan implementasi yang dicatat dan disetujui; jangan diam-diam menyimpang.

Jika SOT bertentangan dengan dummy, ikuti SOT disetujui dan catat dampak mapping. Sebelum approval Phase 0, dokumen ini adalah rancangan untuk review, bukan izin melewati gate.

## Mandatory Rules
- Dilarang memakai ORM/query builder sebagai lapisan persistence; akses MySQL melalui `mysql2/promise`.
- Semua SQL memakai parameter binding. Dilarang menyusun SQL dengan string concatenation/interpolasi dari input; identifier dinamis harus dari allowlist.
- Pisahkan `repositories/` (SQL), `services/` (aturan bisnis/transaksi), `controllers/` (HTTP), dan `routes/` (routing).
- Ikuti envelope, status, nama field, dan role pada API spec; jangan mengembalikan password hash, token rahasia, atau storage path.
- Gunakan transaksi SQL untuk perubahan lintas tabel dan audit perubahan sensitif.
- Rahasia hanya dari environment; validasi input dan otorisasi ownership setiap request.
- Patuhi phase gate: berhenti setelah menyelesaikan satu phase dan berikan ringkasan/bukti untuk approval sebelum phase selanjutnya.
- Seed SQL dan data frontend harus sinkron; jangan mengubah dummy tanpa mencatat mapping.

## Hard Prohibitions
- Tidak membuat implementasi phase berikutnya sebelum approval gate sebelumnya.
- Tidak menaruh SQL di controller/service, atau aturan bisnis di controller.
- Tidak mengirim komunikasi eksternal (WA/email) seolah sukses tanpa integrasi yang disetujui.
- Tidak menyimpan password plaintext, mempercayai userId dari body untuk ownership, atau mengungkap error SQL/stack ke klien.
