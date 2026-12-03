const DECLARED_ID_KEYS = new Set([
  'scenarioId',
  'projectId',
  'tradePathId',
  'salesOrderId',
  'manualId',
  'materialBatchId',
  'externalProcessId',
  'returnBatchId',
  'productionBatchId',
  'qualityRecordId',
  'shipmentId',
  'documentPackageId',
  'documentItemId',
  'alertId',
  'labelCode',
  'scanEventId',
  'departmentCode',
  'nodeCode'
]);

function addError(errors, message) {
  if (!errors.includes(message)) {
    errors.push(message);
  }
}

function collectDeclaredIds(scenario) {
  const ids = new Set();

  function add(value) {
    if (typeof value === 'string' && value) {
      ids.add(value);
    }
  }

  add(scenario.scenarioId);
  add(scenario.project && scenario.project.projectId);
  (scenario.departments || []).forEach((item) => add(item.departmentCode));
  (scenario.tradePaths || []).forEach((path) => {
    add(path.tradePathId);
    (path.nodes || []).forEach((node) => add(node.nodeCode));
  });
  (scenario.alerts || []).forEach((item) => add(item.alertId));
  (scenario.documentPackages || []).forEach((item) => {
    add(item.documentPackageId);
    (item.items || []).forEach((entry) => add(entry.documentItemId));
  });
  add(scenario.manualSummary && scenario.manualSummary.manualId);

  Object.values((scenario && scenario.businessObjects) || {}).forEach((items) => {
    (items || []).forEach((item) => {
      Object.entries(item).forEach(([key, value]) => {
        if (DECLARED_ID_KEYS.has(key)) add(value);
      });
    });
  });

  return ids;
}

function findDuplicate(values) {
  const seen = new Set();
  return values.find((value) => seen.has(value) || !seen.add(value));
}

function inspectUnsafeValues(value, path, errors) {
  if (value === null) {
    addError(errors, `${path} must not be null`);
    return;
  }

  if (value === undefined) {
    addError(errors, `${path} must not be undefined`);
    return;
  }

  if (typeof value === 'string' && value.includes('[object Object]')) {
    addError(errors, `${path} must not contain [object Object]`);
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => inspectUnsafeValues(item, `${path}[${index}]`, errors));
    return;
  }

  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) => inspectUnsafeValues(item, `${path}.${key}`, errors));
  }
}

