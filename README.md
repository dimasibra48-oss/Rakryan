# Backend ArenaLapang (Node.js + Express.js + MySQL / phpMyAdmin)

Backend RESTful API untuk Sistem Penyewaan Lapangan (**ArenaLapang**). Dibuat menggunakan arsitektur modular yang memisahkan **routes**, **controllers**, **middlewares**, dan **database configuration**.

---

## 📁 Struktur Direktori

```text
arenalapang-be/
├── config/
│   └── database.js         # Pool koneksi MySQL (mysql2/promise)
├── controllers/
│   ├── authController.js   # Daftar, login, logout, profil
│   ├── fieldController.js  # CRUD Lapangan (Admin & Publik)
│   ├── bookingController.js# Jadwal harian & mingguan, booking, PDF, bukti cetak
│   ├── userController.js   # Manajemen User (Admin)
│   ├── reportController.js # Rekap pendapatan & ekspor Excel/PDF
│   └── auditController.js  # Riwayat audit log dengan server-side search & sort
├── middleware/
│   ├── authMiddleware.js   # Autentikasi JWT & Otorisasi Role (RBAC)
│   └── auditMiddleware.js  # Pencatatan riwayat aktivitas (audit log)
├── routes/
│   ├── authRoutes.js       # Route autentikasi
│   ├── fieldRoutes.js      # Route data lapangan
│   ├── bookingRoutes.js    # Route booking & jadwal
│   ├── userRoutes.js       # Route manajemen user
│   ├── reportRoutes.js     # Route laporan & ekspor
│   ├── auditRoutes.js      # Route audit log
│   └── index.js            # Pendaftaran route terpusat
├── scripts/
│   ├── initDb.js           # Inisialisasi otomatis database & tabel
│   └── seed.js             # Mengisi data awal dummy (users, lapangan, booking)
├── database.sql            # Skrip SQL untuk Import ke phpMyAdmin
├── server.js               # Entry point utama aplikasi Express
├── package.json            # Dependensi dan script
└── .env                    # Konfigurasi database & environment
```

---

## 🌟 Fitur Tambahan (Nilai Plus / Bonus)

1. **Server-Side Processing untuk Booking & Audit Log**:
   - **Pencarian (Search)**:
     - Booking: filter multi-kolom (`id`, `customer_name`, `phone`, `field_name`, `status`).
     - Audit Log: filter multi-kolom (`actor`, `activity`, `action`).
   - **Pengurutan (Sort)**:
     - Parameter `sortBy` dan `sortOrder` (`ASC` / `DESC`) dengan whitelist yang aman dari SQL Injection.
   - **Pagination / Infinite Scroll**:
     - Parameter `page` dan `limit`.
     - Mengembalikan metadata lengkap: `{ page, limit, total, totalPages, hasNextPage, hasPrevPage }` yang siap digunakan untuk pagination biasa maupun infinite scroll.

2. **Jadwal Mingguan (7 Hari) untuk Satu Lapangan**:
   - Endpoint: `GET /api/bookings/weekly-schedule?fieldId=LPG-01&startDate=2026-11-20`
   - Menghasilkan matriks 7 hari berturut-turut lengkap dengan slot jam operasional (`08:00 - 22:00`), status ketersediaan (`available` atau `booked`), nama pemesan, dan kode booking.

3. **Unduh Bukti Booking sebagai File PDF**:
   - Endpoint: `GET /api/bookings/:id/pdf`
   - Menghasilkan dokumen PDF resmi menggunakan library **PDFKit** lengkap dengan logo, kode booking, badge status, rincian sewa, kotak total biaya, petunjuk check-in, dan footer otomatis.

---

## ⚡ Fitur Utama (Sesuai Soal)

