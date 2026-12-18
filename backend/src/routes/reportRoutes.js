import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/rbacMiddleware.js';
import { ROLES } from '../utils/roleConstants.js';

const router = Router();

router.use(authenticateToken, requireRoles([ROLES.KETUA_TIM]));

router.get('/summary', reportController.getReportsSummary);

export default router;

