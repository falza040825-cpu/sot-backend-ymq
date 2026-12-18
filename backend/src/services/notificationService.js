import AppError from '../utils/appError.js';
import { ROLES } from '../utils/roleConstants.js';
import * as notificationRepository from '../repositories/notificationRepository.js';

function formatNotification(row) {
  return {
    notification_id: row.notification_id,
    notif_type: row.notif_type,
    icon_glyph: row.icon_glyph,
    title: row.title,
    body_text: row.body_text,
    time_label: row.time_label,
    is_read: Boolean(row.is_read),
    target_route: row.target_route,
    target_role: row.target_role,
    target_user_id: row.target_user_id || null,
    content_id: row.content_id || null,
    created_at: row.created_at,
  };
}

function canUserAccessNotification(notification, currentUser) {
  if (currentUser.member_role === ROLES.KETUA_TIM) {
    return true;
  }
  if (notification.target_user_id) {
    return notification.target_user_id === currentUser.user_id;
  }
  return (
    notification.target_role === 'all' ||
    notification.target_role === currentUser.member_role
  );
}

export async function listNotifications(currentUser) {
  const rows =
    currentUser.member_role === ROLES.KETUA_TIM
      ? await notificationRepository.listAllNotifications()
      : await notificationRepository.listNotificationsForMember(
          currentUser.member_role,
          currentUser.user_id,
        );

  const notifications = rows.map(formatNotification);
  const unreadCount = notifications.filter((item) => !item.is_read).length;

  return {
    notifications,
    unread_count: unreadCount,
  };
}

export async function markNotificationAsRead(notificationId, currentUser) {
  const notification = await notificationRepository.findNotificationById(notificationId);
  if (!notification) {
    throw new AppError(
      404,
      `Notifikasi dengan ID "${notificationId}" tidak ditemukan.`,
      'NOTIFICATION_NOT_FOUND',
    );
  }

  if (!canUserAccessNotification(notification, currentUser)) {
    throw new AppError(
      403,
      'Anda tidak memiliki izin untuk mengakses notifikasi ini.',
      'FORBIDDEN',
    );
  }

  const updated = await notificationRepository.markNotificationRead(notificationId);
  return formatNotification(updated);
}

export async function markAllNotificationsAsRead(currentUser) {
  const updatedCount =
    currentUser.member_role === ROLES.KETUA_TIM
      ? await notificationRepository.markAllNotificationsReadForChairman()
      : await notificationRepository.markAllNotificationsReadForMember(
          currentUser.member_role,
          currentUser.user_id,
        );

  return {
    updated_count: Number(updatedCount || 0),
  };
}

