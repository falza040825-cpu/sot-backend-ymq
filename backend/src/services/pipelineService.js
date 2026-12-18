import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import {
  ALL_URGENCY_LEVELS,
  CHAIRMAN_STAGES,
  DIVISION_KEYS,
  DIVISION_ORDER,
  MEMBER_COLUMNS,
  ROLE_KEY_TO_LABEL,
  ROLE_LABEL_TO_KEY,
  ROLES,
  SLOT_STATES,
  TARGET_MODES,
  URGENCY_LEVELS,
  WORKFLOW_STATUSES,
} from '../utils/roleConstants.js';
import * as contentRepository from '../repositories/contentRepository.js';
import * as slotRepository from '../repositories/slotRepository.js';
import * as historyRepository from '../repositories/historyRepository.js';
import * as assetRepository from '../repositories/assetRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';
import * as notificationRepository from '../repositories/notificationRepository.js';
import {
  approveProposalInTransaction,
  DIVISION_ACTIVE_STATUS,
  hydrateContent,
} from './contentService.js';

const DIVISION_REVISION_STATUS = Object.freeze({
  [DIVISION_KEYS.COPYWRITER]: WORKFLOW_STATUSES.REVISI_NASKAH,
  [DIVISION_KEYS.TALENT]: WORKFLOW_STATUSES.PROSES_TALENT,
  [DIVISION_KEYS.EDITOR]: WORKFLOW_STATUSES.PROSES_EDITOR,
  [DIVISION_KEYS.DESAIN_GRAFIS]: WORKFLOW_STATUSES.PROSES_DESAIN_GRAFIS,
});

const STAGE_LABEL_MAP = Object.freeze(
  Object.fromEntries(CHAIRMAN_STAGES.map((stage) => [stage.id, stage.label])),
);

const STAGE_DEFAULT_STATUS = Object.freeze({
  ide: WORKFLOW_STATUSES.IDE,
  [DIVISION_KEYS.COPYWRITER]: WORKFLOW_STATUSES.PROSES_COPYWRITER,
  [DIVISION_KEYS.TALENT]: WORKFLOW_STATUSES.PROSES_TALENT,
  [DIVISION_KEYS.EDITOR]: WORKFLOW_STATUSES.PROSES_EDITOR,
  [DIVISION_KEYS.DESAIN_GRAFIS]: WORKFLOW_STATUSES.PROSES_DESAIN_GRAFIS,
  review: WORKFLOW_STATUSES.MENUNGGU_REVIEW,
  siap: WORKFLOW_STATUSES.SIAP_TAYANG,
  published: WORKFLOW_STATUSES.DIPUBLIKASIKAN,
});

function resolveChairmanStageId(workflowStatus) {
  switch (workflowStatus) {
    case WORKFLOW_STATUSES.MENUNGGU_ACC_KETUA:
    case WORKFLOW_STATUSES.IDE:
      return 'ide';
    case WORKFLOW_STATUSES.PERLU_NASKAH:
    case WORKFLOW_STATUSES.PROSES_COPYWRITER:
    case WORKFLOW_STATUSES.REVISI_NASKAH:
      return DIVISION_KEYS.COPYWRITER;
    case WORKFLOW_STATUSES.PROSES_TALENT:
      return DIVISION_KEYS.TALENT;
    case WORKFLOW_STATUSES.SIAP_EDIT:
    case WORKFLOW_STATUSES.PROSES_EDITOR:
      return DIVISION_KEYS.EDITOR;
    case WORKFLOW_STATUSES.PROSES_DESAIN_GRAFIS:
      return DIVISION_KEYS.DESAIN_GRAFIS;
    case WORKFLOW_STATUSES.MENUNGGU_REVIEW:
      return 'review';
    case WORKFLOW_STATUSES.SIAP_TAYANG:
      return 'siap';
    case WORKFLOW_STATUSES.DIPUBLIKASIKAN:
      return 'published';
    default:
      return 'ide';
  }
}

function getNextUnfinishedDivision(slots, currentRoleKey, preferredDirectKey = '') {
  if (preferredDirectKey && DIVISION_ORDER.includes(preferredDirectKey)) {
    const directSlot = slots.find((s) => s.role_key === preferredDirectKey);
    if (directSlot && Boolean(directSlot.is_enabled) && !directSlot.is_done) {
      return preferredDirectKey;
    }
  }

  const startIdx = DIVISION_ORDER.indexOf(currentRoleKey);
  for (let i = startIdx + 1; i < DIVISION_ORDER.length; i += 1) {
    const candidateKey = DIVISION_ORDER[i];
    const slot = slots.find((s) => s.role_key === candidateKey);
    if (slot && Boolean(slot.is_enabled) && !slot.is_done) {
      return candidateKey;
    }
  }
  return null;
}

