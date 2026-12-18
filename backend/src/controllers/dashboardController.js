import * as dashboardService from '../services/dashboardService.js';
import { sendSuccess } from '../utils/response.js';

export async function getDashboardOverview(req, res, next) {
  try {
    const data = await dashboardService.getOverview(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Ringkasan dashboard berhasil dimuat.',
      data,
      meta: {
        role: req.user.member_role,
      },
    });
  } catch (error) {
    return next(error);
  }
}

