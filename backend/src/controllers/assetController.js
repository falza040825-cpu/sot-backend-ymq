import fs from 'node:fs';
import * as assetService from '../services/assetService.js';
import { sendSuccess } from '../utils/response.js';

export async function listAssets(req, res, next) {
  try {
    const { category, search, approved_only } = req.query;
    const approvedOnly =
      approved_only === 'true' || approved_only === '1';

    const data = await assetService.listAssets({
      category: category || null,
      search: search || null,
      approvedOnly,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar aset media berhasil dimuat.',
      data,
      meta: { count: data.length },
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadAssets(req, res, next) {
  try {
    const uploaded = await assetService.uploadAssets(req.files, req.body, req.user);

    return sendSuccess(res, {
      statusCode: 201,
      message: `${uploaded.length} file media berhasil diunggah.`,
      data: { uploaded },
      meta: { count: uploaded.length },
    });
  } catch (error) {
    return next(error);
  }
}

export async function downloadAsset(req, res, next) {
  try {
    const { assetId } = req.params;
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    const { asset, diskPath } = await assetService.getAssetDownloadInfo(assetId);

    const safeFileName = asset.file_name.replace(/["\r\n]/g, '_');
    const disposition = forceDownload ? 'attachment' : 'inline';

    res.setHeader('Content-Type', asset.mime_type || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeFileName}"`,
    );

    const stream = fs.createReadStream(diskPath);
    stream.on('error', (err) => next(err));
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

export async function deleteAsset(req, res, next) {
  try {
    const { assetId } = req.params;
    const data = await assetService.deleteAsset(assetId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Aset media berhasil dihapus.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

