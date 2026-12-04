import { Router } from 'express';
import {
  getSchedule,
  getWeeklySchedule,
  createBooking,
  getMyBookings,
  getAllBookings,
  cancelBooking,
  confirmPayment,
  markCompleted,
  getBookingDetail,
  renderPrintReceipt,
  downloadBookingPdf,
} from '../controllers/bookingController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// c. Penyewa melihat jadwal ketersediaan harian
router.get('/schedule', getSchedule);

// NILAI TAMBAHAN 1: Halaman Jadwal Mingguan (7 hari) untuk satu lapangan
router.get('/weekly-schedule', getWeeklySchedule);

// NILAI TAMBAHAN 2: Unduh bukti booking sebagai file PDF
router.get('/:id/pdf', downloadBookingPdf);

// f. Halaman bukti booking siap cetak di browser (window.print())
router.get('/:id/print', renderPrintReceipt);

// c & e. Buat booking baru (Penyewa mandiri atau Petugas walk-in)
router.post('/', authenticateToken, createBooking);

// d + NILAI TAMBAHAN: Riwayat booking penyewa (Server-Side Search, Sort, Pagination/Infinite Scroll)
router.get('/my-bookings', authenticateToken, authorizeRoles('penyewa'), getMyBookings);

// e & i + NILAI TAMBAHAN: Seluruh daftar booking (Server-Side Search, Sort, Pagination/Infinite Scroll)
router.get('/', authenticateToken, authorizeRoles('petugas', 'admin'), getAllBookings);

// f. Detail bukti booking (JSON)
router.get('/:id', authenticateToken, getBookingDetail);

// d & e. Pembatalan booking
router.put('/:id/cancel', authenticateToken, cancelBooking);

// e. Petugas & Admin mengonfirmasi pembayaran
router.put('/:id/confirm', authenticateToken, authorizeRoles('petugas', 'admin'), confirmPayment);

// e. Petugas & Admin menandai booking selesai
router.put('/:id/complete', authenticateToken, authorizeRoles('petugas', 'admin'), markCompleted);

export default router;
