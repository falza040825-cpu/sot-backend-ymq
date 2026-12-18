import { query } from '../config/db.js';

export async function listAssets(
  { category = null, search = null, approvedOnly = false } = {},
  conn = null,
) {
  const conditions = [];
  const params = [];

  if (category) {
    conditions.push('asset_category = ?');
    params.push(category);
  }
  if (approvedOnly) {
    conditions.push('is_approved = 1');
  }
  if (search) {
    conditions.push('(file_name LIKE ? OR project_title LIKE ? OR uploader_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  return query(
    `SELECT
      asset_id, content_id, role_key, file_name, asset_category, mime_type,
      file_size_bytes, size_label, storage_path, external_url, project_title,
      uploader_name, uploader_initials, uploader_user_id, upload_date_label,
      is_approved, created_at
    FROM media_assets
    ${whereClause}
    ORDER BY created_at DESC, asset_id DESC`,
    params,
    conn,
  );
}

export async function findAssetById(assetId, conn = null) {
  const rows = await query(
    `SELECT
      asset_id, content_id, role_key, file_name, asset_category, mime_type,
      file_size_bytes, size_label, storage_path, external_url, project_title,
      uploader_name, uploader_initials, uploader_user_id, upload_date_label,
      is_approved, created_at
    FROM media_assets
    WHERE asset_id = ?
    LIMIT 1`,
    [assetId],
    conn,
  );
  return rows[0] || null;
}

export async function insertAsset(
  {
    assetId,
    contentId = null,
    roleKey = 'direct',
    fileName,
    assetCategory,
    mimeType,
    fileSizeBytes,
    sizeLabel,
    storagePath,
    externalUrl = '',
    projectTitle = 'Upload Aset Langsung',
    uploaderName,
    uploaderInitials,
    uploaderUserId = null,
    uploadDateLabel = 'Hari ini',
    isApproved = 1,
  },
  conn = null,
) {
  await query(
    `INSERT INTO media_assets (
      asset_id, content_id, role_key, file_name, asset_category, mime_type,
      file_size_bytes, size_label, storage_path, external_url, project_title,
      uploader_name, uploader_initials, uploader_user_id, upload_date_label, is_approved
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      assetId,
      contentId,
      roleKey,
      fileName,
      assetCategory,
      mimeType,
      fileSizeBytes,
      sizeLabel,
      storagePath,
      externalUrl,
      projectTitle,
      uploaderName,
      uploaderInitials,
      uploaderUserId,
      uploadDateLabel,
      isApproved ? 1 : 0,
    ],
    conn,
  );

  return findAssetById(assetId, conn);
}

export async function deleteAssetById(assetId, conn = null) {
  const result = await query(
    'DELETE FROM media_assets WHERE asset_id = ?',
    [assetId],
    conn,
  );
  return result.affectedRows;
}

export async function listAssetsByContentId(contentId, conn = null) {
  return query(
    `SELECT
      asset_id, content_id, role_key, file_name, asset_category, mime_type,
      file_size_bytes, size_label, storage_path, external_url, project_title,
      uploader_name, uploader_initials, uploader_user_id, upload_date_label,
      is_approved, created_at
    FROM media_assets
    WHERE content_id = ?
    ORDER BY created_at DESC, asset_id ASC`,
    [contentId],
    conn,
  );
}

export async function listAssetsByContentIds(contentIds, conn = null) {
  if (!Array.isArray(contentIds) || contentIds.length === 0) {
    return [];
  }
  const placeholders = contentIds.map(() => '?').join(', ');
  return query(
    `SELECT
      asset_id, content_id, role_key, file_name, asset_category, mime_type,
      file_size_bytes, size_label, storage_path, external_url, project_title,
      uploader_name, uploader_initials, uploader_user_id, upload_date_label,
      is_approved, created_at
    FROM media_assets
    WHERE content_id IN (${placeholders})
    ORDER BY created_at DESC, asset_id ASC`,
    contentIds,
    conn,
  );
}

export async function attachAssetsToContentRole(
  assetIds,
  contentId,
  roleKey,
  projectTitle,
  conn = null,
) {
  if (!Array.isArray(assetIds) || assetIds.length === 0) {
    return 0;
  }
  const placeholders = assetIds.map(() => '?').join(', ');
  const result = await query(
    `UPDATE media_assets
    SET content_id = ?, role_key = ?, project_title = ?
    WHERE asset_id IN (${placeholders})`,
    [contentId, roleKey, projectTitle, ...assetIds],
    conn,
  );
  return result.affectedRows;
}

export async function approveAssetsByContentAndRole(contentId, roleKey, conn = null) {
  const result = await query(
    `UPDATE media_assets
    SET is_approved = 1
    WHERE content_id = ? AND role_key = ?`,
    [contentId, roleKey],
    conn,
  );
  return result.affectedRows;
}

export async function approveAllAssetsByContent(contentId, conn = null) {
  const result = await query(
    `UPDATE media_assets
    SET is_approved = 1
    WHERE content_id = ?`,
    [contentId],
    conn,
  );
  return result.affectedRows;
}
