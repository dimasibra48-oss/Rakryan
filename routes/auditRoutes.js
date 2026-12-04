import { Router } from 'express';
import { getAuditLogs } from '../controllers/auditController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// h & i. Admin melihat riwayat audit log (dengan pagination LIMIT)
router.use(authenticateToken, authorizeRoles('admin'));

router.get('/', getAuditLogs);

export default router;
