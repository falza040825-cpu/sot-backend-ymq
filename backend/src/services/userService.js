import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import {
  ACCOUNT_STATUSES,
  ALL_ROLES,
  MEMBER_ROLES,
  ROLES,
} from '../utils/roleConstants.js';
import * as userRepository from '../repositories/userRepository.js';
import * as contentRepository from '../repositories/contentRepository.js';
import * as slotRepository from '../repositories/slotRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';

const ROLE_AVATAR_MAP = Object.freeze({
  [ROLES.KETUA_TIM]: 'av-sand',
  [ROLES.COPYWRITER]: 'av-sage',
  [ROLES.TALENT]: 'av-sand',
  [ROLES.EDITOR]: 'av-lav',
  [ROLES.DESAIN_GRAFIS]: 'av-taupe',
});

const VALID_ACCOUNT_STATUSES = Object.values(ACCOUNT_STATUSES);

function formatPublicUser(row) {
  return {
    user_id: row.user_id,
    full_name: row.full_name,
    initials: row.initials,
    email: row.email,
    member_role: row.member_role,
    account_status: row.account_status,
    joined_label: row.joined_label,
    avatar_class: row.avatar_class,
    is_primary_demo: Boolean(row.is_primary_demo),
    is_pending_name: Boolean(row.is_pending_name),
  };
}

function computeInitialsFromEmail(email) {
  const local = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '');
  return (local.slice(0, 2) || 'TM').toUpperCase();
}

function computeInitialsFromName(fullName) {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TM';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export async function listUsers() {
  const rows = await userRepository.listAllUsers();
  const users = rows.map(formatPublicUser);

  const summary = {
    total: users.length,
    aktif: users.filter((u) => u.account_status === ACCOUNT_STATUSES.AKTIF).length,
    menunggu_aktivasi: users.filter(
      (u) => u.account_status === ACCOUNT_STATUSES.MENUNGGU_AKTIVASI,
    ).length,
    tidak_aktif: users.filter(
      (u) => u.account_status === ACCOUNT_STATUSES.TIDAK_AKTIF,
    ).length,
  };

  return { users, summary };
}

