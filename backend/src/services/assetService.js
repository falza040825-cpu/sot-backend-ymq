import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import { DIVISION_ORDER, ROLE_LABEL_TO_KEY, ROLES } from '../utils/roleConstants.js';
import {
  resolveAssetCategory,
  UPLOAD_ROOT_DIR,
} from '../middleware/uploadMiddleware.js';
import * as assetRepository from '../repositories/assetRepository.js';
import * as contentRepository from '../repositories/contentRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';

function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  if (num < 1024 * 1024 * 1024) {
    return `${(num / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
  }
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatAssetResponse(asset) {
  return {
    asset_id: asset.asset_id,
    content_id: asset.content_id || null,
    role_key: asset.role_key,
    file_name: asset.file_name,
    asset_category: asset.asset_category,
    mime_type: asset.mime_type,
    file_size_bytes: Number(asset.file_size_bytes || 0),
    size_label: asset.size_label,
    storage_path: asset.storage_path,
    external_url: asset.external_url || '',
    project_title: asset.project_title,
    uploader_name: asset.uploader_name,
    uploader_initials: asset.uploader_initials,
    uploader_user_id: asset.uploader_user_id || null,
    upload_date_label: asset.upload_date_label,
    is_approved: Number(asset.is_approved ? 1 : 0),
    download_url: `/api/v1/assets/${asset.asset_id}/download`,
  };
}

async function cleanupDiskFiles(files = []) {
  await Promise.all(
    files
      .filter((f) => f && f.path)
      .map((f) => fs.unlink(f.path).catch(() => {})),
  );
}

function resolveSafeDiskPath(storagePath) {
  const safeBase = path.basename(storagePath || '');
  if (!safeBase || safeBase === '.' || safeBase === '..') {
    return null;
  }
  const fullPath = path.resolve(UPLOAD_ROOT_DIR, safeBase);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT_DIR))) {
    return null;
  }
  return fullPath;
}

export async function listAssets({ category = null, search = null, approvedOnly = false } = {}) {
  const rows = await assetRepository.listAssets({ category, search, approvedOnly });
  return rows.map(formatAssetResponse);
}

export async function uploadAssets(files, metadata = {}, actorUser) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new AppError(
      422,
      'Minimal satu file media wajib dipilih untuk diunggah.',
      'VALIDATION_ERROR',
      [{ field: 'files', message: 'File media wajib dilampirkan.' }],
    );
  }

  const contentId =
    typeof metadata.content_id === 'string' && metadata.content_id.trim()
      ? metadata.content_id.trim()
      : null;

  const rawRoleKey =
    typeof metadata.role_key === 'string' && metadata.role_key.trim()
      ? metadata.role_key.trim()
      : null;

  const allowedRoleKeys = ['direct', ...DIVISION_ORDER];
  let roleKey = rawRoleKey || (contentId ? ROLE_LABEL_TO_KEY[actorUser.member_role] || 'direct' : 'direct');

  if (!allowedRoleKeys.includes(roleKey)) {
    await cleanupDiskFiles(files);
    throw new AppError(
      422,
      `role_key aset harus salah satu dari: ${allowedRoleKeys.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'role_key', message: 'role_key aset tidak valid.' }],
    );
  }

  let resolvedProjectTitle =
    typeof metadata.project_title === 'string' && metadata.project_title.trim()
      ? metadata.project_title.trim()
      : 'Upload Aset Langsung';

  if (contentId) {
    const content = await contentRepository.findContentById(contentId);
    if (!content) {
      await cleanupDiskFiles(files);
      throw new AppError(
        404,
        `Konten dengan ID "${contentId}" tidak ditemukan.`,
        'CONTENT_NOT_FOUND',
      );
    }
    if (!metadata.project_title || !metadata.project_title.trim()) {
      resolvedProjectTitle = content.title;
    }
  }

  const isWorkflowDivisionUpload = Boolean(contentId) && DIVISION_ORDER.includes(roleKey);
  const initialApproved =
    !isWorkflowDivisionUpload || actorUser.member_role === ROLES.KETUA_TIM ? 1 : 0;

  try {
    const uploaded = await withTransaction(async (conn) => {
      const createdAssets = [];

      for (const file of files) {
        const suffix = crypto.randomBytes(4).toString('hex');
        const assetId = `med-${Date.now()}-${suffix}`;
        const assetCategory = resolveAssetCategory(file.originalname, file.mimetype);
        const storedFileName = path.basename(file.filename || file.path);

        const inserted = await assetRepository.insertAsset(
          {
            assetId,
            contentId,
            roleKey,
            fileName: file.originalname,
            assetCategory,
            mimeType: file.mimetype || 'application/octet-stream',
            fileSizeBytes: Number(file.size || 0),
            sizeLabel: formatFileSize(file.size),
            storagePath: `/uploads/${storedFileName}`,
            externalUrl: '',
            projectTitle: resolvedProjectTitle,
            uploaderName: actorUser.full_name,
            uploaderInitials: actorUser.initials,
            uploaderUserId: actorUser.user_id,
            uploadDateLabel: 'Hari ini',
            isApproved: initialApproved,
          },
          conn,
        );

        createdAssets.push(formatAssetResponse(inserted));
      }

      const actSuffix = crypto.randomBytes(3).toString('hex');
      await activityRepository.insertActivityLog(
        {
          activityId: `act-${Date.now()}-${actSuffix}`,
          actorUserId: actorUser.user_id,
          actorName: actorUser.full_name,
          actorInitials: actorUser.initials,
          avatarClass: actorUser.avatar_class,
          actionText: `mengunggah ${createdAssets.length} file media`,
          targetTitle: resolvedProjectTitle,
          timeLabel: 'Baru saja',
        },
        conn,
      );

      return createdAssets;
    });

    return uploaded;
  } catch (error) {
    await cleanupDiskFiles(files);
    throw error;
  }
}

