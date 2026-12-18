# API Specification — El-Husni Center

Base URL `/api/v1`; JSON UTF-8. API memetakan data seed `database/demoData.sql`. Endpoint `/health` publik. Endpoint lain memakai `Authorization: Bearer <JWT>` kecuali login. Admin-only ditandai **Admin**; parent hanya data miliknya. Jangan kirim `password_hash`/storage path ke klien.

## Envelope & Error Format
Semua response:
```json
{"success":true,"message":"Berhasil","data":{},"meta":{"requestId":"req-123"}}
```
List memakai `data.items` dan `meta`: `{"requestId":"req-123","page":1,"limit":20,"totalItems":5,"totalPages":1}`. Error juga envelope. Validasi 422 menyediakan `errors` di root sebagai map nama field ke daftar pesan bahasa Indonesia, misalnya `{"success":false,"message":"Validasi gagal","data":null,"errors":{"email":["Format email tidak valid"]},"meta":{"requestId":"req-123","code":"VALIDATION_FAILED","errors":{"email":["Format email tidak valid"]}}}`.

HTTP: 200 sukses baca/ubah; 201 dibuat; 204 hanya tanpa body jika eksplisit; 400 sintaks/filter; 401 token tidak ada/tidak sah; 403 role/ownership ditolak; 404 resource tidak ada; 409 konflik status/duplikasi; 422 validasi semantik; 429 pembatasan; 500 kesalahan tak terduga; 503 DB/layanan tidak siap.

Status canonical invoice: `unpaid`, `pending_verification`, `paid`, `cancelled` (UI: Belum Bayar, Menunggu Verifikasi, Lunas). Payment: `initiated`, `submitted`, `pending_verification`, `verified`, `rejected`, `failed`. Nominal sebagai string desimal (`"850000.00"`); tanggal ISO 8601. Filter list mendukung `page` (default 1), `limit` (default 20, maks 100), `q` jika relevan.

## Health
### `GET /health` — publik
200:
```json
{"success":true,"message":"Layanan tersedia","data":{"status":"ok","database":"ok","timestamp":"2025-05-08T03:00:00.000Z"},"meta":{"requestId":"req-123"}}
```
DB gagal: 503 dengan `data.status="degraded"`; jangan menyertakan detail kredensial.

## Authentication
### `POST /auth/login` — publik
Request admin: `{"username":"aditya.rahman","password":"..."}`. Parent dapat memakai username atau `studentNumber` terhubung dan kredensial yang ditetapkan akun.
Response 200:
```json
{"success":true,"message":"Login berhasil","data":{"accessToken":"<jwt>","tokenType":"Bearer","expiresIn":3600,"user":{"userId":1,"fullName":"Aditya Rahman","role":"admin"}},"meta":{"requestId":"req-123"}}
```
401 kredensial salah. Tidak ada akun/password demo yang aman disediakan; hash placeholder pada seed harus diganti.
### `POST /auth/logout` — auth
Token Bearer aktif dicabut dan tidak dapat dipakai lagi; response 200 `{success:true,message:"Logout berhasil",data:null,meta:{requestId:"req-123"}}`.
### `GET /auth/me` — auth
Data identitas; untuk parent sertakan siswa terkait terbatas. Contoh admin:
```json
{"success":true,"message":"Profil pengguna","data":{"userId":1,"fullName":"Aditya Rahman","role":"admin"},"meta":{"requestId":"req-123"}}
```
Implementasi juga mengembalikan `email`, `username`, dan `phone` untuk profil pengguna yang sedang login.
### `PATCH /auth/me` — auth
Memperbarui subset `fullName`, `email`, `phone` milik token aktif; tidak menerima `userId` dari body. Avatar tidak tersedia pada skema saat ini.

## Dashboard & Configuration
### `GET /dashboard/summary` — Admin
Query `period=month&from=2025-05-01&to=2025-05-31`. Response `data`: `totalIncome`, `pendingVerificationCount`, `activeStudentCount`, `monthlyRevenue:[{period,amount}]`, `paymentMethodDistribution:[{methodCode,displayName,transactionCount,sharePercent}]`. `totalIncome` dihitung dari pembayaran verified pada rentang; jangan gunakan angka dekoratif UI Rp42.850.000/131/248 sebagai data aktual.
### `GET /dashboard/activity` — Admin
Audit terbaru, paginasi.
### `GET /configuration` — auth
Mengembalikan `schoolName`, `academicYear`, `currencyCode`, `timezone`.
### `PATCH /configuration` — Admin
Request `{"schoolName":"El-Husni Center","academicYear":"2024/2025"}`; 200 objek konfigurasi.

## Settings
Semua endpoint memerlukan JWT. URL kanonik mengikuti base `/api/v1`; alias `/api/settings` juga disediakan sesuai endpoint permintaan.

