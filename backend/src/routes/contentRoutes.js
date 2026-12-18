import { Router } from 'express';
import * as contentController from '../controllers/contentController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/rbacMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/roleConstants.js';

const router = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const validateCreateContent = validateRequest((req) => {
  const errors = [];
  const { title, prod_date, pub_date, deadline_date } = req.body || {};

  if (typeof title !== 'string' || title.trim().length < 3) {
    errors.push({ field: 'title', message: 'Judul konten minimal 3 karakter.' });
  }
  if (typeof prod_date !== 'string' || !DATE_RE.test(prod_date)) {
    errors.push({ field: 'prod_date', message: 'prod_date wajib berformat YYYY-MM-DD.' });
  }
  if (typeof pub_date !== 'string' || !DATE_RE.test(pub_date)) {
    errors.push({ field: 'pub_date', message: 'pub_date wajib berformat YYYY-MM-DD.' });
  }
  if (deadline_date !== undefined && (typeof deadline_date !== 'string' || !DATE_RE.test(deadline_date))) {
    errors.push({
      field: 'deadline_date',
      message: 'deadline_date wajib berformat YYYY-MM-DD.',
    });
  }

  return errors;
});

const validateRejectProposal = validateRequest((req) => {
  const errors = [];
  const { revision_note } = req.body || {};
  if (typeof revision_note !== 'string' || !revision_note.trim()) {
    errors.push({
      field: 'revision_note',
      message: 'Catatan perbaikan wajib diisi saat mengembalikan tugas untuk Revisi.',
    });
  }
  return errors;
});

router.use(authenticateToken);

router.get('/', contentController.listContents);
router.get('/:contentId', contentController.getContentDetail);
router.post('/', validateCreateContent, contentController.createContent);

router.patch('/:contentId', requireRoles([ROLES.KETUA_TIM]), contentController.updateContent);
router.delete('/:contentId', requireRoles([ROLES.KETUA_TIM]), contentController.deleteContent);
router.post(
  '/:contentId/proposal/approve',
  requireRoles([ROLES.KETUA_TIM]),
  contentController.approveProposal,
);
router.post(
  '/:contentId/proposal/reject',
  requireRoles([ROLES.KETUA_TIM]),
  validateRejectProposal,
  contentController.rejectProposal,
);

export default router;

