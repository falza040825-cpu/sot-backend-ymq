import { query } from '../config/db.js';

export async function insertActivityLog(
  {
    activityId,
    actorUserId = null,
    actorName,
    actorInitials = 'MQ',
    avatarClass = 'av-sand',
    actionText,
    targetTitle,
    timeLabel = 'Baru saja',
  },
  conn = null,
) {
  await query(
    `INSERT INTO activity_logs (
      activity_id, actor_user_id, actor_name, actor_initials,
      avatar_class, action_text, target_title, time_label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      activityId,
      actorUserId,
      actorName,
      actorInitials,
      avatarClass,
      actionText,
      targetTitle,
      timeLabel,
    ],
    conn,
  );
}

export async function listRecentActivities(limit = 6, conn = null) {
  return query(
    `SELECT
      activity_id, actor_user_id, actor_name, actor_initials,
      avatar_class, action_text, target_title, time_label, created_at
    FROM activity_logs
    ORDER BY created_at DESC, activity_id DESC
    LIMIT ?`,
    [Number(limit)],
    conn,
  );
}

