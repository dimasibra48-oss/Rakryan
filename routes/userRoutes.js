import { Router } from 'express';
import {
  getAllUsers,
  createUser,
  updateUser,
  toggleUserStatus,
} from '../controllers/userController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// b. Admin mengelola data user
router.use(authenticateToken, authorizeRoles('admin'));

router.get('/', getAllUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.patch('/:id/toggle-status', toggleUserStatus);

export default router;
