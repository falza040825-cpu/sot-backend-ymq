import { query } from '../config/db.js';

export async function insertStageHistory(
  {
    contentId,
    previousStage,
    previousAssignee = '',
    previousStatus,
    previousPendingReviewRole = '',
    previousUrgency = 'Biasa',
    previousLivePostUrl = '',
    toStage,
    nextRoleKey = '',
    transitionReason = '',
    actorUserId = null,
  },
  conn = null,
) {
  await query(
    `INSERT INTO content_stage_history (
      content_id, previous_stage, previous_assignee, previous_status,
      previous_pending_review_role, previous_urgency, previous_live_post_url,
      to_stage, next_role_key, transition_reason, actor_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      contentId,
      previousStage,
      previousAssignee,
      previousStatus,
      previousPendingReviewRole,
      previousUrgency,
      previousLivePostUrl,
      toStage,
      nextRoleKey,
      transitionReason,
      actorUserId,
    ],
    conn,
  );
}

export async function listStageHistoryByContentId(contentId, conn = null) {
  return query(
    `SELECT
      history_id, content_id, previous_stage, previous_assignee, previous_status,
      previous_pending_review_role, previous_urgency, previous_live_post_url,
      to_stage, next_role_key, transition_reason, actor_user_id, created_at
    FROM content_stage_history
    WHERE content_id = ?
    ORDER BY history_id DESC`,
    [contentId],
    conn,
  );
}

export async function findLatestStageHistory(contentId, conn = null) {
  const rows = await query(
    `SELECT
      history_id, content_id, previous_stage, previous_assignee, previous_status,
      previous_pending_review_role, previous_urgency, previous_live_post_url,
      to_stage, next_role_key, transition_reason, actor_user_id, created_at
    FROM content_stage_history
    WHERE content_id = ?
    ORDER BY history_id DESC
    LIMIT 1`,
    [contentId],
    conn,
  );
  return rows[0] || null;
}

export async function deleteStageHistoryById(historyId, conn = null) {
  await query(
    'DELETE FROM content_stage_history WHERE history_id = ?',
    [historyId],
    conn,
  );
}

