const { READ_MODEL_VERSION, RESOURCE_KEYS, SOURCE_MODES, TRANSPORT_VERSIONS } = require('./constants');
const { createDiagnostics, createFailureResponse, createSuccessResponse } = require('./contract');
const { normalizeIsoTime } = require('./normalizers');
const { mapSourceResource } = require('./source-mappers');
const { validateMobileReadModel } = require('./validator');
const { projectMobileResourceForPages } = require('./compatibility-projector');

const MAPPER_REGISTRY = {
  'demo:demo-v1': mapSourceResource,
  'api:current-mobile-api': mapSourceResource
};

function normalizeMobileResource({
  resourceKey,
  rawResponse,
  sourceMode,
  transportVersion,
  isFallback = false
}) {
  const mode = SOURCE_MODES[sourceMode] || sourceMode;
  const version = transportVersion || TRANSPORT_VERSIONS[mode];
  if (!RESOURCE_KEYS.includes(resourceKey)) {
    return createFailureResponse({
      resourceKey,
      sourceMode: mode || 'demo',
      transportVersion: version || 'unknown',
      code: 'unsupported_resource',
      message: '不支持的移动端只读资源。'
    });
  }

  if (!rawResponse || rawResponse.success !== true || !rawResponse.data || typeof rawResponse.data !== 'object') {
    return createFailureResponse({
      resourceKey,
      sourceMode: mode,
      transportVersion: version,
      code: rawResponse && rawResponse.error && rawResponse.error.code,
      message: rawResponse && rawResponse.error && rawResponse.error.message,
      isFallback
    });
  }

  const mapper = MAPPER_REGISTRY[`${mode}:${version}`];
  if (!mapper) {
    return createFailureResponse({
      resourceKey,
      sourceMode: mode,
      transportVersion: version,
      code: 'unsupported_transport',
      message: '当前数据传输版本尚未配置移动端映射。'
    });
  }

  const diagnostics = createDiagnostics();
  const data = mapper({ resourceKey, data: rawResponse.data, sourceMode: mode, diagnostics });
  const sourceUpdatedAt = normalizeIsoTime(rawResponse.data.updatedAt, {
    sourceMode: mode,
    fieldPath: `${resourceKey}.updatedAt`,
    diagnostics
  });
  const aggregatedAt = normalizeIsoTime(rawResponse.meta && rawResponse.meta.generatedAt, {
    sourceMode: mode,
    fieldPath: `${resourceKey}.meta.generatedAt`,
    diagnostics
  });
  const result = createSuccessResponse(data, {
    resourceKey,
    sourceMode: mode,
    transportVersion: version,
    sourceUpdatedAt,
    aggregatedAt,
    isFallback,
    diagnostics
  });
  const validation = validateMobileReadModel(result);
  if (!validation.valid) {
    return createFailureResponse({
      resourceKey,
      sourceMode: mode,
      transportVersion: version,
      code: 'invalid_read_model',
      message: '移动端只读数据未通过安全校验。',
      isFallback
    });
  }
  return result;
}

module.exports = {
  MAPPER_REGISTRY,
  READ_MODEL_VERSION,
  RESOURCE_KEYS,
  normalizeMobileResource,
  projectMobileResourceForPages,
  validateMobileReadModel
};
