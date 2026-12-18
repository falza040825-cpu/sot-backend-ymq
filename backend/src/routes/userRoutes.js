import { Router } from 'express';
import * as userController from '../controllers/userController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/rbacMiddleware.js';
import { isValidEmail, validateRequest } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/roleConstants.js';

const router = Router();

const validateInvite = validateRequest((req) => {
  const errors = [];
  const { email, member_role } = req.body || {};

  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Format email undangan tidak valid.' });
  }
  if (typeof member_role !== 'string' || !member_role.trim()) {
    errors.push({ field: 'member_role', message: 'Peran anggota wajib dipilih.' });
  }
  return errors;
});

const validateUpdate = validateRequest((req) => {
  const errors = [];
  const { member_role, account_status, full_name } = req.body || {};

  if (
    member_role === undefined &&
    account_status === undefined &&
    full_name === undefined
  ) {
    errors.push({
      field: 'body',
      message: 'Minimal satu field (member_role, account_status, atau full_name) harus diisi.',
    });
  }
  return errors;
});

router.use(authenticateToken, requireRoles([ROLES.KETUA_TIM]));

router.get('/', userController.listUsers);
router.post('/invite', validateInvite, userController.inviteUser);
router.patch('/:userId', validateUpdate, userController.updateUser);
router.delete('/:userId', userController.deleteUser);

export default router;

