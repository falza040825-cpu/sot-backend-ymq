export const ROLES = Object.freeze({
  KETUA_TIM: 'Ketua Tim',
  COPYWRITER: 'Copywriter',
  TALENT: 'Talent',
  EDITOR: 'Editor',
  DESAIN_GRAFIS: 'Desain Grafis',
});

export const ALL_ROLES = Object.freeze([
  ROLES.KETUA_TIM,
  ROLES.COPYWRITER,
  ROLES.TALENT,
  ROLES.EDITOR,
  ROLES.DESAIN_GRAFIS,
]);

export const MEMBER_ROLES = Object.freeze([
  ROLES.COPYWRITER,
  ROLES.TALENT,
  ROLES.EDITOR,
  ROLES.DESAIN_GRAFIS,
]);

export const DIVISION_KEYS = Object.freeze({
  COPYWRITER: 'copywriter',
  TALENT: 'talent',
  EDITOR: 'editor',
  DESAIN_GRAFIS: 'desainGrafis',
});

export const DIVISION_ORDER = Object.freeze([
  DIVISION_KEYS.COPYWRITER,
  DIVISION_KEYS.TALENT,
  DIVISION_KEYS.EDITOR,
  DIVISION_KEYS.DESAIN_GRAFIS,
]);

export const ROLE_KEY_TO_LABEL = Object.freeze({
  [DIVISION_KEYS.COPYWRITER]: ROLES.COPYWRITER,
  [DIVISION_KEYS.TALENT]: ROLES.TALENT,
  [DIVISION_KEYS.EDITOR]: ROLES.EDITOR,
  [DIVISION_KEYS.DESAIN_GRAFIS]: ROLES.DESAIN_GRAFIS,
});

export const ROLE_LABEL_TO_KEY = Object.freeze({
  [ROLES.COPYWRITER]: DIVISION_KEYS.COPYWRITER,
  [ROLES.TALENT]: DIVISION_KEYS.TALENT,
  [ROLES.EDITOR]: DIVISION_KEYS.EDITOR,
  [ROLES.DESAIN_GRAFIS]: DIVISION_KEYS.DESAIN_GRAFIS,
});

export const CHAIRMAN_STAGES = Object.freeze([
  Object.freeze({ id: 'ide', label: 'Ide & Usulan' }),
  Object.freeze({ id: 'copywriter', label: 'Proses Copywriter' }),
  Object.freeze({ id: 'talent', label: 'Proses Talent' }),
  Object.freeze({ id: 'editor', label: 'Proses Editor' }),
  Object.freeze({ id: 'desainGrafis', label: 'Proses Desain Grafis' }),
  Object.freeze({ id: 'review', label: 'Menunggu Review' }),
  Object.freeze({ id: 'siap', label: 'Siap Tayang' }),
  Object.freeze({ id: 'published', label: 'Dipublikasikan' }),
]);

export const CHAIRMAN_STAGE_IDS = Object.freeze(
  CHAIRMAN_STAGES.map((stage) => stage.id),
);

export const SLOT_STATES = Object.freeze({
  LOCKED: 'locked',
  TODO: 'todo',
  WAITING_ACC: 'waiting_acc',
  REVISION: 'revision',
  DONE: 'done',
});

export const MEMBER_COLUMNS = Object.freeze([
  Object.freeze({ id: SLOT_STATES.TODO, label: 'Tugas Baru' }),
  Object.freeze({ id: SLOT_STATES.WAITING_ACC, label: 'Menunggu ACC' }),
  Object.freeze({ id: SLOT_STATES.REVISION, label: 'Revisi' }),
  Object.freeze({ id: SLOT_STATES.DONE, label: 'Selesai' }),
]);

export const WORKFLOW_STATUSES = Object.freeze({
  MENUNGGU_ACC_KETUA: 'Menunggu ACC Ketua',
  IDE: 'Ide',
  PERLU_NASKAH: 'Perlu Naskah',
  PROSES_COPYWRITER: 'Proses Copywriter',
  REVISI_NASKAH: 'Revisi Naskah',
  PROSES_TALENT: 'Proses Talent',
  SIAP_EDIT: 'Siap Edit',
  PROSES_EDITOR: 'Proses Editor',
  PROSES_DESAIN_GRAFIS: 'Proses Desain Grafis',
  MENUNGGU_REVIEW: 'Menunggu Review',
  SIAP_TAYANG: 'Siap Tayang',
  DIPUBLIKASIKAN: 'Dipublikasikan',
});

export const ALL_WORKFLOW_STATUSES = Object.freeze(Object.values(WORKFLOW_STATUSES));

export const URGENCY_LEVELS = Object.freeze({
  BIASA: 'Biasa',
  SEDANG: 'Sedang',
  PENTING: 'Penting',
});

export const ALL_URGENCY_LEVELS = Object.freeze(Object.values(URGENCY_LEVELS));

export const PRIORITY_LEVELS = Object.freeze({
  NORMAL: 'Normal',
  TINGGI: 'Tinggi',
});

export const ACCOUNT_STATUSES = Object.freeze({
  MENUNGGU_AKTIVASI: 'Menunggu Aktivasi',
  AKTIF: 'Aktif',
  TIDAK_AKTIF: 'Tidak aktif',
});

export const TARGET_MODES = Object.freeze({
  KETUA: 'ketua',
  DIRECT: 'direct',
});

export const SOT_MESSAGES = Object.freeze({
  EMAIL_NOT_REGISTERED: 'Email belum terdaftar. Hubungi Ketua Tim untuk mendapatkan akses.',
});

