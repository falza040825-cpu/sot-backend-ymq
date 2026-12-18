import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { isValidEmail, validateRequest } from '../middleware/validateMiddleware.js';

const router = Router();

const validateLogin = validateRequest((req) => {
  const errors = [];
  const { email, password } = req.body || {};

  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Format email wajib valid.' });
  }
  if (typeof password !== 'string' || password.length === 0) {
    errors.push({ field: 'password', message: 'Kata sandi wajib diisi.' });
  }
  return errors;
});

const validateActivate = validateRequest((req) => {
  const errors = [];
  const { email, full_name, password } = req.body || {};

  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Format email wajib valid.' });
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    errors.push({ field: 'full_name', message: 'Nama lengkap minimal 2 karakter.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    errors.push({ field: 'password', message: 'Kata sandi minimal 6 karakter.' });
  }
  return errors;
});

router.post('/login', validateLogin, authController.login);
router.post('/activate', validateActivate, authController.activate);
router.get('/me', authenticateToken, authController.getMe);
router.post('/logout', authenticateToken, authController.logout);

export default router;

