import * as notificationService from '../services/notificationService.js';
import { sendSuccess } from '../utils/response.js';

export async function listNotifications(req, res, next) {
  try {
    const { notifications, unread_count } =
      await notificationService.listNotifications(req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar notifikasi berhasil dimuat.',
      data: notifications,
      meta: {
        count: notifications.length,
        unread_count,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { notificationId } = req.params;
    const data = await notificationService.markNotificationAsRead(
      notificationId,
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Notifikasi ditandai sudah dibaca.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const data = await notificationService.markAllNotificationsAsRead(req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Seluruh notifikasi berhasil ditandai sudah dibaca.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