export async function inviteUser({ email, member_role: memberRole }, actorUser) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!MEMBER_ROLES.includes(memberRole)) {
    throw new AppError(
      422,
      `Peran undangan harus salah satu dari: ${MEMBER_ROLES.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'member_role', message: 'Peran anggota tidak valid untuk undangan.' }],
    );
  }

  const existing = await userRepository.findUserByEmail(normalizedEmail);
  if (existing) {
    throw new AppError(
      409,
      `Email ${normalizedEmail} sudah terdaftar di sistem.`,
      'EMAIL_ALREADY_EXISTS',
    );
  }

  const suffix = crypto.randomBytes(3).toString('hex');
  const userId = `u-${Date.now()}-${suffix}`;
  const initials = computeInitialsFromEmail(normalizedEmail);
  const avatarClass = ROLE_AVATAR_MAP[memberRole] || 'av-sand';

  const invitedUser = await withTransaction(async (conn) => {
    const created = await userRepository.insertInvitedUser(
      {
        userId,
        fullName: '(Menunggu Aktivasi)',
        initials,
        email: normalizedEmail,
        memberRole,
        accountStatus: ACCOUNT_STATUSES.MENUNGGU_AKTIVASI,
        joinedLabel: 'Menunggu aktivasi',
        avatarClass,
        isPendingName: true,
      },
      conn,
    );

    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: actorUser.user_id,
        actorName: actorUser.full_name,
        actorInitials: actorUser.initials,
        avatarClass: actorUser.avatar_class,
        actionText: `mengundang anggota baru (${memberRole})`,
        targetTitle: normalizedEmail,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    return created;
  });

  return formatPublicUser(invitedUser);
}

export async function updateUser(
  userId,
  { member_role: memberRole, account_status: accountStatus, full_name: fullName },
  actorUser,
) {
  const existing = await userRepository.findUserById(userId);
  if (!existing) {
    throw new AppError(404, `Pengguna dengan ID "${userId}" tidak ditemukan.`, 'USER_NOT_FOUND');
  }

  const validationErrors = [];
  if (memberRole !== undefined && !ALL_ROLES.includes(memberRole)) {
    validationErrors.push({
      field: 'member_role',
      message: `Peran harus salah satu dari: ${ALL_ROLES.join(', ')}.`,
    });
  }
  if (accountStatus !== undefined && !VALID_ACCOUNT_STATUSES.includes(accountStatus)) {
    validationErrors.push({
      field: 'account_status',
      message: `Status akun harus salah satu dari: ${VALID_ACCOUNT_STATUSES.join(', ')}.`,
    });
  }
  if (fullName !== undefined && (typeof fullName !== 'string' || fullName.trim().length < 2)) {
    validationErrors.push({
      field: 'full_name',
      message: 'Nama lengkap minimal 2 karakter.',
    });
  }

  if (validationErrors.length > 0) {
    throw new AppError(422, validationErrors[0].message, 'VALIDATION_ERROR', validationErrors);
  }

  if (userId === actorUser.user_id) {
    if (memberRole !== undefined && memberRole !== ROLES.KETUA_TIM) {
      throw new AppError(
        422,
        'Ketua Tim tidak dapat menurunkan perannya sendiri.',
        'CANNOT_MODIFY_OWN_ROLE',
      );
    }
    if (accountStatus !== undefined && accountStatus !== ACCOUNT_STATUSES.AKTIF) {
      throw new AppError(
        422,
        'Ketua Tim tidak dapat menonaktifkan akun miliknya sendiri yang sedang aktif.',
        'CANNOT_DEACTIVATE_SELF',
      );
    }
  }

  const cleanName = fullName !== undefined ? fullName.trim() : null;
  const initials = cleanName ? computeInitialsFromName(cleanName) : null;

  const updatedUser = await withTransaction(async (conn) => {
    const updated = await userRepository.updateUserById(
      userId,
      {
        fullName: cleanName,
        initials,
        memberRole: memberRole ?? null,
        accountStatus: accountStatus ?? null,
      },
      conn,
    );

    const suffix = crypto.randomBytes(3).toString('hex');
    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: actorUser.user_id,
        actorName: actorUser.full_name,
        actorInitials: actorUser.initials,
        avatarClass: actorUser.avatar_class,
        actionText: 'memperbarui data anggota tim',
        targetTitle: `${updated.full_name} (${updated.member_role} · ${updated.account_status})`,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    return updated;
  });

  return formatPublicUser(updatedUser);
}

export async function deleteUser(userId, actorUser) {
  const existing = await userRepository.findUserById(userId);
  if (!existing) {
    throw new AppError(404, `Pengguna dengan ID "${userId}" tidak ditemukan.`, 'USER_NOT_FOUND');
  }

  if (existing.user_id === actorUser.user_id) {
    throw new AppError(
      422,
      'Ketua Tim tidak dapat menghapus akun miliknya sendiri yang sedang aktif.',
      'CANNOT_DELETE_SELF',
    );
  }

  const result = await withTransaction(async (conn) => {
    const fallback =
      (await userRepository.findFallbackActiveUser(userId, existing.member_role, conn)) ||
      actorUser;

    await slotRepository.reassignSlotAssignee(
      existing.user_id,
      existing.is_pending_name ? '' : existing.full_name,
      fallback.user_id,
      fallback.full_name,
      conn,
    );

    await contentRepository.reassignOwner(
      existing.user_id,
      fallback.user_id,
      fallback.full_name,
      conn,
    );

    if (!existing.is_pending_name && existing.full_name) {
      await contentRepository.reassignAssigneeCopywriter(
        existing.full_name,
        fallback.full_name,
        conn,
      );
      await contentRepository.reassignAssigneeEditor(
        existing.full_name,
        fallback.full_name,
        conn,
      );
    }

    await userRepository.deleteUserById(existing.user_id, conn);

    const suffix = crypto.randomBytes(3).toString('hex');
    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: actorUser.user_id,
        actorName: actorUser.full_name,
        actorInitials: actorUser.initials,
        avatarClass: actorUser.avatar_class,
        actionText: `menghapus anggota dan mengalihkan tugas ke ${fallback.full_name}`,
        targetTitle: `${existing.full_name} (${existing.email})`,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    return {
      deleted_user_id: existing.user_id,
      deleted_email: existing.email,
      reassigned_to: {
        user_id: fallback.user_id,
        full_name: fallback.full_name,
        member_role: fallback.member_role,
      },
    };
  });

  return result;
}

