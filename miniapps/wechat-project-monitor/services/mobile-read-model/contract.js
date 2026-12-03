const { READ_MODEL_VERSION } = require('./constants');

function createDiagnostics() {
  return {
    missingFields: [],
    unknownStatusFields: [],
    normalizationWarnings: []
  };
}

function createMeta({
  resourceKey,
  sourceMode,
  transportVersion,
  sourceUpdatedAt = null,
  aggregatedAt = null,
  isFallback = false,
  diagnostics = createDiagnostics()
}) {
  return {
    readModelVersion: READ_MODEL_VERSION,
    resourceKey,
    sourceMode,
    sourceSystem: sourceMode === 'demo' ? 'personal-demo' : 'mobile-api',
    transportVersion,
    sourceUpdatedAt,
    aggregatedAt,
    isFallback: Boolean(isFallback),
    isPartial: diagnostics.missingFields.length > 0 || diagnostics.unknownStatusFields.length > 0,
    missingFields: [...diagnostics.missingFields],
    diagnostics: {
      unknownStatusFields: [...diagnostics.unknownStatusFields],
      normalizationWarnings: [...diagnostics.normalizationWarnings]
    }
  };
}

function createSuccessResponse(data, options) {
  return {
    success: true,
    data,
    meta: createMeta(options),
    error: null
  };
}

function createFailureResponse({ resourceKey, sourceMode, transportVersion, code, message, isFallback = false }) {
  return {
    success: false,
    data: null,
    meta: createMeta({
      resourceKey,
      sourceMode,
      transportVersion,
      isFallback,
      diagnostics: createDiagnostics()
    }),
    error: {
      code: code || 'normalization_failed',
      message: message || '移动端只读数据暂时不可用。'
    }
  };
}

module.exports = {
  createDiagnostics,
  createFailureResponse,
  createMeta,
  createSuccessResponse
};