1. **Autentikasi & Akun Dummy (Poin a)**:
   - Registrasi dan login dengan `username` dan `password`.
   - Password disimpan dalam bentuk **hash (bcrypt)**.
   - Fitur **Logout** dengan pencatatan riwayat sesi ke audit log.
   - Skrip **seed** menyediakan:
     - **1 Admin**: `admin` / `password123`
     - **1 Petugas**: `petugas` / `password123`
     - **3 Penyewa**: `budi` / `password123`, `dewi` / `password123`, `andi` / `password123`
     - **4 Lapangan**: Futsal, Badminton, Basket, Mini Soccer.

2. **Manajemen Lapangan & User oleh Admin (Poin b)**:
   - Admin dapat menambah, mengubah, dan menghapus lapangan (nama, jenis, tarif per jam, jam buka, jam tutup, status).
   - Admin dapat melihat, menambah, mengubah data user, dan mengaktifkan/menonaktifkan akun user.

3. **Jadwal & Booking oleh Penyewa (Poin c)**:
   - Penyewa dapat mengecek slot jam harian (`/api/bookings/schedule`) dan mingguan (`/api/bookings/weekly-schedule`).
   - Membuat booking dengan memilih lapangan, tanggal, jam mulai, dan jam selesai.
   - Durasi dan total biaya dihitung secara otomatis oleh sistem.
   - Status awal booking: `menunggu_pembayaran`.
   - Terdapat **validasi anti-bentrok** (mencegah double booking pada slot yang sama).

4. **Riwayat & Pembatalan oleh Penyewa (Poin d)**:
   - Penyewa melihat riwayat pemesanan miliknya.
   - Penyewa **hanya dapat membatalkan** booking yang statusnya masih `menunggu_pembayaran`.

5. **Akses Petugas Lapangan (Poin e)**:
   - Petugas dapat membuat booking atas nama penyewa (*walk-in booking*).
   - Petugas dapat melihat seluruh daftar booking dengan pencarian & filter.
   - Petugas dapat mengonfirmasi pembayaran (status menjadi `dikonfirmasi`).
   - Petugas dapat membatalkan booking.
   - Petugas dapat menandai booking selesai (status menjadi `selesai`).

6. **Bukti Booking Siap Cetak (Poin f)**:
   - Endpoint `/api/bookings/:id/print` menampilkan halaman struk resmi yang langsung terhubung ke fungsi cetak browser (`window.print()`) dan memiliki tombol unduh PDF.

7. **Rekap Pendapatan & Ekspor Excel/PDF (Poin g)**:
   - Rekap pendapatan per lapangan berdasarkan rentang tanggal yang dipilih admin.
   - Ekspor langsung ke file **Excel (.xlsx)** via `/api/reports/revenue/export-excel`.
   - Tampilan cetak/ekspor **PDF** via `/api/reports/revenue/export-print`.

8. **Audit Log & Keamanan (Poin h)**:
   - Mencatat otomatis aktivitas penting: **LOGIN**, **LOGOUT**, **BOOKING**, **BAYAR**, **BATAL**, **SELESAI**, dan **EXPORT** (siapa pelakunya, aksinya apa, kapan).
   - Admin dapat memantau riwayat audit log.

9. **Pagination / LIMIT (Poin i)**:
   - Daftar booking dan riwayat audit log menerapkan klausa `LIMIT` & `OFFSET` (pagination) sehingga query tetap ringan dan cepat.

---

## 🛠️ Cara Menjalankan

### 1. Buka XAMPP dan Nyalakan MySQL
Buka aplikasi **XAMPP Control Panel**, lalu klik tombol **Start** pada modul **Apache** dan **MySQL**.

### 2. Buat Database di phpMyAdmin
Anda bisa memilih salah satu dari dua cara berikut:

