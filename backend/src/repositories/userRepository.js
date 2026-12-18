import { query } from '../config/db.js';

export async function findUserByEmail(email, conn = null) {
  const rows = await query(
    `SELECT
      user_id, full_name, initials, email, password_hash, member_role,
      account_status, joined_label, avatar_class, is_primary_demo, is_pending_name,
      created_at, updated_at
    FROM users
    WHERE LOWER(email) = LOWER(?)
    LIMIT 1`,
    [email],
    conn,
  );
  return rows[0] || null;
}

export async function findUserById(userId, conn = null) {
  const rows = await query(
    `SELECT
      user_id, full_name, initials, email, password_hash, member_role,
      account_status, joined_label, avatar_class, is_primary_demo, is_pending_name,
      created_at, updated_at
    FROM users
    WHERE user_id = ?
    LIMIT 1`,
    [userId],
    conn,
  );
  return rows[0] || null;
}

export async function findUserByFullName(fullName, conn = null) {
  if (!fullName || !fullName.trim()) return null;
  const rows = await query(
    `SELECT
      user_id, full_name, initials, email, member_role, account_status
    FROM users
    WHERE LOWER(full_name) = LOWER(?)
    LIMIT 1`,
    [fullName.trim()],
    conn,
  );
  return rows[0] || null;
}

export async function listAllUsers(conn = null) {
  return query(
    `SELECT
      user_id, full_name, initials, email, member_role,
      account_status, joined_label, avatar_class, is_primary_demo, is_pending_name,
      created_at, updated_at
    FROM users
    ORDER BY is_primary_demo DESC, created_at ASC`,
    [],
    conn,
  );
}

export async function listActiveUsers(conn = null) {
  return query(
    `SELECT
      user_id, full_name, initials, email, member_role,
      account_status, joined_label, avatar_class
    FROM users
    WHERE account_status = 'Aktif'
    ORDER BY is_primary_demo DESC, full_name ASC`,
    [],
    conn,
  );
}

export async function findFallbackActiveUser(excludeUserId, preferredRole, conn = null) {
  const rows = await query(
    `SELECT
      user_id, full_name, initials, email, member_role, account_status
    FROM users
    WHERE account_status = 'Aktif'
      AND user_id <> ?
    ORDER BY
      CASE
        WHEN member_role = ? THEN 1
        WHEN member_role = 'Ketua Tim' THEN 2
        ELSE 3
      END ASC,
      is_primary_demo DESC,
      created_at ASC
    LIMIT 1`,
    [excludeUserId, preferredRole],
    conn,
  );
  return rows[0] || null;
}

export async function insertInvitedUser(
  {
    userId,
    fullName,
    initials,
    email,
    memberRole,
    accountStatus,
    joinedLabel,
    avatarClass,
    isPendingName,
  },
  conn = null,
) {
  await query(
    `INSERT INTO users (
      user_id, full_name, initials, email, password_hash, member_role,
      account_status, joined_label, avatar_class, is_primary_demo, is_pending_name
    ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, 0, ?)`,
    [
      userId,
      fullName,
      initials,
      email,
      memberRole,
      accountStatus,
      joinedLabel,
      avatarClass,
      isPendingName ? 1 : 0,
    ],
    conn,
  );

  return findUserById(userId, conn);
}

export async function activateUser(
  { userId, fullName, initials, passwordHash, joinedLabel },
  conn = null,
) {
  await query(
    `UPDATE users
    SET
      full_name = ?,
      initials = ?,
      password_hash = ?,
      account_status = 'Aktif',
      joined_label = ?,
      is_pending_name = 0
    WHERE user_id = ?`,
    [fullName, initials, passwordHash, joinedLabel, userId],
    conn,
  );

  return findUserById(userId, conn);
}

export async function updateUserById(
  userId,
  { fullName = null, initials = null, memberRole = null, accountStatus = null },
  conn = null,
) {
  await query(
    `UPDATE users
    SET
      full_name = COALESCE(?, full_name),
      initials = COALESCE(?, initials),
      member_role = COALESCE(?, member_role),
      account_status = COALESCE(?, account_status)
    WHERE user_id = ?`,
    [fullName, initials, memberRole, accountStatus, userId],
    conn,
  );

  return findUserById(userId, conn);
}

export async function deleteUserById(userId, conn = null) {
  const result = await query(
    'DELETE FROM users WHERE user_id = ?',
    [userId],
    conn,
  );
  return result.affectedRows;
}

