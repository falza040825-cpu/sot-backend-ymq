import { Router } from 'express';
import * as pipelineController from '../controllers/pipelineController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/rbacMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/roleConstants.js';

const router = Router();

const validateSubmit = validateRequest((req) => {
  const errors = [];
  const { role_key } = req.body || {};
  if (typeof role_key !== 'string' || !role_key.trim()) {
    errors.push({ field: 'role_key', message: 'role_key divisi wajib diisi.' });
  }
  return errors;
});

const validateApprove = validateRequest((req) => {
  const errors = [];
  const { role_key } = req.body || {};
  if (typeof role_key !== 'string' || !role_key.trim()) {
    errors.push({ field: 'role_key', message: 'role_key tahap ACC wajib diisi.' });
  }
  return errors;
});

const validateBatchApprove = validateRequest((req) => {
  const errors = [];
  const { stage_id, content_ids } = req.body || {};
  if (typeof stage_id !== 'string' || !stage_id.trim()) {
    errors.push({ field: 'stage_id', message: 'stage_id kolom wajib diisi.' });
  }
  if (!Array.isArray(content_ids) || content_ids.length === 0) {
    errors.push({
      field: 'content_ids',
      message: 'content_ids harus berupa array berisi minimal 1 konten.',
    });
  }
  return errors;
});

const validateRevise = validateRequest((req) => {
  const errors = [];
  const { role_key, revision_note } = req.body || {};
  if (typeof role_key !== 'string' || !role_key.trim()) {
    errors.push({ field: 'role_key', message: 'role_key divisi wajib diisi.' });
  }
  if (typeof revision_note !== 'string' || !revision_note.trim()) {
    errors.push({
      field: 'revision_note',
      message: 'Catatan perbaikan wajib diisi saat mengembalikan tugas untuk Revisi.',
    });
  }
  return errors;
});

const validatePublish = validateRequest((req) => {
  const errors = [];
  const { live_post_url } = req.body || {};
  if (typeof live_post_url !== 'string' || !live_post_url.trim()) {
    errors.push({ field: 'live_post_url', message: 'live_post_url wajib diisi.' });
  }
  return errors;
});

router.use(authenticateToken);

router.get('/board', pipelineController.getBoard);

router.post(
  '/batch-approve',
  requireRoles([ROLES.KETUA_TIM]),
  validateBatchApprove,
  pipelineController.batchApprove,
);

router.post('/:contentId/submit', validateSubmit, pipelineController.submitWork);
router.post(
  '/:contentId/approve',
  requireRoles([ROLES.KETUA_TIM]),
  validateApprove,
  pipelineController.approveStage,
);
router.post(
  '/:contentId/revise',
  requireRoles([ROLES.KETUA_TIM]),
  validateRevise,
  pipelineController.reviseStage,
);
router.post(
  '/:contentId/undo',
  requireRoles([ROLES.KETUA_TIM]),
  pipelineController.undoStage,
);
router.post(
  '/:contentId/publish',
  requireRoles([ROLES.KETUA_TIM]),
  validatePublish,
  pipelineController.publishContent,
);

export default router;