export async function getPipelineBoard(currentUser, { platform = null } = {}) {
  const contents = await contentRepository.listContents({ platform });
  const contentIds = contents.map((item) => item.content_id);
  const [allSlots, allAssets] = await Promise.all([
    slotRepository.listSlotsByContentIds(contentIds),
    assetRepository.listAssetsByContentIds(contentIds),
  ]);

  const slotsByContent = new Map();
  for (const slot of allSlots) {
    if (!slotsByContent.has(slot.content_id)) {
      slotsByContent.set(slot.content_id, []);
    }
    slotsByContent.get(slot.content_id).push(slot);
  }

  const assetsByContent = new Map();
  for (const asset of allAssets) {
    if (!assetsByContent.has(asset.content_id)) {
      assetsByContent.set(asset.content_id, []);
    }
    assetsByContent.get(asset.content_id).push(asset);
  }

  const hydratedItems = contents.map((item) =>
    hydrateContent(
      item,
      slotsByContent.get(item.content_id) || [],
      assetsByContent.get(item.content_id) || [],
    ),
  );

  if (currentUser.member_role === ROLES.KETUA_TIM) {
    const stageBuckets = Object.fromEntries(
      CHAIRMAN_STAGES.map((stage) => [stage.id, []]),
    );

    let perluPantauAcc = 0;
    let urgentPenting = 0;

    for (const item of hydratedItems) {
      const stageId = resolveChairmanStageId(item.workflow_status);
      stageBuckets[stageId].push(item);

      const hasWaitingAccSlot = DIVISION_ORDER.some(
        (key) => item.assigned_team[key]?.slot_state === SLOT_STATES.WAITING_ACC,
      );

      if (
        item.workflow_status === WORKFLOW_STATUSES.MENUNGGU_ACC_KETUA ||
        item.workflow_status === WORKFLOW_STATUSES.MENUNGGU_REVIEW ||
        Boolean(item.pending_chairman_review_role) ||
        hasWaitingAccSlot
      ) {
        perluPantauAcc += 1;
      }

      if (
        item.submission_urgency === URGENCY_LEVELS.PENTING &&
        item.workflow_status !== WORKFLOW_STATUSES.DIPUBLIKASIKAN
      ) {
        urgentPenting += 1;
      }
    }

    const columns = CHAIRMAN_STAGES.map((stage) => ({
      id: stage.id,
      label: stage.label,
      count: stageBuckets[stage.id].length,
      items: stageBuckets[stage.id],
    }));

    const sedangDiproses =
      stageBuckets.copywriter.length +
      stageBuckets.talent.length +
      stageBuckets.editor.length +
      stageBuckets.desainGrafis.length +
      stageBuckets.review.length;

    return {
      board_mode: 'chairman',
      columns,
      summary: {
        belum_diproses: stageBuckets.ide.length,
        sedang_diproses: sedangDiproses,
        urgent_penting: urgentPenting,
        perlu_pantau_acc: perluPantauAcc,
        siap_tayang: stageBuckets.siap.length,
        sudah_tayang: stageBuckets.published.length,
      },
    };
  }

  // Papan 4 Kolom Anggota Tim (dengan upstream gating ketat: slot 'locked' TIDAK ditampilkan)
  const roleKey = ROLE_LABEL_TO_KEY[currentUser.member_role];
  const memberBuckets = {
    [SLOT_STATES.TODO]: [],
    [SLOT_STATES.WAITING_ACC]: [],
    [SLOT_STATES.REVISION]: [],
    [SLOT_STATES.DONE]: [],
  };

  for (const item of hydratedItems) {
    const mySlot = item.assigned_team[roleKey];
    if (!mySlot || !mySlot.is_enabled || mySlot.slot_state === SLOT_STATES.LOCKED) {
      continue;
    }

    if (memberBuckets[mySlot.slot_state]) {
      memberBuckets[mySlot.slot_state].push({
        ...item,
        active_slot: mySlot,
      });
    }
  }

  const columns = MEMBER_COLUMNS.map((col) => ({
    id: col.id,
    label: col.label,
    count: memberBuckets[col.id].length,
    items: memberBuckets[col.id],
  }));

  return {
    board_mode: 'member',
    role_key: roleKey,
    columns,
    summary: {
      belum_proses: memberBuckets[SLOT_STATES.TODO].length,
      sedang_proses: memberBuckets[SLOT_STATES.WAITING_ACC].length,
      revisi: memberBuckets[SLOT_STATES.REVISION].length,
      selesai: memberBuckets[SLOT_STATES.DONE].length,
    },
  };
}