export async function getAssetDownloadInfo(assetId) {
  const asset = await assetRepository.findAssetById(assetId);
  if (!asset) {
    throw new AppError(
      404,
      `Aset dengan ID "${assetId}" tidak ditemukan.`,
      'ASSET_NOT_FOUND',
    );
  }

  const diskPath = resolveSafeDiskPath(asset.storage_path);
  if (!diskPath) {
    throw new AppError(
      404,
      'Lokasi berkas aset tidak valid.',
      'ASSET_FILE_MISSING',
    );
  }

  try {
    await fs.access(diskPath);
  } catch {
    throw new AppError(
      404,
      `Berkas fisik "${asset.file_name}" tidak tersedia di penyimpanan server.`,
      'ASSET_FILE_MISSING',
    );
  }

  return {
    asset,
    diskPath,
  };
}

export async function deleteAsset(assetId, actorUser) {
  const asset = await assetRepository.findAssetById(assetId);
  if (!asset) {
    throw new AppError(
      404,
      `Aset dengan ID "${assetId}" tidak ditemukan.`,
      'ASSET_NOT_FOUND',
    );
  }

  const isKetua = actorUser.member_role === ROLES.KETUA_TIM;
  const isOwner = asset.uploader_user_id && asset.uploader_user_id === actorUser.user_id;

  if (!isKetua && !isOwner) {
    throw new AppError(
      403,
      'Akses ditolak. Hanya Ketua Tim atau pengunggah asli yang dapat menghapus aset ini.',
      'FORBIDDEN',
    );
  }

  await assetRepository.deleteAssetById(assetId);

  const diskPath = resolveSafeDiskPath(asset.storage_path);
  if (diskPath) {
    await fs.unlink(diskPath).catch(() => {});
  }

  return {
    deleted_asset_id: asset.asset_id,
    file_name: asset.file_name,
  };
}

