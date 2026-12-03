const { READ_MODEL_VERSION, RESOURCE_KEYS, STATUS_CODES } = require('./constants');

function inspectValue(value, path, errors, stack) {
  if (value === undefined) {
    errors.push(`${path} must not be undefined`);
    return;
  }
  if (typeof value === 'number' && Number.isNaN(value)) {
    errors.push(`${path} must not be NaN`);
    return;
  }
  if (typeof value === 'string' && value.includes('[object Object]')) {
    errors.push(`${path} must not contain [object Object]`);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (stack.has(value)) {
    errors.push(`${path} contains a circular reference`);
    return;
  }
  stack.add(value);
  if (Array.isArray(value)) {
    value.forEach((item, index) => inspectValue(item, `${path}[${index}]`, errors, stack));
  } else {
    Object.entries(value).forEach(([key, item]) => inspectValue(item, `${path}.${key}`, errors, stack));
  }
  stack.delete(value);
}

function validIsoOrNull(value) {
  return value === null || (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  );
}

function validateTimes(value, path, errors, stack) {
  if (!value || typeof value !== 'object' || stack.has(value)) return;
  stack.add(value);
  Object.entries(value).forEach(([key, item]) => {
    const itemPath = `${path}.${key}`;
    if (/(At|updatedAt|dueAt)$/.test(key) && !validIsoOrNull(item)) {
      errors.push(`${itemPath} must be ISO 8601 or null`);
    } else if (item && typeof item === 'object') {
      validateTimes(item, itemPath, errors, stack);
    }
  });
  stack.delete(value);
}

function validateStatusCodes(value, path, errors, stack) {
  if (!value || typeof value !== 'object' || stack.has(value)) return;
  stack.add(value);
  Object.entries(value).forEach(([key, item]) => {
    const itemPath = `${path}.${key}`;
    if (key === 'levelCode' && !STATUS_CODES.alert.includes(item)) errors.push(`${itemPath} is invalid`);
    if (key === 'exportImpactCode' && !STATUS_CODES.exportImpact.includes(item)) errors.push(`${itemPath} is invalid`);
    if (key === 'statusCode') {
      const all = [...new Set(Object.values(STATUS_CODES).flat())];
      if (!all.includes(item)) errors.push(`${itemPath} is invalid`);
    }
    if (item && typeof item === 'object') validateStatusCodes(item, itemPath, errors, stack);
  });
  stack.delete(value);
}

function validateUnique(items, key, path, errors) {
  const values = items.map((item) => item && item[key]).filter(Boolean);
  if (new Set(values).size !== values.length) errors.push(`${path} must contain unique ${key}`);
}

function validateStatus(value, allowed, path, errors) {
  if (!allowed.includes(value)) errors.push(`${path} is invalid`);
}

function validateNode(node, path, errors) {
  if (!node || typeof node !== 'object') {
    errors.push(`${path} must be an object`);
    return;
  }
  if (typeof node.sortOrder !== 'number' || !Number.isFinite(node.sortOrder)) {
    errors.push(`${path}.sortOrder must be a number`);
  }
  validateStatus(node.statusCode, STATUS_CODES.node, `${path}.statusCode`, errors);
}

function validatePath(path, pathName, errors) {
  if (!Array.isArray(path.nodes)) {
    errors.push(`${pathName}.nodes must be an array`);
    return;
  }
  validateStatus(path.statusCode, STATUS_CODES.path, `${pathName}.statusCode`, errors);
  validateStatus(path.exportImpactCode, STATUS_CODES.exportImpact, `${pathName}.exportImpactCode`, errors);
  validateUnique(path.nodes, 'nodeCode', `${pathName}.nodes`, errors);
  path.nodes.forEach((node, index) => validateNode(node, `${pathName}.nodes[${index}]`, errors));
  const nodeCodes = new Set(path.nodes.map((node) => node && node.nodeCode).filter(Boolean));
  ['currentNode', 'nextNode'].forEach((key) => {
    const nodeCode = path[key] && path[key].nodeCode;
    if (nodeCode && !nodeCodes.has(nodeCode)) errors.push(`${pathName}.${key}.nodeCode must reference path nodes`);
  });
}

function validateAlert(item, path, errors) {
  validateStatus(item.statusCode, STATUS_CODES.node, `${path}.statusCode`, errors);
  validateStatus(item.levelCode, STATUS_CODES.alert, `${path}.levelCode`, errors);
  if (!item.source || !item.source.sourceType || !item.source.sourceId) {
    errors.push(`${path}.source is invalid`);
  }
}

function validateDocumentItem(item, path, errors) {
  validateStatus(item.statusCode, STATUS_CODES.document, `${path}.statusCode`, errors);
}

function validateResource(resourceKey, data, errors) {
  if (!data || typeof data !== 'object') {
    errors.push('data must be an object');
    return;
  }

  if (resourceKey === 'overview') {
    if (!Array.isArray(data.tradePaths)) errors.push('overview.tradePaths must be an array');
    if (!Array.isArray(data.todayFocus)) errors.push('overview.todayFocus must be an array');
    validateUnique(data.tradePaths || [], 'tradePathId', 'overview.tradePaths', errors);
    validateStatus(data.project && data.project.statusCode, STATUS_CODES.project, 'overview.project.statusCode', errors);
    validateStatus(data.project && data.project.exportImpactCode, STATUS_CODES.exportImpact, 'overview.project.exportImpactCode', errors);
    (data.tradePaths || []).forEach((item, index) => validatePath(item, `overview.tradePaths[${index}]`, errors));
    (data.todayFocus || []).forEach((item, index) => validateAlert(item, `overview.todayFocus[${index}]`, errors));
    if ((data.todayFocus || []).length > 3) errors.push('overview.todayFocus must not exceed 3');
  }

  if (resourceKey === 'progress') {
    if (!Array.isArray(data.paths)) errors.push('progress.paths must be an array');
    if (!Array.isArray(data.unassignedNodes)) errors.push('progress.unassignedNodes must be an array');
    validateUnique(data.paths || [], 'tradePathId', 'progress.paths', errors);
    validateStatus(data.statusCode, STATUS_CODES.project, 'progress.statusCode', errors);
    (data.paths || []).forEach((item, index) => validatePath(item, `progress.paths[${index}]`, errors));
    (data.unassignedNodes || []).forEach((item, index) => validateNode(item, `progress.unassignedNodes[${index}]`, errors));
  }

  if (resourceKey === 'risks' || resourceKey === 'todos') {
    const items = resourceKey === 'risks' ? data.alerts : data.items;
    if (!Array.isArray(items)) errors.push(`${resourceKey}.items must be an array`);
    validateUnique(items || [], 'alertId', `${resourceKey}.items`, errors);
    validateStatus(data.statusCode, STATUS_CODES.project, `${resourceKey}.statusCode`, errors);
    (items || []).forEach((item, index) => validateAlert(item, `${resourceKey}.items[${index}]`, errors));
  }

  if (resourceKey === 'weekly-summary') {
    ['completedItems', 'inProgressItems', 'newRisks', 'nextWeekFocus', 'coordinationItems', 'alertIds'].forEach((key) => {
      if (!Array.isArray(data[key])) errors.push(`weekly.${key} must be an array`);
    });
  }

  if (resourceKey === 'manual-balance') {
    if (!Array.isArray(data.warningAlertIds)) errors.push('manual.warningAlertIds must be an array');
    if (!Array.isArray(data.warningAlerts)) errors.push('manual.warningAlerts must be an array');
    validateStatus(data.statusCode, STATUS_CODES.project, 'manual.statusCode', errors);
    (data.warningAlerts || []).forEach((item, index) => validateAlert(item, `manual.warningAlerts[${index}]`, errors));
  }

  if (resourceKey === 'documents-summary') {
    if (!Array.isArray(data.packages)) errors.push('documents.packages must be an array');
    if (!Array.isArray(data.unassignedItems)) errors.push('documents.unassignedItems must be an array');
    if (data.summary && data.summary.missingCount > data.summary.totalCount) {
      errors.push('documents.summary.missingCount must not exceed totalCount');
    }
    validateStatus(data.summary && data.summary.statusCode, STATUS_CODES.document, 'documents.summary.statusCode', errors);
    (data.packages || []).forEach((item, index) => {
      if (item.missingCount > item.totalCount) errors.push(`documents.packages[${index}].missingCount must not exceed totalCount`);
      if (!Array.isArray(item.items)) errors.push(`documents.packages[${index}].items must be an array`);
      validateStatus(item.statusCode, STATUS_CODES.document, `documents.packages[${index}].statusCode`, errors);
      (item.items || []).forEach((entry, itemIndex) => validateDocumentItem(entry, `documents.packages[${index}].items[${itemIndex}]`, errors));
    });
    (data.unassignedItems || []).forEach((item, index) => validateDocumentItem(item, `documents.unassignedItems[${index}]`, errors));
  }
}

function validateMobileReadModel(response) {
  const errors = [];
  if (!response || typeof response !== 'object') return { valid: false, errors: ['response must be an object'] };
  if (!response.meta || response.meta.readModelVersion !== READ_MODEL_VERSION) errors.push('readModelVersion is invalid');
  if (!response.meta || !RESOURCE_KEYS.includes(response.meta.resourceKey)) errors.push('resourceKey is invalid');
  if (response.success) validateResource(response.meta && response.meta.resourceKey, response.data, errors);
  inspectValue(response, 'response', errors, new WeakSet());
  validateTimes(response, 'response', errors, new WeakSet());
  validateStatusCodes(response, 'response', errors, new WeakSet());
  return { valid: errors.length === 0, errors };
}

module.exports = {
  validateMobileReadModel
};
