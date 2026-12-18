import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import * as chatRepository from '../repositories/chatRepository.js';
import * as userRepository from '../repositories/userRepository.js';

export function buildDmRoomId(emailA, emailB) {
  const sorted = [emailA.trim().toLowerCase(), emailB.trim().toLowerCase()].sort();
  return `dm::${sorted[0]}__${sorted[1]}`;
}

function formatJakartaTimeLabel(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(date);
}

async function assertRoomAccess(roomId, currentUser, conn = null) {
  const room = await chatRepository.findRoomById(roomId, conn);
  if (!room) {
    throw new AppError(
      404,
      `Ruang diskusi "${roomId}" tidak ditemukan.`,
      'CHAT_ROOM_NOT_FOUND',
    );
  }

  if (room.room_kind !== 'channel') {
    const isMember = await chatRepository.isRoomMember(roomId, currentUser.email, conn);
    if (!isMember) {
      throw new AppError(
        403,
        'Akses ditolak. Anda bukan anggota ruang diskusi ini.',
        'FORBIDDEN',
      );
    }
  }

  return room;
}

export async function listRooms(currentUser) {
  const [channelsRaw, groupsRaw, dmRoomsRaw, allUsers] = await Promise.all([
    chatRepository.listChannelsWithUnread(currentUser.email),
    chatRepository.listUserGroupsWithUnread(currentUser.email),
    chatRepository.listUserDmRoomsWithUnread(currentUser.email),
    userRepository.listAllUsers(),
  ]);

  const channels = channelsRaw.map((row) => ({
    room_id: row.room_id,
    room_kind: row.room_kind,
    room_name: row.room_name,
    room_title: row.room_title,
    room_description: row.room_description,
    unread_count: Number(row.unread_count || 0),
  }));

  const groups = groupsRaw.map((row) => ({
    room_id: row.room_id,
    room_kind: row.room_kind,
    room_name: row.room_name,
    room_title: row.room_title,
    room_description: row.room_description,
    member_count: Number(row.member_count || 0),
    unread_count: Number(row.unread_count || 0),
  }));

  const dmUnreadByRoomId = new Map(
    dmRoomsRaw.map((row) => [row.room_id, Number(row.unread_count || 0)]),
  );
  const existingDmSet = new Set(dmRoomsRaw.map((row) => row.room_id));

  const dmContacts = allUsers
    .filter((u) => u.email.toLowerCase() !== currentUser.email.toLowerCase())
    .map((partner) => {
      const dmRoomId = buildDmRoomId(currentUser.email, partner.email);
      return {
        room_id: dmRoomId,
        room_kind: 'dm',
        has_room: existingDmSet.has(dmRoomId),
        unread_count: dmUnreadByRoomId.get(dmRoomId) || 0,
        partner: {
          user_id: partner.user_id,
          full_name: partner.full_name,
          initials: partner.initials,
          email: partner.email,
          member_role: partner.member_role,
          avatar_class: partner.avatar_class,
          account_status: partner.account_status,
        },
      };
    });

  const totalUnread =
    channels.reduce((acc, item) => acc + item.unread_count, 0) +
    groups.reduce((acc, item) => acc + item.unread_count, 0) +
    dmContacts.reduce((acc, item) => acc + item.unread_count, 0);

  return {
    channels,
    groups,
    dm_contacts: dmContacts,
    total_unread: totalUnread,
  };
}

export async function createGroup(
  { room_name: roomName, room_description: roomDescription = '', member_emails: memberEmails = [] },
  currentUser,
) {
  const cleanName = roomName.trim();
  const cleanDesc = typeof roomDescription === 'string' ? roomDescription.trim() : '';

  const normalizedEmails = new Set([currentUser.email.toLowerCase()]);
  if (Array.isArray(memberEmails)) {
    for (const email of memberEmails) {
      if (typeof email === 'string' && email.trim()) {
        normalizedEmails.add(email.trim().toLowerCase());
      }
    }
  }

  return withTransaction(async (conn) => {
    const resolvedMembers = [];
    for (const email of normalizedEmails) {
      const found = await userRepository.findUserByEmail(email, conn);
      if (!found) {
        throw new AppError(
          422,
          `Email anggota grup "${email}" tidak terdaftar di sistem.`,
          'MEMBER_NOT_FOUND',
          [{ field: 'member_emails', message: `Email ${email} tidak ditemukan.` }],
        );
      }
      resolvedMembers.push(found);
    }

    const suffix = crypto.randomBytes(4).toString('hex');
    const roomId = `grp-${Date.now()}-${suffix}`;

    const room = await chatRepository.insertChatRoom(
      {
        roomId,
        roomKind: 'group',
        roomName: cleanName,
        roomTitle: `${resolvedMembers.length} anggota`,
        roomDescription: cleanDesc,
        createdByUserId: currentUser.user_id,
        createdByName: currentUser.full_name,
      },
      conn,
    );

    for (const member of resolvedMembers) {
      await chatRepository.insertChatRoomMember(
        {
          roomId,
          memberEmail: member.email.toLowerCase(),
          userId: member.user_id,
        },
        conn,
      );
    }

    const openingMessageId = `msg-${Date.now()}-${suffix}`;
    const openingMessage = await chatRepository.insertChatMessage(
      {
        messageId: openingMessageId,
        roomId,
        senderUserId: currentUser.user_id,
        senderName: currentUser.full_name,
        senderEmail: currentUser.email.toLowerCase(),
        senderInitials: currentUser.initials,
        senderRole: currentUser.member_role,
        senderAvatarClass: currentUser.avatar_class,
        bodyText: `Grup "${cleanName}" telah dibuat oleh ${currentUser.full_name}.`,
        sentTimeLabel: formatJakartaTimeLabel(),
      },
      conn,
    );

    await chatRepository.markMessageRead(
      openingMessageId,
      currentUser.email.toLowerCase(),
      conn,
    );

    const members = await chatRepository.listRoomMembers(roomId, conn);

    return {
      room: {
        ...room,
        member_count: members.length,
        unread_count: 0,
      },
      members,
      opening_message: openingMessage,
    };
  });
}

