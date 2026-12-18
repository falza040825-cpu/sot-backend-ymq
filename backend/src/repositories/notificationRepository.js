import { query } from '../config/db.js';

export async function insertNotification(
  {
    notificationId,
    notifType = 'task',
    iconGlyph = '📋',
    title,
    bodyText,
    timeLabel = 'Baru saja',
    isRead = 0,
    targetRoute = 'Alur produksi',
    targetRole = 'all',
    targetUserId = null,
    contentId = null,
  },
  conn = null,
) {
  await query(
    `INSERT INTO notifications (
      notification_id, notif_type, icon_glyph, title, body_text,
      time_label, is_read, target_route, target_role, target_user_id, content_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      notificationId,
      notifType,
      iconGlyph,
      title,
      bodyText,
      timeLabel,
      isRead ? 1 : 0,
      targetRoute,
      targetRole,
      targetUserId,
      contentId,
    ],
    conn,
  );
}

export async function listAllNotifications(conn = null) {
  return query(
    `SELECT
      notification_id, notif_type, icon_glyph, title, body_text,
      time_label, is_read, target_route, target_role, target_user_id,
      content_id, created_at
    FROM notifications
    ORDER BY created_at DESC, notification_id DESC`,
    [],
    conn,
  );
}

export async function listNotificationsForMember(memberRole, userId, conn = null) {
  return query(
    `SELECT
      notification_id, notif_type, icon_glyph, title, body_text,
      time_label, is_read, target_route, target_role, target_user_id,
      content_id, created_at
    FROM notifications
    WHERE target_user_id = ?
       OR (target_user_id IS NULL AND (target_role = 'all' OR target_role = ?))
    ORDER BY created_at DESC, notification_id DESC`,
    [userId, memberRole],
    conn,
  );
}

export async function findNotificationById(notificationId, conn = null) {
  const rows = await query(
    `SELECT
      notification_id, notif_type, icon_glyph, title, body_text,
      time_label, is_read, target_route, target_role, target_user_id,
      content_id, created_at
    FROM notifications
    WHERE notification_id = ?
    LIMIT 1`,
    [notificationId],
    conn,
  );
  return rows[0] || null;
}

export async function markNotificationRead(notificationId, conn = null) {
  await query(
    'UPDATE notifications SET is_read = 1 WHERE notification_id = ?',
    [notificationId],
    conn,
  );
  return findNotificationById(notificationId, conn);
}

export async function markAllNotificationsReadForChairman(conn = null) {
  const result = await query(
    'UPDATE notifications SET is_read = 1 WHERE is_read = 0',
    [],
    conn,
  );
  return result.affectedRows;
}

export async function markAllNotificationsReadForMember(memberRole, userId, conn = null) {
  const result = await query(
    `UPDATE notifications
    SET is_read = 1
    WHERE is_read = 0
      AND (
        target_user_id = ?
        OR (target_user_id IS NULL AND (target_role = 'all' OR target_role = ?))
      )`,
    [userId, memberRole],
    conn,
  );
  return result.affectedRows;
}
