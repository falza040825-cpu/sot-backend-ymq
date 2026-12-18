import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import AppError from '../utils/appError.js';
import {
  ALL_WORKFLOW_STATUSES,
  DIVISION_KEYS,
  DIVISION_ORDER,
  PRIORITY_LEVELS,
  ROLE_KEY_TO_LABEL,
  ROLE_LABEL_TO_KEY,
  ROLES,
  SLOT_STATES,
  WORKFLOW_STATUSES,
} from '../utils/roleConstants.js';
import * as contentRepository from '../repositories/contentRepository.js';
import * as slotRepository from '../repositories/slotRepository.js';
import * as historyRepository from '../repositories/historyRepository.js';
import * as assetRepository from '../repositories/assetRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';
import * as notificationRepository from '../repositories/notificationRepository.js';

export const DIVISION_ACTIVE_STATUS = Object.freeze({
  [DIVISION_KEYS.COPYWRITER]: WORKFLOW_STATUSES.PROSES_COPYWRITER,
  [DIVISION_KEYS.TALENT]: WORKFLOW_STATUSES.PROSES_TALENT,
  [DIVISION_KEYS.EDITOR]: WORKFLOW_STATUSES.PROSES_EDITOR,
  [DIVISION_KEYS.DESAIN_GRAFIS]: WORKFLOW_STATUSES.PROSES_DESAIN_GRAFIS,
});

export function formatSlot(slot) {
  return {
    slot_id: slot.slot_id,
    role_key: slot.role_key,
    is_enabled: Boolean(slot.is_enabled),
    assignee_name: slot.assignee_name || '',
    assignee_user_id: slot.assignee_user_id || null,
    is_done: Boolean(slot.is_done),
    slot_state: slot.slot_state,
    deliverable_text: slot.deliverable_text || '',
    link_url: slot.link_url || '',
    urgency_level: slot.urgency_level || 'Biasa',
    target_mode: slot.target_mode || 'ketua',
    direct_target_key: slot.direct_target_key || '',
    direct_target_assignee: slot.direct_target_assignee || '',
    catatan_revisi: slot.catatan_revisi || '',
  };
}

export function formatAssignedTeamMap(slots) {
  const assignedTeam = {};
  for (const key of DIVISION_ORDER) {
    const found = slots.find((s) => s.role_key === key);
    assignedTeam[key] = found
      ? formatSlot(found)
      : {
          slot_id: null,
          role_key: key,
          is_enabled: false,
          assignee_name: '',
          assignee_user_id: null,
          is_done: false,
          slot_state: SLOT_STATES.LOCKED,
          deliverable_text: '',
          link_url: '',
          urgency_level: 'Biasa',
          target_mode: 'ketua',
          direct_target_key: '',
          direct_target_assignee: '',
          catatan_revisi: '',
        };
  }
  return assignedTeam;
}

export function formatAsset(asset) {
  return {
    asset_id: asset.asset_id,
    content_id: asset.content_id,
    role_key: asset.role_key,
    file_name: asset.file_name,
    asset_category: asset.asset_category,
    mime_type: asset.mime_type,
    file_size_bytes: Number(asset.file_size_bytes || 0),
    size_label: asset.size_label,
    storage_path: asset.storage_path,
    external_url: asset.external_url,
    project_title: asset.project_title,
    uploader_name: asset.uploader_name,
    uploader_initials: asset.uploader_initials,
    upload_date_label: asset.upload_date_label,
    is_approved: Boolean(asset.is_approved),
  };
}

export function hydrateContent(content, slots = [], assets = [], stageHistory = null) {
  const payload = {
    content_id: content.content_id,
    title: content.title,
    platform_name: content.platform_name,
    category_name: content.category_name,
    workflow_status: content.workflow_status,
    prod_date: content.prod_date,
    pub_date: content.pub_date,
    deadline_date: content.deadline_date,
    priority_level: content.priority_level,
    owner_name: content.owner_name,
    owner_user_id: content.owner_user_id,
    proposed_by: content.proposed_by || '',
    assignee_copywriter: content.assignee_copywriter || '',
    assignee_editor: content.assignee_editor || '',
    script_text: content.script_text || '',
    caption_text: content.caption_text || '',
    brief_arahan: content.brief_arahan || '',
    inspiration_url: content.inspiration_url || '',
    raw_footage_url: content.raw_footage_url || '',
    output_url: content.output_url || '',
    live_post_url: content.live_post_url || '',
    pending_chairman_review_role: content.pending_chairman_review_role || '',
    submission_urgency: content.submission_urgency || 'Biasa',
    previous_stage: content.previous_stage || '',
    previous_assignee: content.previous_assignee || '',
    is_overdue: Boolean(content.is_overdue),
    assigned_team: formatAssignedTeamMap(slots),
    attachments: assets.map(formatAsset),
  };

  if (stageHistory !== null) {
    payload.stage_history = stageHistory;
  }

  return payload;
}

