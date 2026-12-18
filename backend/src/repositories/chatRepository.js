import { query } from '../config/db.js';

export async function listChannelsWithUnread(readerEmail, conn = null) {
  return query(
    `SELECT
      r.room_id,
      r.room_kind,
      r.room_name,
      r.room_title,
      r.room_description,
      r.created_by_user_id,
      r.created_by_name,
      r.created_at,
      (
        SELECT COUNT(*)
        FROM chat_messages m
        LEFT JOIN chat_message_reads mr
          ON mr.message_id = m.message_id AND LOWER(mr.reader_email) = LOWER(?)
        WHERE m.room_id = r.room_id
          AND mr.message_id IS NULL
      ) AS unread_count
    FROM chat_rooms r
    WHERE r.room_kind = 'channel'
    ORDER BY r.created_at ASC, r.room_id ASC`,
    [readerEmail],
    conn,
  );
}

export async function listUserGroupsWithUnread(readerEmail, conn = null) {
  return query(
    `SELECT
      r.room_id,
      r.room_kind,
      r.room_name,
      r.room_title,
      r.room_description,
      r.created_by_user_id,
      r.created_by_name,
      r.created_at,
      (
        SELECT COUNT(*)
        FROM chat_room_members crm_all
        WHERE crm_all.room_id = r.room_id
      ) AS member_count,
      (
        SELECT COUNT(*)
        FROM chat_messages m
        LEFT JOIN chat_message_reads mr
          ON mr.message_id = m.message_id AND LOWER(mr.reader_email) = LOWER(?)
        WHERE m.room_id = r.room_id
          AND mr.message_id IS NULL
      ) AS unread_count
    FROM chat_rooms r
    INNER JOIN chat_room_members crm
      ON crm.room_id = r.room_id AND LOWER(crm.member_email) = LOWER(?)
    WHERE r.room_kind = 'group'
    ORDER BY r.created_at DESC, r.room_id ASC`,
    [readerEmail, readerEmail],
    conn,
  );
}

export async function listUserDmRoomsWithUnread(readerEmail, conn = null) {
  return query(
    `SELECT
      r.room_id,
      r.room_kind,
      r.room_name,
      r.room_title,
      r.room_description,
      r.created_at,
      (
        SELECT COUNT(*)
        FROM chat_messages m
        LEFT JOIN chat_message_reads mr
          ON mr.message_id = m.message_id AND LOWER(mr.reader_email) = LOWER(?)
        WHERE m.room_id = r.room_id
          AND mr.message_id IS NULL
      ) AS unread_count
    FROM chat_rooms r
    INNER JOIN chat_room_members crm
      ON crm.room_id = r.room_id AND LOWER(crm.member_email) = LOWER(?)
    WHERE r.room_kind = 'dm'`,
    [readerEmail, readerEmail],
    conn,
  );
}

export async function findRoomById(roomId, conn = null) {
  const rows = await query(
    `SELECT
      room_id, room_kind, room_name, room_title, room_description,
      created_by_user_id, created_by_name, created_at
    FROM chat_rooms
    WHERE room_id = ?
    LIMIT 1`,
    [roomId],
    conn,
  );
  return rows[0] || null;
}

export async function isRoomMember(roomId, email, conn = null) {
  const rows = await query(
    `SELECT 1 AS is_member
    FROM chat_room_members
    WHERE room_id = ? AND LOWER(member_email) = LOWER(?)
    LIMIT 1`,
    [roomId, email],
    conn,
  );
  return rows.length > 0;
}

export async function listRoomMembers(roomId, conn = null) {
  return query(
    `SELECT
      crm.room_id,
      crm.member_email,
      crm.user_id,
      u.full_name,
      u.initials,
      u.member_role,
      u.avatar_class
    FROM chat_room_members crm
    LEFT JOIN users u ON LOWER(u.email) = LOWER(crm.member_email)
    WHERE crm.room_id = ?
    ORDER BY crm.joined_at ASC, crm.member_email ASC`,
    [roomId],
    conn,
  );
}

export async function insertChatRoom(
  {
    roomId,
    roomKind,
    roomName,
    roomTitle = '',
    roomDescription = '',
    createdByUserId = null,
    createdByName = 'Tim Kreatif',
  },
  conn = null,
) {
  await query(
    `INSERT INTO chat_rooms (
      room_id, room_kind, room_name, room_title, room_description,
      created_by_user_id, created_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      roomId,
      roomKind,
      roomName,
      roomTitle,
      roomDescription,
      createdByUserId,
      createdByName,
    ],
    conn,
  );
  return findRoomById(roomId, conn);
}

export async function insertChatRoomMember(
  { roomId, memberEmail, userId = null },
  conn = null,
) {
  await query(
    `INSERT IGNORE INTO chat_room_members (room_id, member_email, user_id)
    VALUES (?, ?, ?)`,
    [roomId, memberEmail, userId],
    conn,
  );
}

export async function listMessagesByRoomId(roomId, conn = null) {
  return query(
    `SELECT
      message_id, room_id, sender_user_id, sender_name, sender_email,
      sender_initials, sender_role, sender_avatar_class, body_text,
      sent_time_label, created_at
    FROM chat_messages
    WHERE room_id = ?
    ORDER BY created_at ASC, message_id ASC`,
    [roomId],
    conn,
  );
}

export async function insertChatMessage(
  {
    messageId,
    roomId,
    senderUserId = null,
    senderName,
    senderEmail,
    senderInitials = 'TM',
    senderRole = 'Copywriter',
    senderAvatarClass = 'av-sand',
    bodyText,
    sentTimeLabel = '',
  },
  conn = null,
) {
  await query(
    `INSERT INTO chat_messages (
      message_id, room_id, sender_user_id, sender_name, sender_email,
      sender_initials, sender_role, sender_avatar_class, body_text, sent_time_label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      messageId,
      roomId,
      senderUserId,
      senderName,
      senderEmail,
      senderInitials,
      senderRole,
      senderAvatarClass,
      bodyText,
      sentTimeLabel,
    ],
    conn,
  );

  const rows = await query(
    `SELECT
      message_id, room_id, sender_user_id, sender_name, sender_email,
      sender_initials, sender_role, sender_avatar_class, body_text,
      sent_time_label, created_at
    FROM chat_messages
    WHERE message_id = ?
    LIMIT 1`,
    [messageId],
    conn,
  );
  return rows[0] || null;
}

export async function markMessageRead(messageId, readerEmail, conn = null) {
  await query(
    `INSERT IGNORE INTO chat_message_reads (message_id, reader_email)
    VALUES (?, ?)`,
    [messageId, readerEmail],
    conn,
  );
}

export async function markRoomMessagesRead(roomId, readerEmail, conn = null) {
  const result = await query(
    `INSERT IGNORE INTO chat_message_reads (message_id, reader_email)
    SELECT message_id, ?
    FROM chat_messages
    WHERE room_id = ?`,
    [readerEmail, roomId],
    conn,
  );
  return result.affectedRows;
}