export async function submitDivisionWork(contentId, payload, actorUser) {
  const roleKey = payload.role_key;
  if (!DIVISION_ORDER.includes(roleKey)) {
    throw new AppError(
      422,
      `role_key tidak valid. Gunakan: ${DIVISION_ORDER.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'role_key', message: 'Divisi tidak valid.' }],
    );
  }

  const isKetua = actorUser.member_role === ROLES.KETUA_TIM;
  const actorRoleKey = ROLE_LABEL_TO_KEY[actorUser.member_role];
  if (!isKetua && actorRoleKey !== roleKey) {
    throw new AppError(
      403,
      `Akses ditolak. Peran ${actorUser.member_role} tidak dapat mengirim hasil kerja untuk divisi ${ROLE_KEY_TO_LABEL[roleKey]}.`,
      'FORBIDDEN',
    );
  }

  const targetMode = payload.target_mode || TARGET_MODES.KETUA;
  if (!Object.values(TARGET_MODES).includes(targetMode)) {
    throw new AppError(
      422,
      'target_mode harus "ketua" atau "direct".',
      'VALIDATION_ERROR',
      [{ field: 'target_mode', message: 'Mode pengiriman tidak valid.' }],
    );
  }

  const urgencyLevel = payload.urgency_level || URGENCY_LEVELS.BIASA;
  if (!ALL_URGENCY_LEVELS.includes(urgencyLevel)) {
    throw new AppError(
      422,
      `urgency_level harus salah satu dari: ${ALL_URGENCY_LEVELS.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'urgency_level', message: 'Tingkat urgensi tidak valid.' }],
    );
  }

  const directTargetKey =
    targetMode === TARGET_MODES.DIRECT ? (payload.direct_target_key || '').trim() : '';
  const directTargetAssignee =
    targetMode === TARGET_MODES.DIRECT
      ? (payload.direct_target_assignee || '').trim()
      : '';

  if (targetMode === TARGET_MODES.DIRECT) {
    if (!DIVISION_ORDER.includes(directTargetKey) || directTargetKey === roleKey) {
      throw new AppError(
        422,
        'Divisi tujuan estafet langsung tidak valid.',
        'VALIDATION_ERROR',
        [{ field: 'direct_target_key', message: 'Pilih divisi tujuan estafet yang valid.' }],
      );
    }
    if (!directTargetAssignee) {
      throw new AppError(
        422,
        'Nama personel tujuan wajib dipilih untuk estafet langsung 2-tahap.',
        'VALIDATION_ERROR',
        [{ field: 'direct_target_assignee', message: 'Personel tujuan wajib diisi.' }],
      );
    }
  }

  const scriptText =
    typeof payload.script_text === 'string' ? payload.script_text.trim() : null;
  const captionText =
    typeof payload.caption_text === 'string' ? payload.caption_text.trim() : null;
  const linkUrl = typeof payload.link_url === 'string' ? payload.link_url.trim() : '';
  const assetIds = Array.isArray(payload.asset_ids)
    ? payload.asset_ids.filter((id) => typeof id === 'string' && id.trim())
    : [];
  const rawDeliverable =
    typeof payload.deliverable_text === 'string' ? payload.deliverable_text.trim() : '';

  if (roleKey === DIVISION_KEYS.COPYWRITER) {
    if (!scriptText && !captionText && !rawDeliverable) {
      throw new AppError(
        422,
        'Copywriter wajib mengisi script_text atau caption_text sebelum mengirim.',
        'VALIDATION_ERROR',
        [{ field: 'script_text', message: 'Naskah atau caption wajib diisi.' }],
      );
    }
  } else if (!linkUrl && assetIds.length === 0 && !rawDeliverable) {
    throw new AppError(
      422,
      `Divisi ${ROLE_KEY_TO_LABEL[roleKey]} wajib melampirkan file media (asset_ids) atau tautan (link_url).`,
      'VALIDATION_ERROR',
      [{ field: 'link_url', message: 'Lampirkan minimal 1 file atau tautan hasil kerja.' }],
    );
  }

  return withTransaction(async (conn) => {
    const content = await contentRepository.findContentById(contentId, conn);
    if (!content) {
      throw new AppError(
        404,
        `Konten dengan ID "${contentId}" tidak ditemukan.`,
        'CONTENT_NOT_FOUND',
      );
    }

    const slots = await slotRepository.listSlotsByContentId(contentId, conn);
    const currentSlot = slots.find((s) => s.role_key === roleKey);

    if (!currentSlot || !currentSlot.is_enabled) {
      throw new AppError(
        422,
        `Divisi ${ROLE_KEY_TO_LABEL[roleKey]} tidak aktif pada konten ini.`,
        'SLOT_NOT_ENABLED',
      );
    }

    if (
      currentSlot.slot_state !== SLOT_STATES.TODO &&
      currentSlot.slot_state !== SLOT_STATES.REVISION
    ) {
      throw new AppError(
        422,
        `Tugas ${ROLE_KEY_TO_LABEL[roleKey]} tidak dapat dikirim dari status "${currentSlot.slot_state}".`,
        'INVALID_SLOT_STATE',
      );
    }

    if (assetIds.length > 0) {
      await assetRepository.attachAssetsToContentRole(
        assetIds,
        contentId,
        roleKey,
        content.title,
        conn,
      );
    }

    const deliverableSummary =
      rawDeliverable ||
      (roleKey === DIVISION_KEYS.COPYWRITER
        ? `Naskah & Caption (${content.title})`
        : assetIds.length > 0
          ? `${assetIds.length} lampiran media${linkUrl ? ' + tautan' : ''}`
          : linkUrl);

    await slotRepository.updateSlotSubmission(
      contentId,
      roleKey,
      {
        slotState: SLOT_STATES.WAITING_ACC,
        deliverableText: deliverableSummary,
        linkUrl,
        urgencyLevel,
        targetMode,
        directTargetKey,
        directTargetAssignee,
      },
      conn,
    );

    const rawFootageUrl =
      roleKey === DIVISION_KEYS.TALENT && linkUrl ? linkUrl : null;
    const outputUrl =
      (roleKey === DIVISION_KEYS.EDITOR || roleKey === DIVISION_KEYS.DESAIN_GRAFIS) && linkUrl
        ? linkUrl
        : null;

    const suffix = crypto.randomBytes(3).toString('hex');
    let nextWorkflowStatus = DIVISION_ACTIVE_STATUS[roleKey];

    if (targetMode === TARGET_MODES.DIRECT) {
      const targetUser = await userRepository.findUserByFullName(
        directTargetAssignee,
        conn,
      );

      await historyRepository.insertStageHistory(
        {
          contentId,
          previousStage: roleKey,
          previousAssignee: currentSlot.assignee_name || actorUser.full_name,
          previousStatus: content.workflow_status,
          previousPendingReviewRole: content.pending_chairman_review_role || '',
          previousUrgency: content.submission_urgency || 'Biasa',
          previousLivePostUrl: content.live_post_url || '',
          toStage: directTargetKey,
          nextRoleKey: directTargetKey,
          transitionReason: 'direct_estafet',
          actorUserId: actorUser.user_id,
        },
        conn,
      );

      await slotRepository.activateTargetSlotForDirectRelay(
        contentId,
        directTargetKey,
        {
          assigneeName: directTargetAssignee,
          assigneeUserId: targetUser?.user_id || null,
          urgencyLevel,
        },
        conn,
      );

      nextWorkflowStatus = DIVISION_ACTIVE_STATUS[directTargetKey];

      await contentRepository.updateContentWorkflowState(
        contentId,
        {
          workflowStatus: nextWorkflowStatus,
          pendingChairmanReviewRole: roleKey,
          submissionUrgency: urgencyLevel,
          previousStage: roleKey,
          previousAssignee: currentSlot.assignee_name || actorUser.full_name,
          scriptText,
          captionText,
          rawFootageUrl,
          outputUrl,
        },
        conn,
      );

      await notificationRepository.insertNotification(
        {
          notificationId: `ntf-${Date.now()}-${suffix}a`,
          notifType: 'task',
          iconGlyph: urgencyLevel === URGENCY_LEVELS.PENTING ? '🚨' : '📨',
          title: `Estafet [${urgencyLevel}] untuk ${directTargetAssignee} (${ROLE_KEY_TO_LABEL[directTargetKey]})`,
          bodyText: `${actorUser.full_name} (${ROLE_KEY_TO_LABEL[roleKey]}) meneruskan "${content.title}" langsung ke ${directTargetAssignee} dengan urgensi ${urgencyLevel}.`,
          targetRoute: 'Alur produksi',
          targetRole: ROLE_KEY_TO_LABEL[directTargetKey],
          targetUserId: targetUser?.user_id || null,
          contentId,
        },
        conn,
      );

      await notificationRepository.insertNotification(
        {
          notificationId: `ntf-${Date.now()}-${suffix}b`,
          notifType: 'approval',
          iconGlyph: urgencyLevel === URGENCY_LEVELS.PENTING ? '🚨' : '👁',
          title: `Tembusan Estafet [${urgencyLevel}] — ${ROLE_KEY_TO_LABEL[roleKey]}`,
          bodyText: `${actorUser.full_name} meneruskan "${content.title}" ke ${directTargetAssignee} (${ROLE_KEY_TO_LABEL[directTargetKey]}). Tembusan pantauan & ACC Ketua Tim tersedia.`,
          targetRoute: 'Alur produksi',
          targetRole: ROLES.KETUA_TIM,
          contentId,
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
          actionText: `mengirim estafet (${urgencyLevel}) ke ${ROLE_KEY_TO_LABEL[directTargetKey]} · ${directTargetAssignee}`,
          targetTitle: content.title,
          timeLabel: 'Baru saja',
        },
        conn,
      );
    } else {
      await contentRepository.updateContentWorkflowState(
        contentId,
        {
          workflowStatus: nextWorkflowStatus,
          pendingChairmanReviewRole: roleKey,
          submissionUrgency: urgencyLevel,
          scriptText,
          captionText,
          rawFootageUrl,
          outputUrl,
        },
        conn,
      );

      await notificationRepository.insertNotification(
        {
          notificationId: `ntf-${Date.now()}-${suffix}`,
          notifType: 'approval',
          iconGlyph: urgencyLevel === URGENCY_LEVELS.PENTING ? '🚨' : '👁',
          title: `Menunggu ACC Ketua [${urgencyLevel}] — ${ROLE_KEY_TO_LABEL[roleKey]}`,
          bodyText: `${actorUser.full_name} mengirim hasil kerja ${ROLE_KEY_TO_LABEL[roleKey]} untuk "${content.title}" dengan urgensi ${urgencyLevel}.`,
          targetRoute: 'Alur produksi',
          targetRole: ROLES.KETUA_TIM,
          contentId,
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
          actionText: `mengirim hasil ${ROLE_KEY_TO_LABEL[roleKey]} ke Ketua Tim (${urgencyLevel})`,
          targetTitle: content.title,
          timeLabel: 'Baru saja',
        },
        conn,
      );
    }

    const [updatedContent, updatedSlots, assets] = await Promise.all([
      contentRepository.findContentById(contentId, conn),
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return hydrateContent(updatedContent, updatedSlots, assets);
  });
}

async function approveStageInTransaction(contentId, roleKey, actorUser, conn) {
  const content = await contentRepository.findContentById(contentId, conn);
  if (!content) {
    throw new AppError(
      404,
      `Konten dengan ID "${contentId}" tidak ditemukan.`,
      'CONTENT_NOT_FOUND',
    );
  }

  const suffix = crypto.randomBytes(3).toString('hex');

  if (roleKey === 'ide') {
    return approveProposalInTransaction(contentId, actorUser, conn);
  }

  if (roleKey === 'review') {
    if (content.workflow_status !== WORKFLOW_STATUSES.MENUNGGU_REVIEW) {
      throw new AppError(
        422,
        `Konten "${content.title}" tidak sedang berada di tahap Menunggu Review (${content.workflow_status}).`,
        'INVALID_WORKFLOW_STATE',
      );
    }

    await historyRepository.insertStageHistory(
      {
        contentId,
        previousStage: 'review',
        previousAssignee: actorUser.full_name,
        previousStatus: content.workflow_status,
        previousPendingReviewRole: content.pending_chairman_review_role || '',
        previousUrgency: content.submission_urgency || 'Biasa',
        previousLivePostUrl: content.live_post_url || '',
        toStage: 'siap',
        nextRoleKey: '',
        transitionReason: 'chairman_approve_review',
        actorUserId: actorUser.user_id,
      },
      conn,
    );

    await assetRepository.approveAllAssetsByContent(contentId, conn);

    await contentRepository.updateContentWorkflowState(
      contentId,
      {
        workflowStatus: WORKFLOW_STATUSES.SIAP_TAYANG,
        pendingChairmanReviewRole: '',
        submissionUrgency: URGENCY_LEVELS.BIASA,
        previousStage: 'review',
        previousAssignee: actorUser.full_name,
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
        actionText: 'menyetujui konten untuk Siap Tayang',
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}`,
        notifType: 'publish',
        iconGlyph: '📡',
        title: 'Konten siap tayang',
        bodyText: `"${content.title}" telah lulus review akhir oleh ${actorUser.full_name} dan berstatus Siap Tayang.`,
        targetRoute: 'Kalender konten',
        targetRole: 'all',
        contentId,
      },
      conn,
    );

    const [updatedContent, updatedSlots, assets] = await Promise.all([
      contentRepository.findContentById(contentId, conn),
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return hydrateContent(updatedContent, updatedSlots, assets);
  }

  if (!DIVISION_ORDER.includes(roleKey)) {
    throw new AppError(
      422,
      'role_key untuk ACC harus salah satu dari: copywriter, talent, editor, desainGrafis, review.',
      'VALIDATION_ERROR',
      [{ field: 'role_key', message: 'Tahap ACC tidak valid.' }],
    );
  }

  const slots = await slotRepository.listSlotsByContentId(contentId, conn);
  const currentSlot = slots.find((s) => s.role_key === roleKey);

  if (!currentSlot || !currentSlot.is_enabled) {
    throw new AppError(
      422,
      `Divisi ${ROLE_KEY_TO_LABEL[roleKey]} tidak aktif pada konten "${content.title}".`,
      'SLOT_NOT_ENABLED',
    );
  }

  const nextRoleKey = getNextUnfinishedDivision(
    slots,
    roleKey,
    currentSlot.target_mode === TARGET_MODES.DIRECT ? currentSlot.direct_target_key : '',
  );

  const toStage = nextRoleKey || 'review';
  const nextStatus = nextRoleKey
    ? DIVISION_ACTIVE_STATUS[nextRoleKey]
    : WORKFLOW_STATUSES.MENUNGGU_REVIEW;

  await historyRepository.insertStageHistory(
    {
      contentId,
      previousStage: roleKey,
      previousAssignee: currentSlot.assignee_name || '',
      previousStatus: content.workflow_status,
      previousPendingReviewRole: content.pending_chairman_review_role || '',
      previousUrgency: content.submission_urgency || 'Biasa',
      previousLivePostUrl: content.live_post_url || '',
      toStage,
      nextRoleKey: nextRoleKey || '',
      transitionReason: 'chairman_approve',
      actorUserId: actorUser.user_id,
    },
    conn,
  );

  await slotRepository.approveSlot(contentId, roleKey, conn);
  await assetRepository.approveAssetsByContentAndRole(contentId, roleKey, conn);

  if (nextRoleKey) {
    const nextSlot = slots.find((s) => s.role_key === nextRoleKey);
    if (nextSlot && nextSlot.slot_state !== SLOT_STATES.TODO) {
      await slotRepository.openSlotTodo(contentId, nextRoleKey, conn);
    }
  }

  await contentRepository.updateContentWorkflowState(
    contentId,
    {
      workflowStatus: nextStatus,
      pendingChairmanReviewRole: '',
      submissionUrgency: URGENCY_LEVELS.BIASA,
      previousStage: roleKey,
      previousAssignee: currentSlot.assignee_name || '',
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
      actionText: `memberikan ACC ${ROLE_KEY_TO_LABEL[roleKey]} → ${nextStatus}`,
      targetTitle: content.title,
      timeLabel: 'Baru saja',
    },
    conn,
  );

  await notificationRepository.insertNotification(
    {
      notificationId: `ntf-${Date.now()}-${suffix}a`,
      notifType: 'approval',
      iconGlyph: '✅',
      title: `ACC Ketua Tim — ${ROLE_KEY_TO_LABEL[roleKey]}`,
      bodyText: `Hasil kerja ${ROLE_KEY_TO_LABEL[roleKey]} untuk "${content.title}" telah di-ACC oleh ${actorUser.full_name}.`,
      targetRoute: 'Alur produksi',
      targetRole: ROLE_KEY_TO_LABEL[roleKey],
      targetUserId: currentSlot.assignee_user_id || null,
      contentId,
    },
    conn,
  );

  if (nextRoleKey) {
    const nextSlot = slots.find((s) => s.role_key === nextRoleKey);
    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}b`,
        notifType: 'task',
        iconGlyph: '🎬',
        title: `Tugas baru untuk ${ROLE_KEY_TO_LABEL[nextRoleKey]}`,
        bodyText: `"${content.title}" telah di-ACC dari ${ROLE_KEY_TO_LABEL[roleKey]} dan siap dikerjakan oleh ${ROLE_KEY_TO_LABEL[nextRoleKey]}.`,
        targetRoute: 'Alur produksi',
        targetRole: ROLE_KEY_TO_LABEL[nextRoleKey],
        targetUserId: nextSlot?.assignee_user_id || null,
        contentId,
      },
      conn,
    );
  }

  const [updatedContent, updatedSlots, assets] = await Promise.all([
    contentRepository.findContentById(contentId, conn),
    slotRepository.listSlotsByContentId(contentId, conn),
    assetRepository.listAssetsByContentId(contentId, conn),
  ]);

  return hydrateContent(updatedContent, updatedSlots, assets);
}

