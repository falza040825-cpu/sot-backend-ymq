import * as pipelineService from '../services/pipelineService.js';
import { sendSuccess } from '../utils/response.js';
import { ROLE_KEY_TO_LABEL } from '../utils/roleConstants.js';

export async function getBoard(req, res, next) {
  try {
    const { platform } = req.query;
    const data = await pipelineService.getPipelineBoard(req.user, {
      platform: platform || null,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Papan alur produksi berhasil dimuat.',
      data,
      meta: { role: req.user.member_role },
    });
  } catch (error) {
    return next(error);
  }
}

export async function submitWork(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await pipelineService.submitDivisionWork(
      contentId,
      req.body,
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Hasil kerja berhasil dikirim.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function approveStage(req, res, next) {
  try {
    const { contentId } = req.params;
    const { role_key } = req.body;
    const data = await pipelineService.approveContentStage(
      contentId,
      role_key,
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Tahap produksi berhasil di-ACC dan dilanjutkan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function batchApprove(req, res, next) {
  try {
    const { stage_id, content_ids } = req.body;
    const data = await pipelineService.batchApproveStage(
      { stage_id, content_ids },
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: `${data.approved_count} konten pada kolom ${stage_id} berhasil di-ACC secara massal.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviseStage(req, res, next) {
  try {
    const { contentId } = req.params;
    const { role_key, revision_note } = req.body;
    const data = await pipelineService.reviseContentStage(
      contentId,
      { role_key, revision_note },
      req.user,
    );

    const roleLabel = ROLE_KEY_TO_LABEL[data.revised_role_key] || data.revised_role_key;
    const recallText =
      data.recalled_roles.length > 0
        ? ` & tugas ditarik otomatis dari ${data.recalled_roles.join(', ')}.`
        : '.';

    return sendSuccess(res, {
      statusCode: 200,
      message: `Revisi dikirim untuk ${roleLabel}${recallText}`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function undoStage(req, res, next) {
  try {
    const { contentId } = req.params;
    const data = await pipelineService.undoContentStage(contentId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: `Alur konten berhasil dikembalikan ke ${data.to_stage_label} (Undo ACC).`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function publishContent(req, res, next) {
  try {
    const { contentId } = req.params;
    const { live_post_url } = req.body;
    const data = await pipelineService.publishContent(
      contentId,
      live_post_url,
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Konten berhasil dipublikasikan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

