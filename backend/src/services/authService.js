import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import { ACCOUNT_STATUSES, ROLES, SOT_MESSAGES } from '../utils/roleConstants.js';
import { formatAuthenticatedUser } from '../middleware/authMiddleware.js';
import * as userRepository from '../repositories/userRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';
import * as notificationRepository from '../repositories/notificationRepository.js';

const BCRYPT_COST = 10;

const SHORT_MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function computeInitialsFromName(fullName) {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'MQ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function formatJoinedLabel(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value || String(date.getFullYear());
  const monthIdx = Number(parts.find((p) => p.type === 'month')?.value || '1') - 1;
  return `${SHORT_MONTHS_ID[monthIdx] || 'Jan'} ${year}`;
}

export async function login({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await userRepository.findUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError(401, SOT_MESSAGES.EMAIL_NOT_REGISTERED, 'EMAIL_NOT_REGISTERED');
  }

  if (user.account_status === ACCOUNT_STATUSES.MENUNGGU_AKTIVASI) {
    throw new AppError(
      401,
      'Akun belum diaktivasi. Silakan selesaikan aktivasi akun terlebih dahulu.',
      'ACCOUNT_NOT_ACTIVATED',
    );
  }

  if (user.account_status !== ACCOUNT_STATUSES.AKTIF) {
    throw new AppError(
      403,
      'Akun Anda sedang tidak aktif. Hubungi Ketua Tim.',
      'ACCOUNT_INACTIVE',
    );
  }

  const isPasswordValid =
    Boolean(user.password_hash) && (await bcrypt.compare(password, user.password_hash));

  if (!isPasswordValid) {
    throw new AppError(401, 'Email atau kata sandi salah.', 'INVALID_CREDENTIALS');
  }

  const token = jwt.sign(
    {
      sub: user.user_id,
      email: user.email,
      role: user.member_role,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn },
  );

  return {
    token,
    expires_in: env.jwt.expiresIn,
    user: formatAuthenticatedUser(user),
  };
}

export async function activateAccount({ email, full_name: fullName, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  const user = await userRepository.findUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError(422, SOT_MESSAGES.EMAIL_NOT_REGISTERED, 'EMAIL_NOT_REGISTERED');
  }

  if (user.account_status === ACCOUNT_STATUSES.AKTIF) {
    throw new AppError(
      409,
      'Akun sudah aktif. Silakan langsung Sign In.',
      'ACCOUNT_ALREADY_ACTIVE',
    );
  }

  if (user.account_status !== ACCOUNT_STATUSES.MENUNGGU_AKTIVASI) {
    throw new AppError(
      422,
      'Akun tidak dapat diaktivasi karena berstatus tidak aktif. Hubungi Ketua Tim.',
      'ACCOUNT_CANNOT_BE_ACTIVATED',
    );
  }

  const initials = computeInitialsFromName(cleanName);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const joinedLabel = formatJoinedLabel();

  const activatedUser = await withTransaction(async (conn) => {
    const updated = await userRepository.activateUser(
      {
        userId: user.user_id,
        fullName: cleanName,
        initials,
        passwordHash,
        joinedLabel,
      },
      conn,
    );

    const suffix = crypto.randomBytes(4).toString('hex');
    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: updated.user_id,
        actorName: updated.full_name,
        actorInitials: updated.initials,
        avatarClass: updated.avatar_class,
        actionText: 'mengaktifkan akun baru',
        targetTitle: `${updated.full_name} (${updated.member_role})`,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}`,
        notifType: 'task',
        iconGlyph: '👋',
        title: 'Anggota baru aktif',
        bodyText: `${updated.full_name} (${updated.email}) telah mengaktifkan akun sebagai ${updated.member_role}.`,
        timeLabel: 'Baru saja',
        isRead: 0,
        targetRoute: 'Manajemen tim',
        targetRole: ROLES.KETUA_TIM,
      },
      conn,
    );

    return updated;
  });

  return {
    user_id: activatedUser.user_id,
    full_name: activatedUser.full_name,
    initials: activatedUser.initials,
    email: activatedUser.email,
    member_role: activatedUser.member_role,
    account_status: activatedUser.account_status,
  };
}