export async function approveContentStage(contentId, roleKey, actorUser) {
  return withTransaction((conn) =>
    approveStageInTransaction(contentId, roleKey, actorUser, conn),
  );
}

export async function batchApproveStage({ stage_id: stageId, content_ids: contentIds }, actorUser) {
  const allowedStages = ['ide', ...DIVISION_ORDER, 'review'];
  if (!allowedStages.includes(stageId)) {
    throw new AppError(
      422,
      `stage_id tidak valid untuk ACC massal. Gunakan: ${allowedStages.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'stage_id', message: 'Kolom tahap tidak valid.' }],
    );
  }

  const uniqueIds = [...new Set(contentIds.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new AppError(
      422,
      'Minimal satu content_id harus dipilih untuk ACC massal.',
      'VALIDATION_ERROR',
      [{ field: 'content_ids', message: 'Daftar konten wajib diisi.' }],
    );
  }

  const approvedItems = await withTransaction(async (conn) => {
    const results = [];
    for (const contentId of uniqueIds) {
      const approved = await approveStageInTransaction(contentId, stageId, actorUser, conn);
      results.push({
        content_id: approved.content_id,
        title: approved.title,
        workflow_status: approved.workflow_status,
      });
    }
    return results;
  });

  return {
    stage_id: stageId,
    approved_count: approvedItems.length,
    approved_items: approvedItems,
  };
}

export async function reviseContentStage(contentId, { role_key: roleKey, revision_note: revisionNote }, actorUser) {
  if (!DIVISION_ORDER.includes(roleKey)) {
    throw new AppError(
      422,
      `role_key untuk revisi harus salah satu dari: ${DIVISION_ORDER.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'role_key', message: 'Divisi revisi tidak valid.' }],
    );
  }

  const cleanNote = typeof revisionNote === 'string' ? revisionNote.trim() : '';
  if (!cleanNote) {
    throw new AppError(
      422,
      'Catatan perbaikan wajib diisi saat mengembalikan tugas untuk Revisi.',
      'VALIDATION_ERROR',
      [{ field: 'revision_note', message: 'Wajib diisi' }],
    );
  }

  return withTransaction(async (conn) => {
    const content = await contentRepository.findContentById(contentId, conn);
    if (!content) {
      throw new AppError(
        404,
        `Konten dengan ID "${contentId}" tidak ditemukan.`,
        'CONTENT_NOT_FOUND',
      );
    }

    const slots = await slotRepository.listSlotsByContentId(contentId, conn);
    const targetSlot = slots.find((s) => s.role_key === roleKey);

    if (!targetSlot || !targetSlot.is_enabled) {
      throw new AppError(
        422,
        `Divisi ${ROLE_KEY_TO_LABEL[roleKey]} tidak aktif pada konten "${content.title}".`,
        'SLOT_NOT_ENABLED',
      );
    }

    // 1. Simpan catatan revisi HANYA pada slot divisi terkait (brief_arahan TIDAK PERNAH disentuh!)
    await slotRepository.markSlotRevision(contentId, roleKey, cleanNote, conn);

    // 2. Recall Otomatis seluruh divisi downstream (serta direct_target_key bila sempat menerima estafet)
    const roleIdx = DIVISION_ORDER.indexOf(roleKey);
    const downstreamCandidates = new Set(DIVISION_ORDER.slice(roleIdx + 1));
    if (targetSlot.direct_target_key && targetSlot.direct_target_key !== roleKey) {
      downstreamCandidates.add(targetSlot.direct_target_key);
    }

    const recalledRoles = [];
    const suffix = crypto.randomBytes(3).toString('hex');

    for (const candidateKey of downstreamCandidates) {
      const downstreamSlot = slots.find((s) => s.role_key === candidateKey);
      if (downstreamSlot && downstreamSlot.slot_state !== SLOT_STATES.LOCKED) {
        await slotRepository.lockRecalledSlot(contentId, candidateKey, conn);
        const roleLabel = ROLE_KEY_TO_LABEL[candidateKey];
        recalledRoles.push(roleLabel);

        await notificationRepository.insertNotification(
          {
            notificationId: `ntf-${Date.now()}-${suffix}-${candidateKey}`,
            notifType: 'revision',
            iconGlyph: '⚠️',
            title: `Penarikan Tugas Otomatis (Recall) — ${roleLabel}`,
            bodyText: `Tugas "${content.title}" ditarik sementara karena ${ROLE_KEY_TO_LABEL[roleKey]} sedang menjalani revisi dari Ketua Tim.`,
            targetRoute: 'Alur produksi',
            targetRole: roleLabel,
            targetUserId: downstreamSlot.assignee_user_id || null,
            contentId,
          },
          conn,
        );
      }
    }

    // 3. Kembalikan status konten ke divisi yang direvisi tanpa mengubah brief_arahan
    await contentRepository.updateContentWorkflowState(
      contentId,
      {
        workflowStatus: DIVISION_REVISION_STATUS[roleKey],
        pendingChairmanReviewRole: '',
        submissionUrgency: URGENCY_LEVELS.BIASA,
      },
      conn,
    );

    // 4. Notifikasi merah ke pengirim/divisi yang direvisi + log aktivitas
    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}-rev`,
        notifType: 'revision',
        iconGlyph: '🔄',
        title: `Revisi ${ROLE_KEY_TO_LABEL[roleKey]} diminta`,
        bodyText: `${actorUser.full_name} meminta revisi pada "${content.title}": ${cleanNote}`,
        targetRoute: 'Alur produksi',
        targetRole: ROLE_KEY_TO_LABEL[roleKey],
        targetUserId: targetSlot.assignee_user_id || null,
        contentId,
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
        actionText:
          recalledRoles.length > 0
            ? `mengirim revisi ${ROLE_KEY_TO_LABEL[roleKey]} & recall ${recalledRoles.join(', ')}`
            : `mengirim revisi untuk ${ROLE_KEY_TO_LABEL[roleKey]}`,
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    return {
      content_id: contentId,
      revised_role_key: roleKey,
      recalled_roles: recalledRoles,
      brief_arahan_unchanged: true,
      workflow_status: DIVISION_REVISION_STATUS[roleKey],
    };
  });
}

function computeFallbackUndoStage(currentStage, slots) {
  const enabledDivisions = DIVISION_ORDER.filter((key) => {
    const slot = slots.find((s) => s.role_key === key);
    return slot && Boolean(slot.is_enabled);
  });

  if (currentStage === 'published') return 'siap';
  if (currentStage === 'siap') return 'review';
  if (currentStage === 'review') {
    return enabledDivisions[enabledDivisions.length - 1] || 'ide';
  }
  if (DIVISION_ORDER.includes(currentStage)) {
    const idx = enabledDivisions.indexOf(currentStage);
    if (idx > 0) return enabledDivisions[idx - 1];
    return 'ide';
  }
  return null;
}

export async function undoContentStage(contentId, actorUser) {
  return withTransaction(async (conn) => {
    const content = await contentRepository.findContentById(contentId, conn);
    if (!content) {
      throw new AppError(
        404,
        `Konten dengan ID "${contentId}" tidak ditemukan.`,
        'CONTENT_NOT_FOUND',
      );
    }

    const slots = await slotRepository.listSlotsByContentId(contentId, conn);
    const currentStage = resolveChairmanStageId(content.workflow_status);
    const latestHistory = await historyRepository.findLatestStageHistory(contentId, conn);

    let targetStage;
    let restoredStatus;
    let restoredPendingReviewRole = '';
    let restoredUrgency = URGENCY_LEVELS.BIASA;
    let restoredLivePostUrl = content.live_post_url || '';

    if (latestHistory) {
      targetStage = latestHistory.previous_stage;
      restoredStatus =
        latestHistory.previous_status ||
        STAGE_DEFAULT_STATUS[targetStage] ||
        WORKFLOW_STATUSES.IDE;
      restoredPendingReviewRole = latestHistory.previous_pending_review_role || '';
      restoredUrgency = latestHistory.previous_urgency || URGENCY_LEVELS.BIASA;
      restoredLivePostUrl = latestHistory.previous_live_post_url || '';
      await historyRepository.deleteStageHistoryById(latestHistory.history_id, conn);
    } else {
      targetStage = computeFallbackUndoStage(currentStage, slots);
      if (!targetStage) {
        throw new AppError(
          422,
          'Konten sudah berada di tahap paling awal dan tidak dapat dikembalikan lagi.',
          'CANNOT_UNDO_STAGE',
        );
      }
      restoredStatus = STAGE_DEFAULT_STATUS[targetStage] || WORKFLOW_STATUSES.IDE;
      if (currentStage === 'published') {
        restoredLivePostUrl = '';
      }
    }

    const recalledRoles = [];
    const suffix = crypto.randomBytes(3).toString('hex');

    if (targetStage === 'ide') {
      for (const key of DIVISION_ORDER) {
        const slot = slots.find((s) => s.role_key === key);
        if (slot && slot.slot_state !== SLOT_STATES.LOCKED) {
          recalledRoles.push(ROLE_KEY_TO_LABEL[key]);
        }
      }
      await slotRepository.lockAllSlotsForContent(contentId, conn);
    } else if (DIVISION_ORDER.includes(targetStage)) {
      await slotRepository.openSlotTodo(contentId, targetStage, conn);

      const targetIdx = DIVISION_ORDER.indexOf(targetStage);
      for (let i = targetIdx + 1; i < DIVISION_ORDER.length; i += 1) {
        const downstreamKey = DIVISION_ORDER[i];
        const downstreamSlot = slots.find((s) => s.role_key === downstreamKey);
        if (downstreamSlot && downstreamSlot.slot_state !== SLOT_STATES.LOCKED) {
          await slotRepository.lockRecalledSlot(contentId, downstreamKey, conn);
          const label = ROLE_KEY_TO_LABEL[downstreamKey];
          recalledRoles.push(label);

          await notificationRepository.insertNotification(
            {
              notificationId: `ntf-${Date.now()}-${suffix}-${downstreamKey}`,
              notifType: 'revision',
              iconGlyph: '↩',
              title: `Pembatalan ACC Sementara — ${label}`,
              bodyText: `${actorUser.full_name} mengembalikan alur "${content.title}" ke ${STAGE_LABEL_MAP[targetStage] || targetStage}. Tugas ${label} ditarik sementara.`,
              targetRoute: 'Alur produksi',
              targetRole: label,
              targetUserId: downstreamSlot.assignee_user_id || null,
              contentId,
            },
            conn,
          );
        }
      }
    }

    await contentRepository.updateContentWorkflowState(
      contentId,
      {
        workflowStatus: restoredStatus,
        pendingChairmanReviewRole: restoredPendingReviewRole,
        submissionUrgency: restoredUrgency,
        previousStage: '',
        previousAssignee: '',
        livePostUrl: restoredLivePostUrl,
      },
      conn,
    );

    const targetRoleNotify = DIVISION_ORDER.includes(targetStage)
      ? ROLE_KEY_TO_LABEL[targetStage]
      : 'all';

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}-undo`,
        notifType: 'revision',
        iconGlyph: '↩',
        title: `Alur dikembalikan ke ${STAGE_LABEL_MAP[targetStage] || targetStage}`,
        bodyText: `${actorUser.full_name} membatalkan ACC sementara dan mengembalikan "${content.title}" ke tahap ${STAGE_LABEL_MAP[targetStage] || targetStage}.`,
        targetRoute: 'Alur produksi',
        targetRole: targetRoleNotify,
        contentId,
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
        actionText: `mengembalikan alur (Undo ACC) ke ${STAGE_LABEL_MAP[targetStage] || targetStage}`,
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    return {
      content_id: contentId,
      from_stage: currentStage,
      to_stage: targetStage,
      to_stage_label: STAGE_LABEL_MAP[targetStage] || targetStage,
      workflow_status: restoredStatus,
      recalled_roles: recalledRoles,
    };
  });
}

