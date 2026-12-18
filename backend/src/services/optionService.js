import AppError from '../utils/appError.js';
import { DIVISION_ORDER, ROLE_LABEL_TO_KEY } from '../utils/roleConstants.js';
import * as optionRepository from '../repositories/optionRepository.js';
import * as userRepository from '../repositories/userRepository.js';

export async function getWorkspaceOptions() {
  const [options, activeUsers] = await Promise.all([
    optionRepository.listAllOptions(),
    userRepository.listActiveUsers(),
  ]);

  const platforms = [];
  const categories = [];
  const roster = {
    copywriter: [],
    talent: [],
    editor: [],
    desainGrafis: [],
  };

  for (const opt of options) {
    if (opt.option_kind === 'platform') {
      platforms.push(opt.option_label);
    } else if (opt.option_kind === 'category') {
      categories.push(opt.option_label);
    } else if (opt.option_kind === 'roster_person' && roster[opt.role_key]) {
      if (!roster[opt.role_key].includes(opt.option_label)) {
        roster[opt.role_key].push(opt.option_label);
      }
    }
  }

  for (const user of activeUsers) {
    const roleKey = ROLE_LABEL_TO_KEY[user.member_role];
    if (roleKey && roster[roleKey] && !roster[roleKey].includes(user.full_name)) {
      roster[roleKey].push(user.full_name);
    }
  }

  return {
    platforms,
    categories,
    roster,
  };
}

async function addWorkspaceOption(optionKind, roleKey, rawLabel, kindDisplayName) {
  const label = rawLabel.trim();
  const existing = await optionRepository.findOption(optionKind, roleKey, label);
  if (existing) {
    throw new AppError(
      409,
      `${kindDisplayName} "${label}" sudah tersedia.`,
      'DUPLICATE_OPTION',
    );
  }

  const displayOrder = await optionRepository.getNextDisplayOrder(optionKind, roleKey);
  return optionRepository.insertOption({
    optionKind,
    roleKey,
    optionLabel: label,
    isDefault: 0,
    displayOrder,
  });
}

export async function addPlatform(optionLabel) {
  return addWorkspaceOption('platform', '', optionLabel, 'Platform');
}

export async function addCategory(optionLabel) {
  return addWorkspaceOption('category', '', optionLabel, 'Kategori');
}

export async function addRosterPerson(roleKey, optionLabel) {
  if (!DIVISION_ORDER.includes(roleKey)) {
    throw new AppError(
      422,
      `role_key harus salah satu dari: ${DIVISION_ORDER.join(', ')}.`,
      'VALIDATION_ERROR',
      [{ field: 'role_key', message: 'Divisi roster tidak valid.' }],
    );
  }

  return addWorkspaceOption('roster_person', roleKey, optionLabel, 'Personel roster');
}

