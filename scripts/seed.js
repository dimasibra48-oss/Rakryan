import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

async function seedData() {
  console.log('--- Seeding Data Dummy ArenaLapang ---');

  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || '3306', 10);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'arenalapang_db';

  let connection;
  try {
    connection = await mysql.createConnection({ host, port, user, password, database });
    console.log(` Terhubung ke database: ${database}`);

    // Nonaktifkan foreign key check sementara untuk reset bersih
    await connection.query('SET FOREIGN_KEY_CHECKS = 0;');
    await connection.query('TRUNCATE TABLE audit_logs;');
    await connection.query('TRUNCATE TABLE bookings;');
    await connection.query('TRUNCATE TABLE fields;');
    await connection.query('TRUNCATE TABLE users;');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1;');
    console.log('[1/4] Tabel berhasil dibersihkan.');

    // 1. Seed Akun Dummy (Password: password123)
    const salt = await bcrypt.genSalt(10);
    const defaultHashedPassword = await bcrypt.hash('password123', salt);

    const dummyUsers = [
      // 1 Admin
      ['USR-ADM-01', 'admin', 'Rudi Hartono', 'admin@arenalapang.id', '0811-2233-4455', defaultHashedPassword, 'admin', 1],
      // 1 Petugas
      ['USR-PTG-02', 'petugas', 'Siti Rahma', 'petugas@arenalapang.id', '0812-9876-5432', defaultHashedPassword, 'petugas', 1],
      // 3 Penyewa (Minimal 2 penyewa)
      ['USR-PNY-00842', 'budi', 'Budi Santoso', 'budi.santoso@email.com', '0812-3456-7890', defaultHashedPassword, 'penyewa', 1],
      ['USR-PNY-00610', 'dewi', 'Dewi Lestari', 'dewi.lestari@email.com', '0857-2211-4433', defaultHashedPassword, 'penyewa', 1],
      ['USR-PNY-00101', 'andi', 'Andi Wijaya', 'andi.wijaya@email.com', '0813-9988-1122', defaultHashedPassword, 'penyewa', 1],
    ];

    const userSql = `
      INSERT INTO users (id, username, name, email, phone, password, role, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;
    for (const u of dummyUsers) {
      await connection.execute(userSql, u);
    }
    console.log(`[2/4] ${dummyUsers.length} Pengguna dummy berhasil diisi (1 Admin, 1 Petugas, 3 Penyewa).`);

    // 2. Seed Lapangan (Minimal 3 lapangan)
    const dummyFields = [
      ['LPG-01', 'Lapangan A — Futsal', 'Futsal', 150000, 8, 22, 'Aktif', 'Indoor · Lantai Vinyl'],
      ['LPG-02', 'Lapangan B — Badminton', 'Badminton', 75000, 8, 22, 'Aktif', 'Indoor · Karpet Standar'],
      ['LPG-03', 'Lapangan C — Basket', 'Basket', 200000, 8, 22, 'Aktif', 'Semi-Indoor · Parket'],
      ['LPG-04', 'Lapangan D — Mini Soccer', 'Mini Soccer', 350000, 7, 23, 'Perbaikan', 'Outdoor · Rumput Sintetis'],
    ];

    const fieldSql = `
      INSERT INTO fields (id, name, type, price, open_hour, close_hour, status, info, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;
    for (const f of dummyFields) {
      await connection.execute(fieldSql, f);
    }
    console.log(`[3/4] ${dummyFields.length} Lapangan berhasil diisi.`);

    // 3. Seed Pemesanan (Bookings) Contoh
    const today = new Date().toISOString().split('T')[0];
    const dummyBookings = [
      ['BK-0145', 'USR-PNY-00101', 'Andi Wijaya', '0813-9988-1122', 'LPG-01', today, 18, 19, 1, JSON.stringify([18]), 150000, 'menunggu_pembayaran', 'USR-PNY-00101'],
      ['BK-0142', 'USR-PNY-00842', 'Budi Santoso', '0812-3456-7890', 'LPG-01', today, 19, 21, 2, JSON.stringify([19, 20]), 300000, 'dikonfirmasi', 'USR-PNY-00842'],
      ['BK-0140', 'USR-PNY-00610', 'Dewi Lestari', '0857-2211-4433', 'LPG-02', today, 15, 17, 2, JSON.stringify([15, 16]), 150000, 'selesai', 'USR-PNY-00610'],
      ['BK-0136', null, 'Fajar Nugroho', '0821-7766-5544', 'LPG-03', today, 11, 12, 1, JSON.stringify([11]), 200000, 'dibatalkan', 'USR-PTG-02'],
      ['BK-0139', 'USR-PNY-00842', 'Budi Santoso', '0812-3456-7890', 'LPG-02', today, 9, 11, 2, JSON.stringify([9, 10]), 150000, 'menunggu_pembayaran', 'USR-PNY-00842'],
      ['BK-0130', null, 'Hendra (Walk-in)', '0852-1111-2222', 'LPG-01', today, 8, 9, 1, JSON.stringify([8]), 150000, 'selesai', 'USR-PTG-02'],
      ['BK-0131', null, 'Tim Garuda (Walk-in)', '0877-3333-4444', 'LPG-01', today, 10, 11, 1, JSON.stringify([10]), 150000, 'dikonfirmasi', 'USR-PTG-02'],
    ];

    const bookingSql = `
      INSERT INTO bookings 
      (id, user_id, customer_name, phone, field_id, booking_date, start_hour, end_hour, duration, hours_json, total_price, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;
    for (const b of dummyBookings) {
      await connection.execute(bookingSql, b);
    }
    console.log(`[4/4] ${dummyBookings.length} Pemesanan contoh berhasil diisi.`);

    // 4. Seed Audit Logs
    const dummyLogs = [
      ['USR-PTG-02', 'Siti Rahma (Petugas)', 'BAYAR', 'Konfirmasi pembayaran booking #BK-0142'],
      ['USR-ADM-01', 'Rudi Hartono (Admin)', 'FIELD_MGMT', 'Ubah status LPG-04 ke Perbaikan'],
      ['USR-PNY-00842', 'Budi Santoso (Penyewa)', 'BOOKING', 'Buat booking baru #BK-0142'],
      ['USR-ADM-01', 'Rudi Hartono (Admin)', 'EXPORT', 'Ekspor rekap pendapatan ke Excel rentang 2026-11-01 s/d 2026-11-20'],
      ['USR-ADM-01', 'Rudi Hartono (Admin)', 'LOGIN', 'User login ke sistem: admin'],
    ];

    const logSql = `
      INSERT INTO audit_logs (user_id, actor, action, activity, created_at)
      VALUES (?, ?, ?, ?, NOW())
    `;
    for (const l of dummyLogs) {
      await connection.execute(logSql, l);
    }

    console.log('\n Semuanya selesai! Akun dummy yang tersedia:');
    console.table([
      { Role: 'Admin', Username: 'admin', Password: 'password123', Nama: 'Rudi Hartono' },
      { Role: 'Petugas', Username: 'petugas', Password: 'password123', Nama: 'Siti Rahma' },
      { Role: 'Penyewa', Username: 'budi', Password: 'password123', Nama: 'Budi Santoso' },
      { Role: 'Penyewa', Username: 'dewi', Password: 'password123', Nama: 'Dewi Lestari' },
      { Role: 'Penyewa', Username: 'andi', Password: 'password123', Nama: 'Andi Wijaya' },
    ]);
  } catch (error) {
    console.error(' Terjadi kesalahan saat seeding:', error.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

seedData();