- **Cara A (Manual via Browser phpMyAdmin)**:
  1. Buka browser: [http://localhost/phpmyadmin](http://localhost/phpmyadmin)
  2. Klik menu **Import**.
  3. Pilih file `database.sql` yang ada di dalam folder `arenalapang-be`.
  4. Klik **Go** / **Kirim**.

- **Cara B (Otomatis via Command Prompt)**:
  ```bash
  cd arenalapang-be
  npm run init-db
  ```

### 3. Install Dependensi (Jika Belum)
```bash
npm install
```

### 4. Jalankan Skrip Seed Data Dummy
Untuk mengisi database dengan akun dummy dan lapangan:
```bash
npm run seed
```

### 5. Jalankan Server Backend
```bash
npm start
```
Atau dengan auto-reload (watch mode):
```bash
npm run dev
```
Server akan aktif di: `http://localhost:5000`

---

## 🔑 Data Akun Dummy untuk Uji Coba

| Peran (Role) | Username | Password | Email | Nama Lengkap |
|---|---|---|---|---|
| **Admin** | `admin` | `password123` | admin@arenalapang.id | Rudi Hartono |
| **Petugas** | `petugas` | `password123` | petugas@arenalapang.id | Siti Rahma |
| **Penyewa 1** | `budi` | `password123` | budi.santoso@email.com | Budi Santoso |
| **Penyewa 2** | `dewi` | `password123` | dewi.lestari@email.com | Dewi Lestari |
| **Penyewa 3** | `andi` | `password123` | andi.wijaya@email.com | Andi Wijaya |

---

## 📡 Ringkasan Endpoint API Utama

| Modul | Method | Endpoint | Deskripsi & Parameter | Akses |
|---|---|---|---|---|
| **Auth** | `POST` | `/api/auth/register` | Daftar akun penyewa baru | Publik |
| | `POST` | `/api/auth/login` | Login (mendapatkan JWT) | Publik |
| | `POST` | `/api/auth/logout` | Logout & catat log | Terautentikasi |
| | `GET` | `/api/auth/profile` | Ambil profil saat ini | Terautentikasi |
| **Lapangan** | `GET` | `/api/fields` | Ambil semua lapangan | Publik |
| | `POST` | `/api/fields` | Tambah lapangan baru | Admin |
| | `PUT` | `/api/fields/:id` | Update data lapangan | Admin |
| | `DELETE` | `/api/fields/:id` | Hapus lapangan | Admin |
| **Booking** | `GET` | `/api/bookings/schedule` | Cek slot harian (`?fieldId=&date=`) | Publik |
| | `GET` | `/api/bookings/weekly-schedule` | **Jadwal 7 hari mingguan** (`?fieldId=&startDate=`) | Publik |
| | `POST` | `/api/bookings` | Buat pemesanan baru | Penyewa / Petugas |
| | `GET` | `/api/bookings/my-bookings` | Riwayat booking saya (`?search=&sortBy=&sortOrder=&page=&limit=`) | Penyewa |
| | `GET` | `/api/bookings` | Seluruh booking (`?search=&status=&date=&sortBy=&sortOrder=&page=&limit=`) | Petugas & Admin |
| | `PUT` | `/api/bookings/:id/cancel` | Batalkan pemesanan | Penyewa / Petugas |
| | `PUT` | `/api/bookings/:id/confirm` | Konfirmasi pembayaran | Petugas & Admin |
| | `PUT` | `/api/bookings/:id/complete`| Tandai booking selesai | Petugas & Admin |
| | `GET` | `/api/bookings/:id/pdf` | **Unduh bukti booking file PDF asli** | Publik / Browser |
| | `GET` | `/api/bookings/:id/print` | Halaman cetak bukti booking browser | Publik / Browser |
| **User** | `GET` | `/api/users` | Daftar seluruh user (`?search=&role=&page=&limit=`) | Admin |
| | `POST` | `/api/users` | Tambah user baru | Admin |
| | `PATCH`| `/api/users/:id/toggle-status` | Aktif/Nonaktifkan user | Admin |
| **Laporan** | `GET` | `/api/reports/revenue` | Rekap pendapatan JSON | Admin |
| | `GET` | `/api/reports/revenue/export-excel` | Download laporan Excel (.xlsx) | Admin |
| | `GET` | `/api/reports/revenue/export-print` | Cetak laporan / Print to PDF | Admin |
| **Audit** | `GET` | `/api/audit-logs` | Riwayat audit log (`?search=&action=&sortBy=&sortOrder=&page=&limit=`) | Admin |
