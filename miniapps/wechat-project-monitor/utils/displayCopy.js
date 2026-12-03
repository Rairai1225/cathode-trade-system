const PRIORITY_LABELS = {
  P0: '立即关注',
  P1: '本周关注',
  P2: '持续跟进',
  P3: '普通提醒'
};

const STATUS_LABELS = {
  warning: '需关注',
  overdue: '已超期',
  danger: '高风险',
  blocked: '高风险',
  normal: '正常',
  success: '正常',
  processing: '推进中',
  pending: '待确认'
};

function safeText(value, fallback = '') {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number') {
    return String(value);
  }

  return fallback;
}

function priorityLabel(priority, fallback = '持续跟进') {
  return PRIORITY_LABELS[priority] || fallback;
}

function statusLabel(status, fallback = '需关注') {
  const text = safeText(status, '');
  return STATUS_LABELS[text] || text || fallback;
}

function attentionLabel({ priority, isOverdue, tone, status } = {}) {
  if (isOverdue || status === 'overdue') {
    return '已超期';
  }

  if (priority === 'P0' || tone === 'danger' || status === 'danger' || status === 'blocked') {
    return '立即关注';
  }

  return priorityLabel(priority, statusLabel(status, '本周关注'));
}

function suggestionText(value, fallback = '建议关注') {
  const text = safeText(value, fallback).trim() || fallback;
  const normalized = text.replace(/^建议关注[:：]\s*/, '');

  if (!normalized || normalized === '建议关注') {
    return '';
  }

  return `建议关注：${normalized}`;
}

module.exports = {
  attentionLabel,
  priorityLabel,
  safeText,
  statusLabel,
  suggestionText
};
