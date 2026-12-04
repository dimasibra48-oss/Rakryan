import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import routes from './routes/index.js';
import { testConnection } from './config/database.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware Global
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Info & Health Check
app.get('/', (req, res) => {
  res.json({
    ok: true,
    message: 'Backend API Sistem Penyewaan Lapangan (ArenaLapang) Berjalan Normal',
    version: '1.0.0',
    documentation: {
      auth: '/api/auth (register, login, logout, profile)',
      fields: '/api/fields (CRUD data lapangan)',
      bookings: '/api/bookings (jadwal, create, riwayat, konfirmasi bayar, selesai, bukti cetak)',
      users: '/api/users (Admin kelola user)',
      reports: '/api/reports/revenue (rekap pendapatan & ekspor Excel/PDF)',
      auditLogs: '/api/audit-logs (riwayat aktivitas sistem)',
    },
  });
});

// Daftarkan Semua Route API
app.use('/api', routes);

// Handler Route Tidak Ditemukan (404)
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
  });
});

// Handler Error Global (500)
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]', err);
  res.status(500).json({
    ok: false,
    message: 'Terjadi kesalahan internal pada server.',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// Jalankan Server
app.listen(PORT, async () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Server ArenaLapang berjalan di http://localhost:${PORT}`);
  console.log(`======================================================`);
  await testConnection();
});