export async function openOrCreateDm(partnerEmail, currentUser) {
  const cleanPartnerEmail = partnerEmail.trim().toLowerCase();
  if (cleanPartnerEmail === currentUser.email.toLowerCase()) {
    throw new AppError(
      422,
      'Tidak dapat membuat ruang DM 1-on-1 dengan akun Anda sendiri.',
      'INVALID_DM_PARTNER',
      [{ field: 'partner_email', message: 'Pilih anggota tim lain.' }],
    );
  }

  const partner = await userRepository.findUserByEmail(cleanPartnerEmail);
  if (!partner) {
    throw new AppError(
      404,
      `Anggota tim dengan email "${cleanPartnerEmail}" tidak ditemukan.`,
      'USER_NOT_FOUND',
    );
  }

  const dmRoomId = buildDmRoomId(currentUser.email, partner.email);

  const result = await withTransaction(async (conn) => {
    let room = await chatRepository.findRoomById(dmRoomId, conn);
    let created = false;

    if (!room) {
      room = await chatRepository.insertChatRoom(
        {
          roomId: dmRoomId,
          roomKind: 'dm',
          roomName: `${currentUser.full_name} & ${partner.full_name}`,
          roomTitle: 'Direct Message',
          roomDescription: `Percakapan 1-on-1 antara ${currentUser.full_name} dan ${partner.full_name}.`,
          createdByUserId: currentUser.user_id,
          createdByName: currentUser.full_name,
        },
        conn,
      );
      created = true;
    }

    await chatRepository.insertChatRoomMember(
      {
        roomId: dmRoomId,
        memberEmail: currentUser.email.toLowerCase(),
        userId: currentUser.user_id,
      },
      conn,
    );
    await chatRepository.insertChatRoomMember(
      {
        roomId: dmRoomId,
        memberEmail: partner.email.toLowerCase(),
        userId: partner.user_id,
      },
      conn,
    );

    return { room, created };
  });

  return {
    room: result.room,
    created: result.created,
    partner: {
      user_id: partner.user_id,
      full_name: partner.full_name,
      initials: partner.initials,
      email: partner.email,
      member_role: partner.member_role,
      avatar_class: partner.avatar_class,
    },
  };
}

export async function getRoomMessages(roomId, currentUser) {
  const room = await assertRoomAccess(roomId, currentUser);
  const messages = await chatRepository.listMessagesByRoomId(roomId);
  return {
    room,
    messages,
  };
}

export async function sendMessage(roomId, bodyText, currentUser) {
  const cleanBody = typeof bodyText === 'string' ? bodyText.trim() : '';
  if (!cleanBody) {
    throw new AppError(
      422,
      'Isi pesan tidak boleh kosong.',
      'VALIDATION_ERROR',
      [{ field: 'body_text', message: 'Pesan wajib diisi.' }],
    );
  }

  return withTransaction(async (conn) => {
    await assertRoomAccess(roomId, currentUser, conn);

    const suffix = crypto.randomBytes(4).toString('hex');
    const messageId = `msg-${Date.now()}-${suffix}`;

    const message = await chatRepository.insertChatMessage(
      {
        messageId,
        roomId,
        senderUserId: currentUser.user_id,
        senderName: currentUser.full_name,
        senderEmail: currentUser.email.toLowerCase(),
        senderInitials: currentUser.initials,
        senderRole: currentUser.member_role,
        senderAvatarClass: currentUser.avatar_class,
        bodyText: cleanBody,
        sentTimeLabel: formatJakartaTimeLabel(),
      },
      conn,
    );

    await chatRepository.markMessageRead(
      messageId,
      currentUser.email.toLowerCase(),
      conn,
    );

    return message;
  });
}

export async function markRoomRead(roomId, currentUser) {
  await assertRoomAccess(roomId, currentUser);
  const markedReadCount = await chatRepository.markRoomMessagesRead(
    roomId,
    currentUser.email.toLowerCase(),
  );
  return {
    room_id: roomId,
    marked_read_count: Number(markedReadCount || 0),
  };
}

