import { query } from '../config/db.js';

export async function listAllOptions(conn = null) {
  return query(
    `SELECT
      option_id, option_kind, role_key, option_label, is_default, display_order
    FROM workspace_options
    ORDER BY option_kind ASC, role_key ASC, display_order ASC, option_id ASC`,
    [],
    conn,
  );
}

export async function findOption(optionKind, roleKey, optionLabel, conn = null) {
  const rows = await query(
    `SELECT
      option_id, option_kind, role_key, option_label, is_default, display_order
    FROM workspace_options
    WHERE option_kind = ?
      AND role_key = ?
      AND LOWER(option_label) = LOWER(?)
    LIMIT 1`,
    [optionKind, roleKey, optionLabel],
    conn,
  );
  return rows[0] || null;
}

export async function getNextDisplayOrder(optionKind, roleKey, conn = null) {
  const rows = await query(
    `SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order
    FROM workspace_options
    WHERE option_kind = ?
      AND role_key = ?`,
    [optionKind, roleKey],
    conn,
  );
  return Number(rows[0]?.next_order || 1);
}

export async function insertOption(
  { optionKind, roleKey, optionLabel, isDefault = 0, displayOrder = 1 },
  conn = null,
) {
  const result = await query(
    `INSERT INTO workspace_options (
      option_kind, role_key, option_label, is_default, display_order
    ) VALUES (?, ?, ?, ?, ?)`,
    [optionKind, roleKey, optionLabel, isDefault ? 1 : 0, displayOrder],
    conn,
  );

  const rows = await query(
    `SELECT
      option_id, option_kind, role_key, option_label, is_default, display_order
    FROM workspace_options
    WHERE option_id = ?
    LIMIT 1`,
    [result.insertId],
    conn,
  );
  return rows[0] || null;
}

