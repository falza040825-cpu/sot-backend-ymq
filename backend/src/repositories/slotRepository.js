import { query } from '../config/db.js';

export async function listMemberPriorityTasks(roleKey, limit = 6, conn = null) {
  return query(
    `SELECT
      c.content_id,
      c.title,
      c.platform_name,
      c.category_name,
      c.workflow_status,
      DATE_FORMAT(c.pub_date, '%Y-%m-%d') AS pub_date,
      DATE_FORMAT(c.deadline_date, '%Y-%m-%d') AS deadline_date,
      c.priority_level,
      c.is_overdue,
      s.role_key,
      s.slot_state,
      s.assignee_name,
      s.urgency_level,
      s.catatan_revisi
    FROM content_division_slots s
    INNER JOIN content_items c ON c.content_id = s.content_id
    WHERE s.role_key = ?
      AND s.is_enabled = 1
      AND s.slot_state IN ('todo', 'revision')
      AND c.workflow_status <> 'Dipublikasikan'
    ORDER BY
      CASE s.slot_state WHEN 'revision' THEN 1 ELSE 2 END ASC,
      CASE s.urgency_level WHEN 'Penting' THEN 1 WHEN 'Sedang' THEN 2 ELSE 3 END ASC,
      c.is_overdue DESC,
      c.deadline_date ASC
    LIMIT ?`,
    [roleKey, Number(limit)],
    conn,
  );
}

export async function listSlotsByContentId(contentId, conn = null) {
  return query(
    `SELECT
      slot_id, content_id, role_key, is_enabled, assignee_name, assignee_user_id,
      is_done, slot_state, deliverable_text, link_url, urgency_level,
      target_mode, direct_target_key, direct_target_assignee, catatan_revisi, updated_at
    FROM content_division_slots
    WHERE content_id = ?
    ORDER BY FIELD(role_key, 'copywriter', 'talent', 'editor', 'desainGrafis')`,
    [contentId],
    conn,
  );
}

export async function listSlotsByContentIds(contentIds, conn = null) {
  if (!Array.isArray(contentIds) || contentIds.length === 0) {
    return [];
  }
  const placeholders = contentIds.map(() => '?').join(', ');
  return query(
    `SELECT
      slot_id, content_id, role_key, is_enabled, assignee_name, assignee_user_id,
      is_done, slot_state, deliverable_text, link_url, urgency_level,
      target_mode, direct_target_key, direct_target_assignee, catatan_revisi, updated_at
    FROM content_division_slots
    WHERE content_id IN (${placeholders})
    ORDER BY content_id ASC, FIELD(role_key, 'copywriter', 'talent', 'editor', 'desainGrafis')`,
    contentIds,
    conn,
  );
}