export async function listContents(filters = {}) {
  const contents = await contentRepository.listContents(filters);
  if (contents.length === 0) {
    return [];
  }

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

  return contents.map((item) =>
    hydrateContent(
      item,
      slotsByContent.get(item.content_id) || [],
      assetsByContent.get(item.content_id) || [],
    ),
  );
}

export async function getContentDetail(contentId) {
  const content = await contentRepository.findContentById(contentId);
  if (!content) {
    throw new AppError(
      404,
      `Konten dengan ID "${contentId}" tidak ditemukan.`,
      'CONTENT_NOT_FOUND',
    );
  }

  const [slots, assets, history] = await Promise.all([
    slotRepository.listSlotsByContentId(contentId),
    assetRepository.listAssetsByContentId(contentId),
    historyRepository.listStageHistoryByContentId(contentId),
  ]);

  return hydrateContent(content, slots, assets, history);
}

export async function createContent(payload, actorUser) {
  const isKetua = actorUser.member_role === ROLES.KETUA_TIM;
  const assignedTeamInput = payload.assigned_team || {};

  const normalizedSlots = DIVISION_ORDER.map((roleKey) => {
    const raw = assignedTeamInput[roleKey] || {};
    const isEnabled = Boolean(raw.is_enabled);
    const assigneeName = isEnabled && typeof raw.assignee_name === 'string'
      ? raw.assignee_name.trim()
      : '';
    return { roleKey, isEnabled, assigneeName };
  });

  const enabledSlots = normalizedSlots.filter((slot) => slot.isEnabled);
  const firstEnabledRole = enabledSlots[0]?.roleKey || null;

  let initialStatus = WORKFLOW_STATUSES.MENUNGGU_ACC_KETUA;
  if (isKetua) {
    initialStatus = firstEnabledRole
      ? DIVISION_ACTIVE_STATUS[firstEnabledRole]
      : WORKFLOW_STATUSES.IDE;
  }

  const priorityLevel =
    payload.priority_level === PRIORITY_LEVELS.TINGGI
      ? PRIORITY_LEVELS.TINGGI
      : PRIORITY_LEVELS.NORMAL;

  const suffix = crypto.randomBytes(3).toString('hex');
  const contentId = `cnt-${Date.now()}-${suffix}`;

  const copySlot = normalizedSlots.find((s) => s.roleKey === DIVISION_KEYS.COPYWRITER);
  const editorSlot = normalizedSlots.find((s) => s.roleKey === DIVISION_KEYS.EDITOR);

  const created = await withTransaction(async (conn) => {
    const content = await contentRepository.insertContent(
      {
        contentId,
        title: payload.title.trim(),
        platformName: (payload.platform_name || 'Instagram').trim(),
        categoryName: (payload.category_name || 'Edukasi').trim(),
        workflowStatus: initialStatus,
        prodDate: payload.prod_date,
        pubDate: payload.pub_date,
        deadlineDate: payload.deadline_date || payload.pub_date,
        priorityLevel,
        ownerName: actorUser.full_name,
        ownerUserId: actorUser.user_id,
        proposedBy: isKetua ? '' : `${actorUser.full_name} (${actorUser.member_role})`,
        assigneeCopywriter: copySlot?.assigneeName || '',
        assigneeEditor: editorSlot?.assigneeName || '',
        briefArahan: (payload.brief_arahan || '').trim(),
        inspirationUrl: (payload.inspiration_url || '').trim(),
      },
      conn,
    );

    for (const slot of normalizedSlots) {
      const matchedUser = slot.assigneeName
        ? await userRepository.findUserByFullName(slot.assigneeName, conn)
        : null;

      const slotState =
        isKetua && slot.roleKey === firstEnabledRole
          ? SLOT_STATES.TODO
          : SLOT_STATES.LOCKED;

      await slotRepository.insertSlot(
        {
          contentId,
          roleKey: slot.roleKey,
          isEnabled: slot.isEnabled,
          assigneeName: slot.assigneeName,
          assigneeUserId: matchedUser?.user_id || null,
          isDone: 0,
          slotState,
        },
        conn,
      );
    }

    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: actorUser.user_id,
        actorName: actorUser.full_name,
        actorInitials: actorUser.initials,
        avatarClass: actorUser.avatar_class,
        actionText: isKetua
          ? 'menjadwalkan konten baru'
          : 'mengajukan usulan jadwal konten baru',
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    if (isKetua && firstEnabledRole) {
      await notificationRepository.insertNotification(
        {
          notificationId: `ntf-${Date.now()}-${suffix}`,
          notifType: 'task',
          iconGlyph: '📋',
          title: `Tugas baru untuk ${ROLE_KEY_TO_LABEL[firstEnabledRole]}`,
          bodyText: `${actorUser.full_name} menjadwalkan "${content.title}" dan membuka tugas untuk ${ROLE_KEY_TO_LABEL[firstEnabledRole]}.`,
          targetRoute: 'Alur produksi',
          targetRole: ROLE_KEY_TO_LABEL[firstEnabledRole],
          contentId,
        },
        conn,
      );
    } else if (!isKetua) {
      await notificationRepository.insertNotification(
        {
          notificationId: `ntf-${Date.now()}-${suffix}`,
          notifType: 'approval',
          iconGlyph: '💡',
          title: 'Usulan jadwal baru menunggu ACC',
          bodyText: `${actorUser.full_name} (${actorUser.member_role}) mengusulkan konten "${content.title}".`,
          targetRoute: 'Kalender konten',
          targetRole: ROLES.KETUA_TIM,
          contentId,
        },
        conn,
      );
    }

    const [slots, assets] = await Promise.all([
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return hydrateContent(content, slots, assets);
  });

  return created;
}

export async function updateContent(contentId, payload, actorUser) {
  const existing = await contentRepository.findContentById(contentId);
  if (!existing) {
    throw new AppError(
      404,
      `Konten dengan ID "${contentId}" tidak ditemukan.`,
      'CONTENT_NOT_FOUND',
    );
  }

  if (
    payload.workflow_status !== undefined &&
    !ALL_WORKFLOW_STATUSES.includes(payload.workflow_status)
  ) {
    throw new AppError(
      422,
      'workflow_status tidak valid.',
      'VALIDATION_ERROR',
      [{ field: 'workflow_status', message: 'Status alur kerja tidak dikenal.' }],
    );
  }

  if (
    payload.priority_level !== undefined &&
    !Object.values(PRIORITY_LEVELS).includes(payload.priority_level)
  ) {
    throw new AppError(
      422,
      'priority_level harus Normal atau Tinggi.',
      'VALIDATION_ERROR',
      [{ field: 'priority_level', message: 'Prioritas harus Normal atau Tinggi.' }],
    );
  }

  const updated = await withTransaction(async (conn) => {
    let assigneeCopywriter = null;
    let assigneeEditor = null;

    if (payload.assigned_team && typeof payload.assigned_team === 'object') {
      for (const roleKey of DIVISION_ORDER) {
        if (payload.assigned_team[roleKey] !== undefined) {
          const cfg = payload.assigned_team[roleKey] || {};
          const isEnabled = Boolean(cfg.is_enabled);
          const assigneeName = isEnabled && typeof cfg.assignee_name === 'string'
            ? cfg.assignee_name.trim()
            : '';
          const matchedUser = assigneeName
            ? await userRepository.findUserByFullName(assigneeName, conn)
            : null;

          await slotRepository.updateSlotAssignment(
            contentId,
            roleKey,
            {
              isEnabled,
              assigneeName,
              assigneeUserId: matchedUser?.user_id || null,
            },
            conn,
          );

          if (roleKey === DIVISION_KEYS.COPYWRITER) assigneeCopywriter = assigneeName;
          if (roleKey === DIVISION_KEYS.EDITOR) assigneeEditor = assigneeName;
        }
      }
    }

    const updatedContent = await contentRepository.updateContentMetadata(
      contentId,
      {
        title: payload.title !== undefined ? payload.title.trim() : null,
        platformName: payload.platform_name !== undefined ? payload.platform_name.trim() : null,
        categoryName: payload.category_name !== undefined ? payload.category_name.trim() : null,
        prodDate: payload.prod_date ?? null,
        pubDate: payload.pub_date ?? null,
        deadlineDate: payload.deadline_date ?? null,
        priorityLevel: payload.priority_level ?? null,
        briefArahan: payload.brief_arahan !== undefined ? payload.brief_arahan.trim() : null,
        inspirationUrl:
          payload.inspiration_url !== undefined ? payload.inspiration_url.trim() : null,
        workflowStatus: payload.workflow_status ?? null,
        isOverdue: payload.is_overdue !== undefined ? Boolean(payload.is_overdue) : null,
        assigneeCopywriter,
        assigneeEditor,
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
        actionText: 'memperbarui detail konten',
        targetTitle: updatedContent.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    const [slots, assets] = await Promise.all([
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return hydrateContent(updatedContent, slots, assets);
  });

  return updated;
}

export async function deleteContent(contentId, actorUser) {
  const existing = await contentRepository.findContentById(contentId);
  if (!existing) {
    throw new AppError(
      404,
      `Konten dengan ID "${contentId}" tidak ditemukan.`,
      'CONTENT_NOT_FOUND',
    );
  }

  await withTransaction(async (conn) => {
    await contentRepository.deleteContentById(contentId, conn);

    const suffix = crypto.randomBytes(3).toString('hex');
    await activityRepository.insertActivityLog(
      {
        activityId: `act-${Date.now()}-${suffix}`,
        actorUserId: actorUser.user_id,
        actorName: actorUser.full_name,
        actorInitials: actorUser.initials,
        avatarClass: actorUser.avatar_class,
        actionText: 'menghapus jadwal konten',
        targetTitle: existing.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}`,
        notifType: 'task',
        iconGlyph: '🗑️',
        title: 'Jadwal konten dihapus',
        bodyText: `${actorUser.full_name} menghapus konten "${existing.title}" dari kalender.`,
        targetRoute: 'Kalender konten',
        targetRole: 'all',
        contentId: null,
      },
      conn,
    );
  });

  return {
    deleted_content_id: existing.content_id,
    title: existing.title,
  };
}

export async function approveProposalInTransaction(contentId, actorUser, conn) {
  const content = await contentRepository.findContentById(contentId, conn);
  if (!content) {
    throw new AppError(
      404,
      `Konten dengan ID "${contentId}" tidak ditemukan.`,
      'CONTENT_NOT_FOUND',
    );
  }

  if (
    content.workflow_status !== WORKFLOW_STATUSES.MENUNGGU_ACC_KETUA &&
    content.workflow_status !== WORKFLOW_STATUSES.IDE
  ) {
    throw new AppError(
      422,
      `Konten "${content.title}" tidak berada pada tahap usulan/ide (${content.workflow_status}).`,
      'INVALID_WORKFLOW_STATE',
    );
  }

  const slots = await slotRepository.listSlotsByContentId(contentId, conn);
  const firstEnabledSlot = DIVISION_ORDER
    .map((key) => slots.find((s) => s.role_key === key))
    .find((s) => s && Boolean(s.is_enabled));

  const targetStage = firstEnabledSlot ? firstEnabledSlot.role_key : 'review';
  const nextStatus = firstEnabledSlot
    ? DIVISION_ACTIVE_STATUS[firstEnabledSlot.role_key]
    : WORKFLOW_STATUSES.MENUNGGU_REVIEW;

  await historyRepository.insertStageHistory(
    {
      contentId,
      previousStage: 'ide',
      previousAssignee: content.owner_name,
      previousStatus: content.workflow_status,
      previousPendingReviewRole: content.pending_chairman_review_role || '',
      previousUrgency: content.submission_urgency || 'Biasa',
      previousLivePostUrl: content.live_post_url || '',
      toStage: targetStage,
      nextRoleKey: firstEnabledSlot ? firstEnabledSlot.role_key : '',
      transitionReason: 'proposal_approve',
      actorUserId: actorUser.user_id,
    },
    conn,
  );

  if (firstEnabledSlot) {
    await slotRepository.openSlotTodo(contentId, firstEnabledSlot.role_key, conn);
  }

  const updatedContent = await contentRepository.updateContentWorkflowState(
    contentId,
    {
      workflowStatus: nextStatus,
      pendingChairmanReviewRole: '',
      submissionUrgency: 'Biasa',
      previousStage: 'ide',
      previousAssignee: content.owner_name,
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
      actionText: `menyetujui usulan jadwal ke ${nextStatus}`,
      targetTitle: content.title,
      timeLabel: 'Baru saja',
    },
    conn,
  );

  await notificationRepository.insertNotification(
    {
      notificationId: `ntf-${Date.now()}-${suffix}`,
      notifType: 'approval',
      iconGlyph: '✅',
      title: 'Usulan jadwal disetujui Ketua Tim',
      bodyText: `"${content.title}" telah disetujui dan dibuka untuk ${firstEnabledSlot ? ROLE_KEY_TO_LABEL[firstEnabledSlot.role_key] : 'Review Akhir'}.`,
      targetRoute: 'Alur produksi',
      targetRole: firstEnabledSlot ? ROLE_KEY_TO_LABEL[firstEnabledSlot.role_key] : 'all',
      contentId,
    },
    conn,
  );

  const [updatedSlots, assets] = await Promise.all([
    slotRepository.listSlotsByContentId(contentId, conn),
    assetRepository.listAssetsByContentId(contentId, conn),
  ]);

  return hydrateContent(updatedContent, updatedSlots, assets);
}

export async function approveProposal(contentId, actorUser) {
  return withTransaction((conn) =>
    approveProposalInTransaction(contentId, actorUser, conn),
  );
}

export async function rejectProposal(contentId, revisionNote, actorUser) {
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

    if (
      content.workflow_status !== WORKFLOW_STATUSES.MENUNGGU_ACC_KETUA &&
      content.workflow_status !== WORKFLOW_STATUSES.IDE
    ) {
      throw new AppError(
        422,
        `Konten "${content.title}" tidak berada pada status usulan jadwal.`,
        'INVALID_WORKFLOW_STATE',
      );
    }

    const slots = await slotRepository.listSlotsByContentId(contentId, conn);

    // Tentukan slot divisi pengusul (atau divisi aktif pertama, fallback copywriter)
    let targetSlot = null;
    if (content.owner_user_id) {
      const owner = await userRepository.findUserById(content.owner_user_id, conn);
      const ownerRoleKey = owner ? ROLE_LABEL_TO_KEY[owner.member_role] : null;
      if (ownerRoleKey) {
        targetSlot = slots.find((s) => s.role_key === ownerRoleKey) || null;
      }
    }
    if (!targetSlot) {
      targetSlot =
        DIVISION_ORDER.map((k) => slots.find((s) => s.role_key === k)).find(
          (s) => s && Boolean(s.is_enabled),
        ) || slots[0];
    }

    // PENTING: catatan revisi HANYA ditulis ke slot terkait; brief_arahan TIDAK disentuh!
    await slotRepository.markSlotRevision(contentId, targetSlot.role_key, cleanNote, conn);

    const updatedContent = await contentRepository.updateContentWorkflowState(
      contentId,
      {
        workflowStatus: WORKFLOW_STATUSES.REVISI_NASKAH,
        pendingChairmanReviewRole: '',
        submissionUrgency: 'Biasa',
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
        actionText: 'meminta revisi pada usulan jadwal konten',
        targetTitle: content.title,
        timeLabel: 'Baru saja',
      },
      conn,
    );

    await notificationRepository.insertNotification(
      {
        notificationId: `ntf-${Date.now()}-${suffix}`,
        notifType: 'revision',
        iconGlyph: '🔄',
        title: 'Usulan konten perlu revisi',
        bodyText: `${actorUser.full_name} meminta perbaikan pada usulan "${content.title}": ${cleanNote}`,
        targetRoute: 'Alur produksi',
        targetRole: ROLE_KEY_TO_LABEL[targetSlot.role_key] || 'all',
        targetUserId: content.owner_user_id || null,
        contentId,
      },
      conn,
    );

    const [updatedSlots, assets] = await Promise.all([
      slotRepository.listSlotsByContentId(contentId, conn),
      assetRepository.listAssetsByContentId(contentId, conn),
    ]);

    return {
      ...hydrateContent(updatedContent, updatedSlots, assets),
      revised_role_key: targetSlot.role_key,
      brief_arahan_unchanged: true,
    };
  });
}

