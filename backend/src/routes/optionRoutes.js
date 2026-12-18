import { Router } from 'express';
import * as optionController from '../controllers/optionController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';

const router = Router();

const validateOptionLabel = validateRequest((req) => {
  const errors = [];
  const { option_label } = req.body || {};
  if (typeof option_label !== 'string' || option_label.trim().length < 2) {
    errors.push({
      field: 'option_label',
      message: 'Label opsi minimal 2 karakter.',
    });
  }
  return errors;
});

const validateRosterOption = validateRequest((req) => {
  const errors = [];
  const { role_key, option_label } = req.body || {};
  if (typeof role_key !== 'string' || !role_key.trim()) {
    errors.push({ field: 'role_key', message: 'role_key divisi wajib diisi.' });
  }
  if (typeof option_label !== 'string' || option_label.trim().length < 2) {
    errors.push({
      field: 'option_label',
      message: 'Nama personel minimal 2 karakter.',
    });
  }
  return errors;
});

router.use(authenticateToken);

router.get('/', optionController.getOptions);
router.post('/platforms', validateOptionLabel, optionController.createPlatformOption);
router.post('/categories', validateOptionLabel, optionController.createCategoryOption);
router.post('/roster', validateRosterOption, optionController.createRosterOption);

export default router;

