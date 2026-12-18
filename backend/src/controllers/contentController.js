import * as contentService from '../services/contentService.js';
import { sendSuccess } from '../utils/response.js';
import { ROLES } from '../utils/roleConstants.js';

export async function listContents(req, res, next) {
  try {
    const { month, platform, category, status, search } = req.query;
    const data = await contentService.listContents({
      month: month || null,
      platform: platform || null,
      category: category || null,
      status: status || null,
      search: search || null,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar konten berhasil dimuat.',
      data,
      meta: { count: data.length },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getContentDetail(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await contentService.getContentDetail(contentId);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Detail konten berhasil dimuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createContent(req, res, next) {
  try {
    const data = await contentService.createContent(req.body, req.user);
    const isKetua = req.user.member_role === ROLES.KETUA_TIM;

    return sendSuccess(res, {
      statusCode: 201,
      message: isKetua
        ? 'Jadwal konten baru berhasil dibuat dan langsung aktif.'
        : 'Usulan jadwal konten berhasil diajukan (Menunggu ACC Ketua).',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateContent(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await contentService.updateContent(contentId, req.body, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Metadata konten berhasil diperbarui.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteContent(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await contentService.deleteContent(contentId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Konten berhasil dihapus permanen.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function approveProposal(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await contentService.approveProposal(contentId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Usulan jadwal disetujui dan diteruskan ke alur produksi.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function rejectProposal(req, res, next) {
  try {
    const { contentId } = req.params;
    const { revision_note } = req.body;
    const data = await contentService.rejectProposal(contentId, revision_note, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Usulan jadwal dikembalikan untuk revisi tanpa mengubah brief asli.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

