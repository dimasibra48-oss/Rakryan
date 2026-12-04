import { Router } from 'express';
import {
  getAllFields,
  getFieldById,
  createField,
  updateField,
  deleteField,
} from '../controllers/fieldController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// Publik / Semua pengguna dapat melihat daftar & detail lapangan
router.get('/', getAllFields);
router.get('/:id', getFieldById);

// b. Admin mengelola data lapangan
router.post('/', authenticateToken, authorizeRoles('admin'), createField);
router.put('/:id', authenticateToken, authorizeRoles('admin'), updateField);
router.delete('/:id', authenticateToken, authorizeRoles('admin'), deleteField);

export default router;
