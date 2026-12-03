const { STATUS_CODES } = require('./constants');

const STATUS_ALIASES = {
  project: {
    normal: 'normal',
    success: 'normal',
    warning: 'attention',
    attention: 'attention',
    danger: 'high-risk',
    blocked: 'high-risk',
    'high-risk': 'high-risk',
    paused: 'paused',
    completed: 'completed'
  },
  path: {
    draft: 'not-started',
    pending: 'not-started',
    'not-started': 'not-started',
    processing: 'in-progress',
    'in-progress': 'in-progress',
    warning: 'attention',
    danger: 'attention',
    attention: 'attention',
    overdue: 'overdue',
    blocked: 'paused',
    paused: 'paused',
    completed: 'completed'
  },
  node: {
    draft: 'pending',
    pending: 'pending',
    processing: 'in-progress',
    'in-progress': 'in-progress',
    warning: 'pending-confirm',
    attention: 'pending-confirm',
    'pending-confirm': 'pending-confirm',
    completed: 'completed',
    overdue: 'overdue',
    blocked: 'paused',
    paused: 'paused'
  },
  alert: {
    P0: 'immediate',
    P1: 'this-week',
    P2: 'follow',
    P3: 'normal',
    immediate: 'immediate',
    'this-week': 'this-week',
    follow: 'follow',
    normal: 'normal'
  },
  document: {
    completed: 'complete',
    complete: 'complete',
    normal: 'complete',
    missing: 'missing',
    warning: 'attention',
    attention: 'attention',
    pending: 'pending-confirm',
    'pending-confirm': 'pending-confirm',
    stamping: 'stamping',
    archived: 'archived'
  },
  exportImpact: {
    'no-impact': 'no-impact',
    normal: 'no-impact',
    attention: 'attention',
    warning: 'attention',
    'possible-impact': 'possible-impact',
    danger: 'possible-impact',
    impacted: 'impacted',
    'pending-judgment': 'pending-judgment'
  }
};

function addUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

function safeText(value, fallback = '') {
  if (typeof value === 'string') return value.includes('[object Object]') ? fallback : value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function safeId(value) {
  const text = safeText(value);
  return text || null;
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function safeNonNegativeInteger(value) {
  return Math.max(0, Math.floor(safeNumber(value, 0)));
}

function safeBoolean(value) {
  return value === true;
}

function normalizeIsoTime(value, { sourceMode = 'api', fieldPath = '', diagnostics } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const text = safeText(value);
  if (!text) return null;

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(text)) {
    return text;
  }

  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) {
    return sourceMode === 'demo' ? `${text.replace(' ', 'T')}:00+08:00` : null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return sourceMode === 'demo' ? `${text}T00:00:00+08:00` : null;
  }

  if (diagnostics) addUnique(diagnostics.normalizationWarnings, fieldPath || 'invalid-time');
  return null;
}

function normalizeStatus(kind, value, fieldPath, diagnostics) {
  const raw = safeText(value);
  const normalized = STATUS_ALIASES[kind] && STATUS_ALIASES[kind][raw];
  if (normalized && STATUS_CODES[kind].includes(normalized)) return normalized;
  if (raw && diagnostics) addUnique(diagnostics.unknownStatusFields, fieldPath);
  return kind === 'exportImpact' ? 'pending-judgment' : 'unknown';
}

function normalizeDepartment(code, label) {
  return {
    departmentCode: safeId(code),
    departmentLabel: safeText(label, '待明确')
  };
}

function markMissing(diagnostics, fieldPath) {
  addUnique(diagnostics.missingFields, fieldPath);
}

function normalizeCountPair(totalValue, missingValue, fieldPath, diagnostics) {
  const totalCount = safeNonNegativeInteger(totalValue);
  const requestedMissing = safeNonNegativeInteger(missingValue);
  if (requestedMissing > totalCount) {
    addUnique(diagnostics.normalizationWarnings, `${fieldPath}.missingCount-clamped`);
  }
  return {
    totalCount,
    missingCount: Math.min(requestedMissing, totalCount)
  };
}

module.exports = {
  addUnique,
  markMissing,
  normalizeCountPair,
  normalizeDepartment,
  normalizeIsoTime,
  normalizeStatus,
  safeArray,
  safeBoolean,
  safeId,
  safeNonNegativeInteger,
  safeNumber,
  safeText
};