export async function publishContent(contentId, livePostUrl, actorUser) {
  const cleanUrl = typeof livePostUrl === 'string' ? livePostUrl.trim() : '';
  if (!cleanUrl || !/^https?:\/\/.+/i.test(cleanUrl)) {
    throw new AppError(
      422,
      'live_post_url wajib berupa tautan URL valid (http:// atau https://).',
      'VALIDATION_ERROR',
      [{ field: 'live_post_url', message: 'URL publikasi tidak valid.' }],
    );
  }

  return withTransaction(async (conn) => {
    const content = await contentRepository.findContentById(contentId, conn);
    if (!content) {
      throw new AppError(
        404,
        `Konten dengan ID "${contentId}" tidak ditemukan.`,
        'CONTENT_NOT_FOUND',
      );
    }

    if (content.workflow_status !== WORKFLOW_STATUSES.SIAP_TAYANG) {
      throw new AppError(
        422,
        `Hanya konten berstatus "Siap Tayang" yang dapat dipublikasikan (status saat ini: ${content.workflow_status}).`,
        'INVALID_WORKFLOW_STATE',
      );
    }

    await historyRepository.insertStageHistory(
      {
        contentId,
        previousStage: 'siap',
        previousAssignee: actorUser.full_name,
        previousStatus: content.workflow_status,
        previousPendingReviewRole: content.pending_chairman_review_role || '',
        previousUrgency: content.submission_urgency || 'Biasa',
        previousLivePostUrl: content.live_post_url || '',
        toStage: 'published',
        nextRoleKey: '',
        transitionReason: 'publish',
        actorUserId: actorUser.user_id,
      },
      conn,
    );

    await assetRepository.approveAllAssetsByContent(contentId, conn);

    await contentRepository.updateContentWorkflowState(
      contentId,
      {
        workflowStatus: WORKFLOW_STATUSES.DIPUBLIKASIKAN,
        pendingChairmanReviewRole: '',
        submissionUrgency: URGENCY_LEVELS.BIASA,
        previousStage: 'siap',
        previousAssignee: actorUser.full_name,
        livePostUrl: cleanUrl,
        isOverdue: false,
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
        actionText: 'mempublikasikan konten ke live post',
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}`,
        notifType: 'publish',
        iconGlyph: '🚀',
        title: 'Konten telah dipublikasikan',
        bodyText: `"${content.title}" telah tayang oleh ${actorUser.full_name}. Tautan: ${cleanUrl}`,
        targetRoute: 'Kalender konten',
        targetRole: 'all',
        contentId,
      },
      conn,
    );

    const [updatedContent, updatedSlots, assets] = await Promise.all([
      contentRepository.findContentById(contentId, conn),
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return hydrateContent(updatedContent, updatedSlots, assets);
  });
}

