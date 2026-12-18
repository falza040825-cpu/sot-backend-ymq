import { query } from '../config/db.js';

export async function getLiveContentTotals(conn = null) {
  const rows = await query(
    `SELECT
      COUNT(*) AS total_contents,
      COALESCE(SUM(CASE WHEN workflow_status = 'Dipublikasikan' THEN 1 ELSE 0 END), 0) AS published_count,
      COALESCE(SUM(CASE WHEN workflow_status = 'Siap Tayang' THEN 1 ELSE 0 END), 0) AS ready_count,
      COALESCE(SUM(CASE
        WHEN workflow_status NOT IN ('Ide', 'Menunggu ACC Ketua', 'Siap Tayang', 'Dipublikasikan')
        THEN 1 ELSE 0 END), 0) AS in_progress_count,
      COALESCE(SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END), 0) AS overdue_count
    FROM content_items`,
    [],
    conn,
  );

  const row = rows[0] || {};
  return {
    total_contents: Number(row.total_contents || 0),
    published_count: Number(row.published_count || 0),
    ready_count: Number(row.ready_count || 0),
    in_progress_count: Number(row.in_progress_count || 0),
    overdue_count: Number(row.overdue_count || 0),
  };
}

export async function listPlatformSnapshots(periodLabel, conn = null) {
  return query(
    `SELECT
      platform_name, planned_count, done_count, late_count, completion_rate
    FROM report_platform_snapshots
    WHERE period_label = ?
    ORDER BY planned_count DESC, platform_name ASC`,
    [periodLabel],
    conn,
  );
}

export async function listMemberSnapshots(periodLabel, conn = null) {
  return query(
    `SELECT
      member_display, initials, avatar_class, done_count, ontime_count, late_count, ontime_rate
    FROM report_member_snapshots
    WHERE period_label = ?
    ORDER BY ontime_rate DESC, done_count DESC`,
    [periodLabel],
    conn,
  );
}

export async function listPeriodSnapshots(conn = null) {
  return query(
    `SELECT
      period_label, total_planned, total_done
    FROM report_period_snapshots
    ORDER BY display_order ASC, snapshot_id ASC`,
    [],
    conn,
  );
}

