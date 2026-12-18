import * as reportService from '../services/reportService.js';
import { sendSuccess } from '../utils/response.js';

export async function getReportsSummary(req, res, next) {
  try {
    const { period } = req.query;
    const data = await reportService.getReportsSummary(period || 'Okt 2026');

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Laporan evaluasi berhasil dimuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

