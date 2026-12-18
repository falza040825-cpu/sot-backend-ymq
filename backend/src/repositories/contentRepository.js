import { query } from '../config/db.js';

export async function getDashboardStats(conn = null) {
  const rows = await query(
    `SELECT
      COUNT(*) AS planned,
      COALESCE(SUM(CASE
        WHEN workflow_status NOT IN ('Ide', 'Menunggu ACC Ketua', 'Siap Tayang', 'Dipublikasikan')
        THEN 1 ELSE 0 END), 0) AS in_production,
      COALESCE(SUM(CASE
        WHEN workflow_status IN ('Siap Tayang', 'Dipublikasikan')
        THEN 1 ELSE 0 END), 0) AS completed,
      COALESCE(SUM(CASE
        WHEN is_overdue = 1
        THEN 1 ELSE 0 END), 0) AS overdue
    FROM content_items`,
    [],
    conn,
  );

  const row = rows[0] || {};
  return {
    planned: Number(row.planned || 0),
    in_production: Number(row.in_production || 0),
    completed: Number(row.completed || 0),
    overdue: Number(row.overdue || 0),
  };
}

export async function listUpcomingSchedules(limit = 5, conn = null) {
  return query(
    `SELECT
      content_id,
      title,
      platform_name,
      category_name,
      workflow_status,
      DATE_FORMAT(pub_date, '%Y-%m-%d') AS pub_date,
      DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
      priority_level,
      is_overdue
    FROM content_items
    WHERE workflow_status <> 'Dipublikasikan'
    ORDER BY pub_date ASC, deadline_date ASC
    LIMIT ?`,
    [Number(limit)],
    conn,
  );
}

export async function listChairmanPriorityTasks(limit = 6, conn = null) {
  return query(
    `SELECT
      content_id,
      title,
      platform_name,
      category_name,
      workflow_status,
      DATE_FORMAT(pub_date, '%Y-%m-%d') AS pub_date,
      DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
      priority_level,
      pending_chairman_review_role,
      submission_urgency,
      is_overdue
    FROM content_items
    WHERE workflow_status IN ('Menunggu ACC Ketua', 'Menunggu Review')
       OR pending_chairman_review_role <> ''
       OR is_overdue = 1
    ORDER BY
      CASE submission_urgency
        WHEN 'Penting' THEN 1
        WHEN 'Sedang' THEN 2
        ELSE 3
      END ASC,
      is_overdue DESC,
      deadline_date ASC
    LIMIT ?`,
    [Number(limit)],
    conn,
  );
}

