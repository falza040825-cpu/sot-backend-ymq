import env from '../config/env.js';
import { pingDatabase } from '../config/db.js';
import AppError from '../utils/appError.js';
import { sendSuccess } from '../utils/response.js';

export async function getHealth(_req, res, next) {
  try {
    const isConnected = await pingDatabase();
    if (!isConnected) {
      throw new Error('SELECT 1 did not return expected result.');
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service healthy',
      data: {
        service: env.serviceName,
        version: env.serviceVersion,
        database: 'connected',
        uptime_seconds: Math.floor(process.uptime()),
      },
    });
  } catch (error) {
    console.error('[Health Check] Database ping failed:', error.message);
    return next(
      new AppError(
        503,
        'Koneksi database gagal. Pastikan service MySQL berjalan dan konfigurasi .env sesuai.',
        'DATABASE_UNAVAILABLE',
      ),
    );
  }
}