function validateScenario(scenario) {
  const errors = [];
  const paths = (scenario && scenario.tradePaths) || [];
  const departments = (scenario && scenario.departments) || [];
  const alerts = (scenario && scenario.alerts) || [];
  const packages = (scenario && scenario.documentPackages) || [];
  const allNodes = paths.flatMap((path) => path.nodes || []);
  const declaredIds = collectDeclaredIds(scenario || {});
  const pathIds = paths.map((path) => path.tradePathId);
  const nodeCodes = allNodes.map((node) => node.nodeCode);
  const alertIds = alerts.map((alert) => alert.alertId);
  const alertSourceKeys = alerts.map((alert) => `${alert.sourceType}:${alert.sourceId}`);
  const departmentCodes = new Set(departments.map((item) => item.departmentCode));
  const productCode = scenario && scenario.product && scenario.product.productCode;

  if (!scenario || typeof scenario !== 'object') {
    return { valid: false, errors: ['scenario must be an object'] };
  }

  if (!scenario.scenarioId || !scenario.scenarioId.startsWith('SIM-')) {
    addError(errors, 'scenarioId must start with SIM-');
  }
  if (!scenario.project || !scenario.project.projectId) addError(errors, 'projectId is required');
  if (!productCode) addError(errors, 'productCode is required');
  if (paths.length !== 2) addError(errors, 'scenario must contain exactly two trade paths');

  const duplicatePathId = findDuplicate(pathIds);
  if (duplicatePathId) addError(errors, `tradePathId must be unique: ${duplicatePathId}`);
  const duplicateNodeCode = findDuplicate(nodeCodes);
  if (duplicateNodeCode) addError(errors, `nodeCode must be unique: ${duplicateNodeCode}`);
  const duplicateAlertId = findDuplicate(alertIds);
  if (duplicateAlertId) addError(errors, `alertId must be unique: ${duplicateAlertId}`);
  const duplicateAlertSource = findDuplicate(alertSourceKeys);
  if (duplicateAlertSource) addError(errors, `alert source must be unique: ${duplicateAlertSource}`);

  paths.forEach((path) => {
    const codes = new Set((path.nodes || []).map((node) => node.nodeCode));
    if (path.productCode !== productCode) addError(errors, `${path.tradePathId} must reference productCode ${productCode}`);
    if (!codes.has(path.currentNodeCode)) addError(errors, `${path.tradePathId} currentNodeCode is invalid`);
    if (!codes.has(path.nextNodeCode)) addError(errors, `${path.tradePathId} nextNodeCode is invalid`);
    if (!departmentCodes.has(path.departmentCode)) addError(errors, `${path.tradePathId} departmentCode is invalid`);
    if ((path.nodes || []).length < 4 || (path.nodes || []).length > 6) {
      addError(errors, `${path.tradePathId} must contain 4 to 6 nodes`);
    }

    (path.nodes || []).forEach((node) => {
      if (!Number.isInteger(node.sortOrder) || node.sortOrder < 1) addError(errors, `${node.nodeCode} sortOrder is invalid`);
      if (!departmentCodes.has(node.departmentCode)) addError(errors, `${node.nodeCode} departmentCode is invalid`);
      if (!declaredIds.has(node.relatedObjectId)) addError(errors, `${node.nodeCode} relatedObjectId is invalid`);
    });
  });

  alerts.forEach((alert) => {
    if (alert.tradePathId && !pathIds.includes(alert.tradePathId)) addError(errors, `${alert.alertId} tradePathId is invalid`);
    if (!alert.tradePathId && alert.projectId !== scenario.project.projectId) {
      addError(errors, `${alert.alertId} must reference a valid path or project`);
    }
    if (!departmentCodes.has(alert.departmentCode)) addError(errors, `${alert.alertId} departmentCode is invalid`);
    if (!declaredIds.has(alert.sourceId)) addError(errors, `${alert.alertId} sourceId is invalid`);
  });

  packages.forEach((item) => {
    if (!pathIds.includes(item.tradePathId)) addError(errors, `${item.documentPackageId} tradePathId is invalid`);
    if (!departmentCodes.has(item.departmentCode)) addError(errors, `${item.documentPackageId} departmentCode is invalid`);
    if (item.totalCount !== (item.items || []).length) addError(errors, `${item.documentPackageId} totalCount is inconsistent`);
    const missingCount = (item.items || []).filter((entry) => !['complete', 'archived'].includes(entry.status)).length;
    if (item.missingCount !== missingCount) addError(errors, `${item.documentPackageId} missingCount is inconsistent`);
    (item.items || []).forEach((entry) => {
      if (!departmentCodes.has(entry.departmentCode)) addError(errors, `${entry.documentItemId} departmentCode is invalid`);
      if (!nodeCodes.includes(entry.relatedNodeCode)) addError(errors, `${entry.documentItemId} relatedNodeCode is invalid`);
      if (entry.alertId && !alertIds.includes(entry.alertId)) addError(errors, `${entry.documentItemId} alertId is invalid`);
    });
  });

  const manual = scenario.manualSummary || {};
  (manual.warningAlertIds || []).forEach((id) => {
    if (!alertIds.includes(id)) addError(errors, `manual warning alertId is invalid: ${id}`);
  });
  Object.entries(scenario.weeklySummary || {}).forEach(([key, values]) => {
    (values || []).forEach((id) => {
      const valid = key === 'completedNodeCodes' ? nodeCodes.includes(id) : alertIds.includes(id);
      if (!valid) addError(errors, `weeklySummary ${key} reference is invalid: ${id}`);
    });
  });

  const identityValues = [];
  function collectIdentityValues(value) {
    if (Array.isArray(value)) {
      value.forEach(collectIdentityValues);
      return;
    }
    if (!value || typeof value !== 'object') return;
    Object.entries(value).forEach(([key, item]) => {
      if (DECLARED_ID_KEYS.has(key) && typeof item === 'string' && item) identityValues.push([key, item]);
      collectIdentityValues(item);
    });
  }
  collectIdentityValues(scenario);
  identityValues.forEach(([key, value]) => {
    if (key !== 'productCode' && !value.startsWith('SIM-')) {
      addError(errors, `${key} must start with SIM-: ${value}`);
    }
  });

  if (!scenario.demoClock || !scenario.demoClock.scenarioDate || !scenario.demoClock.updatedAt) {
    addError(errors, 'fixed demoClock is required');
  }
  if (alerts.filter((item) => item.focusRank >= 1 && item.focusRank <= 3).length > 3) {
    addError(errors, 'today focus must not exceed 3 alerts');
  }

  inspectUnsafeValues(scenario, 'scenario', errors);

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  validateScenario
};
