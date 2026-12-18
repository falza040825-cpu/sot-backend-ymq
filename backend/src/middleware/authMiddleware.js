import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import AppError from '../utils/appError.js';
import { ACCOUNT_STATUSES, ROLES } from '../utils/roleConstants.js';
import * as userRepository from '../repositories/userRepository.js';

export function buildUserPermissions(memberRole) {
  const isKetua = memberRole === ROLES.KETUA_TIM;
  return {
    can_create_content: true,
    can_approve: isKetua,
    can_manage_users: isKetua,
    can_view_reports: isKetua,
  };
}

export function formatAuthenticatedUser(userRow) {
  return {
    user_id: userRow.user_id,
    full_name: userRow.full_name,
    initials: userRow.initials,
    email: userRow.email,
    member_role: userRow.member_role,
    account_status: userRow.account_status,
    avatar_class: userRow.avatar_class,
    joined_label: userRow.joined_label,
    permissions: buildUserPermissions(userRow.member_role),
  };
}

export async function authenticateToken(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(
        new AppError(
          401,
          'Token autentikasi tidak ditemukan. Silakan login terlebih dahulu.',
          'UNAUTHORIZED',
        ),
      );
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch (jwtErr) {
      const isExpired = jwtErr?.name === 'TokenExpiredError';
      return next(
        new AppError(
          401,
          isExpired
            ? 'Sesi login telah kedaluwarsa. Silakan login ulang.'
            : 'Token autentikasi tidak valid.',
          isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        ),
      );
    }

    const user = await userRepository.findUserById(payload.sub);
    if (!user) {
      return next(
        new AppError(
          401,
          'Akun pengguna tidak ditemukan atau telah dihapus.',
          'UNAUTHORIZED',
        ),
      );
    }

    if (user.account_status !== ACCOUNT_STATUSES.AKTIF) {
      return next(
        new AppError(
          403,
          'Akun Anda tidak aktif. Hubungi Ketua Tim untuk bantuan akses.',
          'ACCOUNT_INACTIVE',
        ),
      );
    }

    req.user = formatAuthenticatedUser(user);
    return next();
  } catch (error) {
    return next(error);
  }
}

export default authenticateToken;

