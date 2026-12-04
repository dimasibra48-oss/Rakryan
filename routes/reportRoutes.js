import { Router } from 'express';
import {
  getRevenueReport,
  exportRevenueExcel,
  exportRevenueHtml,
} from '../controllers/reportController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// g. Admin rekap pendapatan dan ekspor (Excel atau PDF/Print)
router.use(authenticateToken, authorizeRoles('admin'));

router.get('/revenue', getRevenueReport);
router.get('/revenue/export-excel', exportRevenueExcel);
router.get('/revenue/export-print', exportRevenueHtml);

export default router;
