const { addUnique, markMissing, safeText } = require('./normalizers');

const SOURCE_MAIN_COLLECTIONS = {
  overview: {
    paths: ['tradePaths'],
    focus: ['todayFocus', 'todayAlerts']
  },
  progress: {
    paths: ['tradePaths'],
    unassignedNodes: ['nodes']
  },
  risks: {
    items: ['risks']
  },
  todos: {
    items: ['todos']
  },
  'weekly-summary': {
    demoItems: ['completedItems', 'newRisks', 'nextWeekFocus', 'coordinationNeeds'],
    apiItems: ['completedItems', 'inProgressItems', 'newRisks', 'nextWeekFocus', 'coordinationNeeds']
  },
  'manual-balance': {
    identity: ['manualId'],
    materialBalance: ['bondedMaterialBalance', 'materialBalanceSummary'],
    finishedGoodsBalance: ['finishedGoodsBalance', 'finishedGoodsBalanceSummary']
  },
  'documents-summary': {
    categories: ['categorySummary'],
    items: ['missingItems'],
    totals: ['totalRequired', 'completed', 'missing']
  }
};

function hasOwn(source, fieldName) {
  return Boolean(source) && Object.prototype.hasOwnProperty.call(source, fieldName);
}

function inspectArrayGroup(source, fieldNames, diagnostics, fieldPath) {
  const presentValues = fieldNames
    .filter((fieldName) => hasOwn(source, fieldName))
    .map((fieldName) => ({ fieldName, value: source[fieldName] }));
  const validEntry = presentValues.find((entry) => Array.isArray(entry.value));

  if (validEntry) {
    return {
      present: true,
      valid: true,
      explicitEmpty: validEntry.value.length === 0,
      fieldName: validEntry.fieldName,
      value: validEntry.value
    };
  }

  markMissing(diagnostics, fieldPath);
  if (presentValues.length > 0) {
    addUnique(diagnostics.normalizationWarnings, `${fieldPath}.invalid-source-type`);
  }
  return {
    present: presentValues.length > 0,
    valid: false,
    explicitEmpty: false,
    fieldName: null,
    value: []
  };
}

function inspectRequiredArrays(source, fieldNames, diagnostics, fieldPath) {
  fieldNames.forEach((fieldName) => {
    if (hasOwn(source, fieldName) && Array.isArray(source[fieldName])) return;
    markMissing(diagnostics, `${fieldPath}.${fieldName}`);
    if (hasOwn(source, fieldName)) {
      addUnique(diagnostics.normalizationWarnings, `${fieldPath}.${fieldName}.invalid-source-type`);
    }
  });
}

function inspectObjectGroup(source, fieldNames, diagnostics, fieldPath) {
  const presentValues = fieldNames
    .filter((fieldName) => hasOwn(source, fieldName))
    .map((fieldName) => source[fieldName]);
  const hasValidObject = presentValues.some((value) => value && typeof value === 'object' && !Array.isArray(value));

  if (hasValidObject) return;
  markMissing(diagnostics, fieldPath);
  if (presentValues.length > 0) {
    addUnique(diagnostics.normalizationWarnings, `${fieldPath}.invalid-source-type`);
  }
}

function inspectIdentity(source, fieldNames, diagnostics, fieldPath) {
  const hasIdentity = fieldNames.some((fieldName) => hasOwn(source, fieldName) && safeText(source[fieldName]));
  if (!hasIdentity) markMissing(diagnostics, fieldPath);
}

function inspectDocumentCounts(source, fieldNames, diagnostics, fieldPath) {
  fieldNames.forEach((fieldName) => {
    const raw = source[fieldName];
    const count = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw) : raw;
    if (!Number.isSafeInteger(count) || count < 0) {
      markMissing(diagnostics, `${fieldPath}.${fieldName}`);
    }
  });
}

function auditSourcePresence({ resourceKey, data, sourceMode, diagnostics }) {
  const rules = SOURCE_MAIN_COLLECTIONS[resourceKey];
  if (!rules) return;

  if (resourceKey === 'overview') {
    inspectArrayGroup(data, rules.paths, diagnostics, 'overview.tradePaths');
    inspectArrayGroup(data, rules.focus, diagnostics, 'overview.todayFocus');
    return;
  }

  if (resourceKey === 'progress') {
    const paths = inspectArrayGroup(data, rules.paths, diagnostics, 'progress.paths');
    if (!paths.valid) inspectArrayGroup(data, rules.unassignedNodes, diagnostics, 'progress.nodes');
    return;
  }

  if (resourceKey === 'risks') {
    inspectArrayGroup(data, rules.items, diagnostics, 'risks.alerts');
    return;
  }

  if (resourceKey === 'todos') {
    inspectArrayGroup(data, rules.items, diagnostics, 'todos.items');
    return;
  }

  if (resourceKey === 'weekly-summary') {
    inspectRequiredArrays(
      data,
      sourceMode === 'demo' ? rules.demoItems : rules.apiItems,
      diagnostics,
      'weekly.items'
    );
    return;
  }

  if (resourceKey === 'manual-balance') {
    inspectIdentity(data, rules.identity, diagnostics, 'manual.manualId');
    inspectObjectGroup(data, rules.materialBalance, diagnostics, 'manual.materialBalanceSummary');
    inspectObjectGroup(data, rules.finishedGoodsBalance, diagnostics, 'manual.finishedGoodsBalanceSummary');
    return;
  }

  if (resourceKey === 'documents-summary') {
    if (sourceMode === 'demo') {
      inspectArrayGroup(data, rules.categories, diagnostics, 'documents.categories');
    }
    inspectArrayGroup(data, rules.items, diagnostics, 'documents.items');
    inspectDocumentCounts(data, rules.totals, diagnostics, 'documents.summary');
  }
}

module.exports = {
  SOURCE_MAIN_COLLECTIONS,
  auditSourcePresence,
  hasOwn,
  inspectArrayGroup
};
