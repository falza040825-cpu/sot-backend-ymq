import * as authService from '../services/authService.js';
import { sendSuccess } from '../utils/response.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const data = await authService.login({ email, password });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Login berhasil.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function activate(req, res, next) {
  try {
    const { email, full_name, password } = req.body;
    const data = await authService.activateAccount({ email, full_name, password });

    return sendSuccess(res, {
      statusCode: 200,
      message: `Aktivasi berhasil! Akun aktif sebagai ${data.member_role}. Silakan Sign In.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export function getMe(req, res) {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profil pengguna berhasil dimuat.',
    data: {
      user: req.user,
    },
  });
}

export function logout(_req, res) {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logout berhasil.',
    data: {
      logged_out: true,
    },
  });
}

