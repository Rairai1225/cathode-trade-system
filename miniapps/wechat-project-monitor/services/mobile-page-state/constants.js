const PAGE_STATE_CODES = [
  'loading',
  'ready',
  'partial',
  'empty',
  'pending-sync',
  'error',
  'fallback'
];

const PAGE_STATE_PRIORITY = [
  'loading',
  'error',
  'fallback',
  'partial',
  'pending-sync',
  'empty',
  'ready'
];

const PAGE_STATE_TONES = {
  loading: 'neutral',
  ready: 'neutral',
  partial: 'attention',
  empty: 'neutral',
  'pending-sync': 'neutral',
  error: 'error',
  fallback: 'attention'
};

module.exports = {
  PAGE_STATE_CODES,
  PAGE_STATE_PRIORITY,
  PAGE_STATE_TONES
};
