const READ_MODEL_VERSION = 'mobile-read-model-v1';

const RESOURCE_KEYS = [
  'overview',
  'progress',
  'risks',
  'todos',
  'weekly-summary',
  'manual-balance',
  'documents-summary'
];

const SOURCE_MODES = {
  demo: 'demo',
  api: 'api'
};

const TRANSPORT_VERSIONS = {
  demo: 'demo-v1',
  api: 'current-mobile-api'
};

const STATUS_CODES = {
  project: ['normal', 'attention', 'paused', 'high-risk', 'completed', 'unknown'],
  path: ['not-started', 'in-progress', 'attention', 'overdue', 'paused', 'completed', 'unknown'],
  node: ['pending', 'in-progress', 'pending-confirm', 'completed', 'overdue', 'paused', 'unknown'],
  alert: ['immediate', 'this-week', 'follow', 'normal', 'unknown'],
  document: ['complete', 'missing', 'pending-confirm', 'stamping', 'archived', 'attention', 'unknown'],
  exportImpact: ['no-impact', 'attention', 'possible-impact', 'impacted', 'pending-judgment', 'unknown']
};

const DOCUMENT_TYPES = ['export', 'manual', 'quality', 'archive'];

module.exports = {
  DOCUMENT_TYPES,
  READ_MODEL_VERSION,
  RESOURCE_KEYS,
  SOURCE_MODES,
  STATUS_CODES,
  TRANSPORT_VERSIONS
};
