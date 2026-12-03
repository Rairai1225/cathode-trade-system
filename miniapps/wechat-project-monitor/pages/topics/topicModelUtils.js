const { priorityLabel } = require('../../utils/displayCopy');
const {
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

const DEFAULT_DATA_STATE = {
  sourceLabel: '演示版',
  bannerText: '',
  errorMessage: '',
  fallbackToMock: false
};

const LEVEL_ORDER = {
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3
};

function toneFromStatus(status) {
  if (['danger', 'overdue', 'blocked'].includes(status)) {
    return 'danger';
  }

  if (['warning', 'pending', 'processing'].includes(status)) {
    return 'warning';
  }

  return 'normal';
}

function toneFromLevel(level, status) {
  if (level === 'P0' || ['danger', 'overdue', 'blocked'].includes(status)) {
    return 'danger';
  }

  if (level === 'P1' || ['warning', 'pending', 'processing'].includes(status)) {
    return 'warning';
  }

  return 'normal';
}

function levelRank(level) {
  return Object.prototype.hasOwnProperty.call(LEVEL_ORDER, level) ? LEVEL_ORDER[level] : 9;
}

function sanitizeDisplayText(value) {
  return String(value || '')
    .replace(/处理/g, '关注')
    .replace(/已?完成/g, '已办')
    .replace(/关闭/g, '收口')
    .replace(/审批/g, '业务确认')
    .replace(/提交/g, '交接')
    .replace(/上传/g, '补充')
    .replace(/扫码/g, '现场核验')
    .replace(/入库/g, '仓储记录')
    .replace(/出库/g, '仓储流转')
    .replace(/放行/g, '确认');
}

function pickTopicDataState(items) {
  const states = items.map((item) => item && item.dataState).filter(Boolean);
  const fallbackState = states.find((state) => state.fallbackToMock);

  if (fallbackState) {
    return fallbackState;
  }

  return states.find((state) => state.sourceType === 'api') || states[0] || DEFAULT_DATA_STATE;
}

function normalizeBusinessItem(item, index) {
  const source = item || {};
  const recordText = source.preserveBusinessText ? value => String(value || '') : sanitizeDisplayText;
  const rawBadge = source.level
    ? priorityLabel(source.level)
    : source.statusLabel || '';
  const statusKind = source.documentType || source.documentTypeCode ? 'document' : 'alert';
  const statusLabel = safeStatusLabel(statusKind, source.statusLabel || source.status);
  const badge = safeDisplayText(rawBadge, statusLabel);

  return {
    ...source,
    sortOrder: source.sortOrder || index + 1,
    title: recordText(safeDisplayText(source.title, '事项待确认')),
    summary: recordText(safeDisplayText(source.summary, '')),
    statusLabel: sanitizeDisplayText(statusLabel),
    levelLabel: sanitizeDisplayText(source.levelLabel),
    typeLabel: sanitizeDisplayText(source.typeLabel),
    todoTypeLabel: sanitizeDisplayText(source.todoTypeLabel),
    relatedNodeLabel: sanitizeDisplayText(source.relatedNodeLabel),
    suggestedAction: recordText(safeSuggestion(source.suggestedAction)),
    impact: recordText(source.impact),
    badge: sanitizeDisplayText(badge),
    tone: toneForUnknown(source.level || source.status, toneFromLevel(source.level, source.status)),
    departmentLabel: safeDepartmentLabel(source.departmentLabel),
    metaText: [
      sanitizeDisplayText(source.typeLabel || source.todoTypeLabel),
      source.departmentLabel,
      source.owner,
      sanitizeDisplayText(source.relatedNodeLabel)
    ].filter(Boolean).join(' / '),
    sourceText: source.sourceLabel ? `来源：${source.sourceLabel}` : '',
    relationText: [source.manualNo, source.batchNo, sanitizeDisplayText(source.relatedNodeLabel)].filter(Boolean).join(' / ')
  };
}

function sortByAttention(a, b) {
  if (a.isOverdue !== b.isOverdue) {
    return a.isOverdue ? -1 : 1;
  }

  const levelDiff = levelRank(a.level) - levelRank(b.level);

  if (levelDiff !== 0) {
    return levelDiff;
  }

  return (a.sortOrder || 999) - (b.sortOrder || 999);
}

function buildDataModeBoundary(dataState, subject) {
  if (dataState && dataState.fallbackToMock) {
    return `演示版提醒，当前${subject}仅供查看。`;
  }

  if (dataState && dataState.sourceLabel === 'API / 主系统数据') {
    return `当前${subject}仅供查看，不代表正式登录。`;
  }

  return `演示版数据，用于${subject}查看。`;
}

module.exports = {
  DEFAULT_DATA_STATE,
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sanitizeDisplayText,
  sortByAttention,
  toneFromLevel,
  toneFromStatus
};
