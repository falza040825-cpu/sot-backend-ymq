import * as userService from '../services/userService.js';
import { sendSuccess } from '../utils/response.js';

export async function listUsers(_req, res, next) {
  try {
    const data = await userService.listUsers();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar anggota tim berhasil dimuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function inviteUser(req, res, next) {
  try {
    const { email, member_role } = req.body;
    const data = await userService.inviteUser({ email, member_role }, req.user);

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Undangan anggota baru didaftarkan (Menunggu Aktivasi).',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const { userId } = req.params;
    const { member_role, account_status, full_name } = req.body;
    const data = await userService.updateUser(
      userId,
      { member_role, account_status, full_name },
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data anggota tim berhasil diperbarui.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const { userId } = req.params;
    const data = await userService.deleteUser(userId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Anggota tim berhasil dihapus dan penugasan terkait telah dialihkan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