### `GET /settings`
Mengembalikan `id`, `name`, `email`, `phone`, `avatar_url`, `role`, `theme`, `notifications_enabled`, dan preferensi `notifications`. `avatar_url` adalah URL absolut dari `AVATAR_PUBLIC_BASE_URL`. Untuk admin disertai `bimbel_settings`; untuk parent disertai daftar `students` milik akun tersebut beserta jumlah invoice/pembayaran dan saldo tagihan. Role pada respons Settings ditulis `orang_tua` untuk akun parent.

### `PUT /settings/profile`
Memperbarui `fullName`, `email`, `phone` serta foto opsional pada field multipart `avatar` (JPG/PNG/WEBP, maks 2 MB). Foto lama dihapus setelah foto baru tersimpan; response `data` berisi snapshot Settings terbaru.

### `PUT /settings/password`
Request `{"current_password":"...","new_password":"minimal 8 karakter"}`. Kata sandi saat ini harus benar.

### `PUT /settings/preferences`
Request mendukung `theme` (`light`, `dark`, atau `system`), `notifications_enabled` boolean, dan/atau `notifications` berisi boolean `email`, `whatsapp`, dan/atau `push`. Response `data` berisi snapshot Settings terbaru.

### `PUT /settings/bimbel` — Admin
Memperbarui satu atau lebih field `bimbel_name`, `bimbel_address`, `bimbel_phone`, `payment_due_days`, `late_fee_amount`, `bank_account_info`, dan `auto_reminder_enabled`. Parent memperoleh 403 dengan pesan khusus. Response `data` berisi snapshot Settings terbaru. Data awal tersedia melalui seed `database/demoData.sql` atau migrasi `database/migrations/20261216_settings.sql`.
### `GET /payment-methods` — auth
Daftar metode aktif. Contoh item `{"paymentMethodId":1,"methodCode":"va_bca","displayName":"Virtual account BCA","methodType":"virtual_account"}`.
### `POST /payment-methods` — Admin
Request `{"methodCode":"va_bca","displayName":"Virtual account BCA","methodType":"virtual_account","isEnabled":true}`; 201.
### `PATCH /payment-methods/{paymentMethodId}` — Admin
Ubah nama/aktif. 200.

## Students
### `GET /students` — Admin; parent hanya siswa miliknya
Query `q`, `gradeName`, `status` (status siswa aktif/nonaktif), `page`, `limit`. Item menyertakan `paymentStatus` dan `paymentStatusLabel` yang dihitung dari tagihan: `waiting` (Menunggu), `pending_verification` (Menunggu Verifikasi), `paid` (Lunas), atau `overdue` (Menunggak). `billingSummary` memuat jumlah tagihan per status dan saldo berjalan. `paymentStatus` bersifat read-only dan tidak bisa diubah lewat form edit siswa.
```json
{"studentId":1,"studentNumber":"HS-2024-018","fullName":"Nadia Azzahra","gradeName":"Kelas 5A","studentStatus":"active"}
```
### `POST /students` — Admin
Request `{"studentNumber":"HS-2026-001","fullName":"Nama Siswa","gradeName":"Kelas 1A","parentUserId":2}`; 201 resource dengan status pembayaran awal `waiting`. Bila tagihan awal perlu dibuat bersama siswa, kirim objek `initialInvoice` berisi `title`, `billingPeriod`, `academicYear`, dan `amountDue`; `dueDate` opsional, default memakai `payment_due_days` pada pengaturan bimbel. Pembuatan siswa dan tagihan berlangsung dalam satu transaksi. `studentNumber` unik.
### `GET /students/{studentId}` — Admin atau wali terkait; 200 resource beserta status pembayaran hasil hitung.
### `PATCH /students/{studentId}` — Admin
Request subset identitas siswa yang dapat diedit; status pembayaran tidak diterima sebagai input dan selalu berasal dari data invoice.
### `DELETE /students/{studentId}` — Admin
Hapus data siswa secara permanen hanya jika belum memiliki invoice; 200 `{studentId,studentStatus:"deleted"}`. 409 jika siswa memiliki histori tagihan. Untuk menonaktifkan tanpa menghapus data, gunakan `PATCH /students/{studentId}` dengan `studentStatus:"inactive"`.
### `DELETE /students/{studentId}/permanent` — Admin
Alias kompatibilitas untuk penghapusan permanen dengan aturan yang sama.

## Invoices
### `GET /invoices` — Admin; parent data siswanya
Query `studentId`, `status`, `period`, `from`, `to`, pagination. Item contoh:
```json
{"invoiceId":1,"invoiceNumber":"INV-2025-0001","student":{"studentId":1,"studentNumber":"HS-2024-018","fullName":"Nadia Azzahra"},"title":"SPP Bulan Mei 2025","billingPeriod":"2025-05","academicYear":"2024/2025","amountDue":"850000.00","dueDate":"2025-05-10","invoiceStatus":"pending_verification"}
```
### `POST /invoices` — Admin
Request `{"studentId":1,"title":"SPP Bulan Mei 2025","billingPeriod":"2025-05","academicYear":"2024/2025","amountDue":"850000.00","dueDate":"2025-05-10"}`; 201, default unpaid.
### `GET /invoices/{invoiceId}` — Admin/owner parent; 200 item.
### `PATCH /invoices/{invoiceId}` — Admin
Ubah title, amountDue, dueDate hanya sesuai aturan status; 200. Konflik jika sudah dibayar.
### `DELETE /invoices/{invoiceId}` — Admin
Batalkan invoice (status cancelled), 200. Pembayaran historis tetap tersimpan.

