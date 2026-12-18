import AppError from '../utils/appError.js';

/**
 * Guard RBAC berdasarkan daftar peran yang diizinkan.
 * @param {string[]} allowedRoles
 */
export function requireRoles(allowedRoles = []) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError(
          401,
          'Autentikasi diperlukan untuk mengakses resource ini.',
          'UNAUTHORIZED',
        ),
      );
    }

    if (!allowedRoles.includes(req.user.member_role)) {
      return next(
        new AppError(
          403,
          `Akses ditolak. Peran ${req.user.member_role} tidak memiliki izin untuk aksi ini.`,
          'FORBIDDEN',
        ),
      );
    }

    return next();
  };
}

export default requireRoles;

