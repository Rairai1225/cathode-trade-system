const { PAGE_STATE_CODES, PAGE_STATE_PRIORITY, PAGE_STATE_TONES } = require('./constants');
const {
  getPageStateCopy,
  isUnknownDisplayValue,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  safeUpdatedAt,
  toneForUnknown
} = require('./copy');
const { createLoadingPageState, resolveMobilePageDataState } = require('./resolver');

module.exports = {
  PAGE_STATE_CODES,
  PAGE_STATE_PRIORITY,
  PAGE_STATE_TONES,
  createLoadingPageState,
  getPageStateCopy,
  isUnknownDisplayValue,
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  safeUpdatedAt,
  toneForUnknown
};