export async function insertSlot(
  {
    contentId,
    roleKey,
    isEnabled,
    assigneeName = '',
    assigneeUserId = null,
    isDone = 0,
    slotState = 'locked',
    deliverableText = '',
    linkUrl = '',
    urgencyLevel = 'Biasa',
    targetMode = 'ketua',
    directTargetKey = '',
    directTargetAssignee = '',
    catatanRevisi = '',
  },
  conn = null,
) {
  await query(
    `INSERT INTO content_division_slots (
      content_id, role_key, is_enabled, assignee_name, assignee_user_id,
      is_done, slot_state, deliverable_text, link_url, urgency_level,
      target_mode, direct_target_key, direct_target_assignee, catatan_revisi
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      contentId,
      roleKey,
      isEnabled ? 1 : 0,
      assigneeName,
      assigneeUserId,
      isDone ? 1 : 0,
      slotState,
      deliverableText,
      linkUrl,
      urgencyLevel,
      targetMode,
      directTargetKey,
      directTargetAssignee,
      catatanRevisi,
    ],
    conn,
  );
}

export async function updateSlotAssignment(
  contentId,
  roleKey,
  { isEnabled, assigneeName, assigneeUserId = null },
  conn = null,
) {
  // Tidak menyentuh catatan_revisi
  await query(
    `UPDATE content_division_slots
    SET
      is_enabled = ?,
      assignee_name = ?,
      assignee_user_id = ?
    WHERE content_id = ? AND role_key = ?`,
    [isEnabled ? 1 : 0, assigneeName, assigneeUserId, contentId, roleKey],
    conn,
  );
}

export async function updateSlotSubmission(
  contentId,
  roleKey,
  {
    slotState,
    deliverableText = '',
    linkUrl = '',
    urgencyLevel = 'Biasa',
    targetMode = 'ketua',
    directTargetKey = '',
    directTargetAssignee = '',
  },
  conn = null,
) {
  await query(
    `UPDATE content_division_slots
    SET
      slot_state = ?,
      is_done = 0,
      deliverable_text = ?,
      link_url = ?,
      urgency_level = ?,
      target_mode = ?,
      direct_target_key = ?,
      direct_target_assignee = ?
    WHERE content_id = ? AND role_key = ?`,
    [
      slotState,
      deliverableText,
      linkUrl,
      urgencyLevel,
      targetMode,
      directTargetKey,
      directTargetAssignee,
      contentId,
      roleKey,
    ],
    conn,
  );
}

export async function activateTargetSlotForDirectRelay(
  contentId,
  roleKey,
  { assigneeName, assigneeUserId = null, urgencyLevel = 'Biasa' },
  conn = null,
) {
  await query(
    `UPDATE content_division_slots
    SET
      is_enabled = 1,
      slot_state = 'todo',
      is_done = 0,
      assignee_name = CASE WHEN ? <> '' THEN ? ELSE assignee_name END,
      assignee_user_id = COALESCE(?, assignee_user_id),
      urgency_level = ?
    WHERE content_id = ? AND role_key = ?`,
    [assigneeName, assigneeName, assigneeUserId, urgencyLevel, contentId, roleKey],
    conn,
  );
}

export async function approveSlot(contentId, roleKey, conn = null) {
  await query(
    `UPDATE content_division_slots
    SET
      is_done = 1,
      slot_state = 'done',
      catatan_revisi = ''
    WHERE content_id = ? AND role_key = ?`,
    [contentId, roleKey],
    conn,
  );
}

export async function openSlotTodo(contentId, roleKey, conn = null) {
  await query(
    `UPDATE content_division_slots
    SET
      slot_state = 'todo',
      is_done = 0
    WHERE content_id = ? AND role_key = ?`,
    [contentId, roleKey],
    conn,
  );
}

export async function markSlotRevision(contentId, roleKey, revisionNote, conn = null) {
  await query(
    `UPDATE content_division_slots
    SET
      slot_state = 'revision',
      is_done = 0,
      catatan_revisi = ?,
      target_mode = 'ketua',
      direct_target_key = '',
      direct_target_assignee = ''
    WHERE content_id = ? AND role_key = ?`,
    [revisionNote, contentId, roleKey],
    conn,
  );
}

export async function lockRecalledSlot(contentId, roleKey, conn = null) {
  await query(
    `UPDATE content_division_slots
    SET
      slot_state = 'locked',
      is_done = 0,
      target_mode = 'ketua',
      direct_target_key = '',
      direct_target_assignee = ''
    WHERE content_id = ? AND role_key = ?`,
    [contentId, roleKey],
    conn,
  );
}

export async function lockAllSlotsForContent(contentId, conn = null) {
  await query(
    `UPDATE content_division_slots
    SET
      slot_state = 'locked',
      is_done = 0,
      target_mode = 'ketua',
      direct_target_key = '',
      direct_target_assignee = ''
    WHERE content_id = ?`,
    [contentId],
    conn,
  );
}

export async function reassignSlotAssignee(
  oldUserId,
  oldName,
  newUserId,
  newName,
  conn = null,
) {
  await query(
    `UPDATE content_division_slots
    SET assignee_user_id = ?, assignee_name = ?
    WHERE assignee_user_id = ? OR (assignee_name <> '' AND assignee_name = ?)`,
    [newUserId, newName, oldUserId, oldName],
    conn,
  );
}