## Payments & Verification
### `POST /invoices/{invoiceId}/payments` — parent pemilik invoice
Request `{"paymentMethodId":1}`. 201:
```json
{"success":true,"message":"Instruksi pembayaran dibuat","data":{"paymentId":10,"paymentReference":"PAY-2025-0010","invoiceId":1,"amountPaid":"850000.00","paymentStatus":"initiated","paymentMethod":{"methodCode":"va_bca","displayName":"Virtual account BCA"}},"meta":{"requestId":"req-123"}}
```
### `POST /payments/{paymentId}/proof` — parent pemilik payment
Upload multipart dengan file JPG/PNG/PDF maksimal sesuai konfigurasi (UI memberi 5 MB); response 200 `paymentStatus:"pending_verification"`, jangan menerima path storage dari input JSON.
### `GET /payments` — Admin; parent hanya miliknya
Query `status`, `studentId`, `from`, `to`, pagination. Antrean selalu dihitung dari record pembayaran dan tagihan di database.
### `GET /payments/{paymentId}` — Admin/owner parent; detail payment dan invoice.
### `GET /payments/{paymentId}/proof` — Admin/owner parent
Mengirim berkas bukti dengan pemeriksaan ownership; storage key dan path tidak dikirim sebagai JSON.
### `POST /payments/{paymentId}/verify` — Admin
Request `{"decision":"approve"}`. 200 mengembalikan payment `verified`, invoice `paid`, receiptNumber, misalnya `EH-2025-0418` untuk demo pembayaran April. Proses atomik dan idempoten; konflik jika status final tidak bisa diproses.
### `POST /payments/{paymentId}/reject` — Admin
Request `{"reason":"Bukti tidak terbaca"}`; 200 payment `rejected`, invoice tetap unpaid atau mengikuti kebijakan saldo yang terdokumentasi; audit tercatat.
### `POST /invoices/{invoiceId}/reminders` — Admin
Membuat catatan pengingat internal untuk tagihan `unpaid`; 201 `{reminderId,invoiceId,createdAt,deliveryStatus:"not_sent"}`. Endpoint tidak mengirim pesan eksternal.

## Receipts, History & Reports
### `GET /receipts` — Admin; parent hanya siswanya
Query `studentId`, `from`, `to`, pagination. Item `{receiptId,receiptNumber,paymentReference,studentNumber,studentName,invoiceTitle,amountPaid,issuedAt}`.
### `GET /receipts/{receiptId}` — Admin/owner parent
Contoh demo `receiptNumber:"EH-2025-0418"`, siswa Nadia Azzahra HS-2024-018, SPP Bulan April 2025, dibayar 10 April 2025, `amountPaid:"850000.00"`.
### `GET /receipts/{receiptId}/download` — Admin/owner parent
Menghasilkan dan mengirim PDF (`application/pdf`) dari data kuitansi database; akses tidak boleh membocorkan bukti.

## Parent Annual Summary
### `GET /parent/summary?academicYear=2026/2027` — Parent
`academicYear` opsional; default mengikuti kalender akademik mulai 1 Desember. Ringkasan dan rincian siswa hanya menghitung data yang dimiliki parent pada token aktif, termasuk tagihan, nominal terbayar terverifikasi, dan saldo tagihan.
### `GET /students/{studentId}/payments/history` — Admin/owner parent
Query pagination; berisi transaksi invoice dan payment termasuk April/Maret/Buku Paket Semester 2 sesuai seed.
### `GET /reports/payments` — Admin
Query wajib `from`, `to`; opsional `gradeName`, `paymentMethodId`, `status`, `page`, `limit`. Response `data.items` dan `data.summary` yang memuat `totalVerifiedAmount`, `transactionCount`, `statusCounts`, `monthlyRevenue`, dan `paymentMethodDistribution`; `meta` memuat paginasi.
### `GET /reports/invoices` — Admin
Query tanggal/status/kelas; ringkasan jumlah unpaid, pending_verification, paid, cancelled dan total nominal per status.

## Error examples
Konflik verifikasi:
```json
{"success":false,"message":"Pembayaran sudah diproses","data":null,"meta":{"requestId":"req-123","code":"PAYMENT_ALREADY_FINAL"}}
```
Akses parent ke siswa yang bukan miliknya menghasilkan 403 atau 404 sesuai kebijakan anti-enumerasi yang dipilih dan diterapkan konsisten.