export async function listContents(
  { month = null, platform = null, category = null, status = null, search = null } = {},
  conn = null,
) {
  const conditions = [];
  const params = [];

  if (month) {
    conditions.push("DATE_FORMAT(pub_date, '%Y-%m') = ?");
    params.push(month);
  }
  if (platform && platform !== 'Semua Platform') {
    conditions.push('platform_name = ?');
    params.push(platform);
  }
  if (category) {
    conditions.push('category_name = ?');
    params.push(category);
  }
  if (status) {
    conditions.push('workflow_status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(title LIKE ? OR brief_arahan LIKE ? OR owner_name LIKE ?)');
    const likePattern = `%${search}%`;
    params.push(likePattern, likePattern, likePattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  return query(
    `SELECT
      content_id,
      title,
      platform_name,
      category_name,
      workflow_status,
      DATE_FORMAT(prod_date, '%Y-%m-%d') AS prod_date,
      DATE_FORMAT(pub_date, '%Y-%m-%d') AS pub_date,
      DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
      priority_level,
      owner_name,
      owner_user_id,
      proposed_by,
      assignee_copywriter,
      assignee_editor,
      script_text,
      caption_text,
      brief_arahan,
      inspiration_url,
      raw_footage_url,
      output_url,
      live_post_url,
      pending_chairman_review_role,
      submission_urgency,
      previous_stage,
      previous_assignee,
      is_overdue,
      created_at,
      updated_at
    FROM content_items
    ${whereClause}
    ORDER BY pub_date ASC, created_at DESC`,
    params,
    conn,
  );
}

export async function findContentById(contentId, conn = null) {
  const rows = await query(
    `SELECT
      content_id,
      title,
      platform_name,
      category_name,
      workflow_status,
      DATE_FORMAT(prod_date, '%Y-%m-%d') AS prod_date,
      DATE_FORMAT(pub_date, '%Y-%m-%d') AS pub_date,
      DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
      priority_level,
      owner_name,
      owner_user_id,
      proposed_by,
      assignee_copywriter,
      assignee_editor,
      script_text,
      caption_text,
      brief_arahan,
      inspiration_url,
      raw_footage_url,
      output_url,
      live_post_url,
      pending_chairman_review_role,
      submission_urgency,
      previous_stage,
      previous_assignee,
      is_overdue,
      created_at,
      updated_at
    FROM content_items
    WHERE content_id = ?
    LIMIT 1`,
    [contentId],
    conn,
  );
  return rows[0] || null;
}

export async function insertContent(
  {
    contentId,
    title,
    platformName,
    categoryName,
    workflowStatus,
    prodDate,
    pubDate,
    deadlineDate,
    priorityLevel,
    ownerName,
    ownerUserId,
    proposedBy,
    assigneeCopywriter,
    assigneeEditor,
    briefArahan,
    inspirationUrl,
  },
  conn = null,
) {
  await query(
    `INSERT INTO content_items (
      content_id, title, platform_name, category_name, workflow_status,
      prod_date, pub_date, deadline_date, priority_level,
      owner_name, owner_user_id, proposed_by, assignee_copywriter, assignee_editor,
      script_text, caption_text, brief_arahan,
      inspiration_url, raw_footage_url, output_url, live_post_url,
      pending_chairman_review_role, submission_urgency, is_overdue
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, '', '', '', '', 'Biasa', 0)`,
    [
      contentId,
      title,
      platformName,
      categoryName,
      workflowStatus,
      prodDate,
      pubDate,
      deadlineDate,
      priorityLevel,
      ownerName,
      ownerUserId,
      proposedBy,
      assigneeCopywriter,
      assigneeEditor,
      briefArahan,
      inspirationUrl,
    ],
    conn,
  );

  return findContentById(contentId, conn);
}

export async function updateContentMetadata(
  contentId,
  {
    title = null,
    platformName = null,
    categoryName = null,
    prodDate = null,
    pubDate = null,
    deadlineDate = null,
    priorityLevel = null,
    briefArahan = null,
    inspirationUrl = null,
    workflowStatus = null,
    isOverdue = null,
    assigneeCopywriter = null,
    assigneeEditor = null,
  },
  conn = null,
) {
  await query(
    `UPDATE content_items
    SET
      title = COALESCE(?, title),
      platform_name = COALESCE(?, platform_name),
      category_name = COALESCE(?, category_name),
      prod_date = COALESCE(?, prod_date),
      pub_date = COALESCE(?, pub_date),
      deadline_date = COALESCE(?, deadline_date),
      priority_level = COALESCE(?, priority_level),
      brief_arahan = COALESCE(?, brief_arahan),
      inspiration_url = COALESCE(?, inspiration_url),
      workflow_status = COALESCE(?, workflow_status),
      is_overdue = COALESCE(?, is_overdue),
      assignee_copywriter = COALESCE(?, assignee_copywriter),
      assignee_editor = COALESCE(?, assignee_editor)
    WHERE content_id = ?`,
    [
      title,
      platformName,
      categoryName,
      prodDate,
      pubDate,
      deadlineDate,
      priorityLevel,
      briefArahan,
      inspirationUrl,
      workflowStatus,
      isOverdue === null ? null : isOverdue ? 1 : 0,
      assigneeCopywriter,
      assigneeEditor,
      contentId,
    ],
    conn,
  );

  return findContentById(contentId, conn);
}

export async function updateContentWorkflowState(
  contentId,
  {
    workflowStatus,
    pendingChairmanReviewRole = '',
    submissionUrgency = 'Biasa',
    previousStage = null,
    previousAssignee = null,
    scriptText = null,
    captionText = null,
    rawFootageUrl = null,
    outputUrl = null,
    livePostUrl = null,
    isOverdue = null,
  },
  conn = null,
) {
  // PENTING: Query ini TIDAK PERNAH menyentuh kolom brief_arahan.
  await query(
    `UPDATE content_items
    SET
      workflow_status = ?,
      pending_chairman_review_role = ?,
      submission_urgency = ?,
      previous_stage = COALESCE(?, previous_stage),
      previous_assignee = COALESCE(?, previous_assignee),
      script_text = COALESCE(?, script_text),
      caption_text = COALESCE(?, caption_text),
      raw_footage_url = COALESCE(?, raw_footage_url),
      output_url = COALESCE(?, output_url),
      live_post_url = COALESCE(?, live_post_url),
      is_overdue = COALESCE(?, is_overdue)
    WHERE content_id = ?`,
    [
      workflowStatus,
      pendingChairmanReviewRole,
      submissionUrgency,
      previousStage,
      previousAssignee,
      scriptText,
      captionText,
      rawFootageUrl,
      outputUrl,
      livePostUrl,
      isOverdue === null ? null : isOverdue ? 1 : 0,
      contentId,
    ],
    conn,
  );

  return findContentById(contentId, conn);
}

export async function deleteContentById(contentId, conn = null) {
  const result = await query(
    'DELETE FROM content_items WHERE content_id = ?',
    [contentId],
    conn,
  );
  return result.affectedRows;
}

export async function reassignOwner(oldUserId, newUserId, newOwnerName, conn = null) {
  await query(
    `UPDATE content_items
    SET owner_user_id = ?, owner_name = ?
    WHERE owner_user_id = ?`,
    [newUserId, newOwnerName, oldUserId],
    conn,
  );
}

export async function reassignAssigneeCopywriter(oldName, newName, conn = null) {
  if (!oldName) return;
  await query(
    `UPDATE content_items
    SET assignee_copywriter = ?
    WHERE assignee_copywriter = ?`,
    [newName, oldName],
    conn,
  );
}

export async function reassignAssigneeEditor(oldName, newName, conn = null) {
  if (!oldName) return;
  await query(
    `UPDATE content_items
    SET assignee_editor = ?
    WHERE assignee_editor = ?`,
    [newName, oldName],
    conn,
  );
}
