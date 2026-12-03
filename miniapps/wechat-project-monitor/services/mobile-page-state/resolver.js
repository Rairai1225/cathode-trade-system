const { PAGE_STATE_TONES } = require('./constants');
const { getPageStateCopy, safeDisplayText } = require('./copy');
const { getPageRequirement } = require('./page-requirements');

const DEMO_DIAGNOSTIC_ALLOWLIST = {
  missingFields: [
    /^weekly\.period\.(?:startAt|endAt)$/
  ],
  unknownStatusFields: [
    /^progress\.paths\[\d+\]\.exportImpact$/,
    /^overview\.project\.exportImpact$/,
    /^overview\.metrics\[\d+\]\.status$/
  ]
};

const FIELD_LABELS = [
  [/path|tradePath/i, '路径信息'],
  [/department|owner/i, '责任信息'],
  [/document/i, '资料信息'],
  [/manual/i, '手册信息'],
  [/updatedAt|period|plannedAt|actualAt/i, '时间信息'],
  [/exportImpact/i, '出口影响'],
  [/status|level/i, '状态信息'],
  [/project|product/i, '项目信息']
];

function listResources(resources, names) {
  return names.map((name) => ({ name, value: resources && resources[name] })).filter((item) => item.value);
}

function isAllowedDemoDiagnostic(dataState, kind, fieldPath) {
  const meta = dataState && dataState.meta;
  if (!meta || meta.sourceSystem !== 'personal-demo' || meta.transportVersion !== 'demo-v1') return false;
  return (DEMO_DIAGNOSTIC_ALLOWLIST[kind] || []).some((pattern) => pattern.test(fieldPath));
}

function effectiveDiagnostics(resource) {
  const dataState = resource && resource.dataState;
  const meta = dataState && dataState.meta;
  const missingFields = ((meta && meta.missingFields) || [])
    .filter((fieldPath) => !isAllowedDemoDiagnostic(dataState, 'missingFields', fieldPath));
  const unknownStatusFields = ((meta && meta.diagnostics && meta.diagnostics.unknownStatusFields) || [])
    .filter((fieldPath) => !isAllowedDemoDiagnostic(dataState, 'unknownStatusFields', fieldPath));
  const normalizationWarnings = (meta && meta.diagnostics && meta.diagnostics.normalizationWarnings) || [];

  return { missingFields, unknownStatusFields, normalizationWarnings };
}

function missingFieldLabels(resources) {
  const paths = [];
  Object.values(resources || {}).forEach((resource) => {
    const diagnostics = effectiveDiagnostics(resource);
    paths.push(...diagnostics.missingFields, ...diagnostics.unknownStatusFields);
  });
  const labels = paths.map((fieldPath) => {
    const matched = FIELD_LABELS.find(([pattern]) => pattern.test(fieldPath));
    return matched ? matched[1] : '部分信息';
  });
  return [...new Set(labels)];
}

function resourceHasError(resource) {
  const dataState = resource && resource.dataState;
  return Boolean(dataState && dataState.errorMessage && !(dataState.fallbackToMock || (dataState.meta && dataState.meta.isFallback)));
}

function resourceHasFallback(resource) {
  const dataState = resource && resource.dataState;
  return Boolean(dataState && (dataState.fallbackToMock || (dataState.meta && dataState.meta.isFallback)));
}

function resourceIsPartial(resource) {
  const meta = resource && resource.dataState && resource.dataState.meta;
  const diagnostics = effectiveDiagnostics(resource);
  const rawDiagnosticCount = [
    ...((meta && meta.missingFields) || []),
    ...((meta && meta.diagnostics && meta.diagnostics.unknownStatusFields) || []),
    ...((meta && meta.diagnostics && meta.diagnostics.normalizationWarnings) || [])
  ].length;
  const effectiveDiagnosticCount = diagnostics.missingFields.length
    + diagnostics.unknownStatusFields.length
    + diagnostics.normalizationWarnings.length;

  if (effectiveDiagnosticCount > 0) return true;
  return Boolean(meta && meta.isPartial && rawDiagnosticCount === 0);
}

function buildState(pageKey, stateCode, options = {}) {
  const copy = getPageStateCopy(pageKey, stateCode);
  const showContent = stateCode === 'ready' || stateCode === 'partial' || (stateCode === 'fallback' && Boolean(options.hasUsableContent));
  return {
    stateCode,
    title: copy.title,
    description: copy.description,
    tone: PAGE_STATE_TONES[stateCode] || 'neutral',
    showNotice: ['partial', 'fallback'].includes(stateCode),
    showContent,
    showEmptyState: !showContent && stateCode !== 'ready',
    isRetryable: stateCode === 'error',
    missingFieldLabels: options.missingFieldLabels || [],
    sourceLabel: safeDisplayText(options.sourceLabel, '')
  };
}

function resolveMobilePageDataState({ pageKey, resources = {}, isLoading = false, context = {} } = {}) {
  const requirement = getPageRequirement(pageKey);
  if (!requirement) return buildState(pageKey || 'unknown', 'error');
  if (isLoading) return buildState(pageKey, 'loading');

  const requiredResources = listResources(resources, requirement.required);
  const allResources = listResources(resources, [...requirement.required, ...requirement.optional]);
  const hasUsableContent = Boolean(context.hasUsableContent);
  const sourceLabel = (allResources.find((item) => item.value.dataState && item.value.dataState.sourceLabel) || {}).value;
  const requiredError = requiredResources.some((item) => resourceHasError(item.value));
  const hasFallback = allResources.some((item) => resourceHasFallback(item.value));
  const hasPartial = allResources.some((item) => resourceIsPartial(item.value)) || Boolean(context.forcePartial);
  const labels = missingFieldLabels(resources);

  if (requiredError && !hasUsableContent) {
    return buildState(pageKey, 'error', { sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  if (hasFallback) {
    return buildState(pageKey, 'fallback', { hasUsableContent, sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  if (hasUsableContent && (hasPartial || requiredError)) {
    return buildState(pageKey, 'partial', { missingFieldLabels: labels, sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  if (!hasUsableContent && (hasPartial || context.pendingSync || requiredResources.length < requirement.required.length)) {
    return buildState(pageKey, 'pending-sync', { missingFieldLabels: labels, sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  if (!hasUsableContent && (context.explicitEmpty || context.notFound)) {
    return buildState(pageKey, 'empty', { sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  if (!hasUsableContent) {
    return buildState(pageKey, 'pending-sync', { sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
  }
  return buildState(pageKey, 'ready', { sourceLabel: sourceLabel && sourceLabel.dataState.sourceLabel });
}

function createLoadingPageState(pageKey) {
  return resolveMobilePageDataState({ pageKey, isLoading: true });
}

module.exports = {
  DEMO_DIAGNOSTIC_ALLOWLIST,
  createLoadingPageState,
  effectiveDiagnostics,
  resolveMobilePageDataState
};
