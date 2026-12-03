const demoScenario = require('../../mocks/demo-scenarios/demo-trade-paths');
const { DOCUMENT_TYPES } = require('./constants');
const { SOURCE_MAIN_COLLECTIONS, auditSourcePresence } = require('./source-presence');
const {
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
} = require('./normalizers');

function field(path, index, name) {
  return index === undefined ? `${path}.${name}` : `${path}[${index}].${name}`;
}

function normalizeNode(node = {}, index, sourceMode, diagnostics, pathName = '') {
  const base = `progress.nodes[${index}]`;
  const nodeCode = safeId(node.nodeCode || node.id);
  if (!nodeCode) markMissing(diagnostics, `${base}.nodeCode`);

  return {
    nodeCode,
    nodeName: safeText(node.nodeName || node.name),
    sortOrder: safeNonNegativeInteger(node.sortOrder || index + 1),
    statusCode: normalizeStatus('node', node.status, `${base}.status`, diagnostics),
    plannedAt: normalizeIsoTime(node.plannedAt || node.dueDate, { sourceMode, fieldPath: `${base}.plannedAt`, diagnostics }),
    actualAt: normalizeIsoTime(node.actualAt, { sourceMode, fieldPath: `${base}.actualAt`, diagnostics }),
    isCurrent: safeBoolean(node.isCurrent),
    isOverdue: safeBoolean(node.isOverdue) || safeText(node.status) === 'overdue',
    department: normalizeDepartment(node.department || node.departmentCode, node.departmentLabel),
    suggestion: safeText(node.suggestedAction || node.summary),
    summary: safeText(node.summary),
    relatedObject: {
      objectType: safeId(node.relatedObjectType),
      objectId: safeId(node.relatedObjectId)
    },
    pathName: safeText(node.pathName, pathName),
    updatedAt: normalizeIsoTime(node.updatedAt, { sourceMode, fieldPath: `${base}.updatedAt`, diagnostics })
  };
}

function normalizePath(path = {}, index, sourceMode, diagnostics) {
  const base = `progress.paths[${index}]`;
  const nodes = safeArray(path.nodes)
    .map((node, nodeIndex) => normalizeNode(node, nodeIndex, sourceMode, diagnostics, path.name))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const tradePathId = safeId(path.tradePathId || path.id);
  if (!tradePathId) markMissing(diagnostics, `${base}.tradePathId`);

  return {
    tradePathId,
    pathTypeCode: safeText(path.pathType, 'unknown'),
    pathName: safeText(path.name),
    counterpartName: safeText(path.counterpart || path.buyer || path.receiver),
    productCode: safeText(path.productCode || path.product),
    statusCode: normalizeStatus('path', path.status, `${base}.status`, diagnostics),
    riskLevelCode: safeText(path.riskLevel) === '高' || safeText(path.status) === 'danger' ? 'high' : 'medium',
    currentNode: {
      nodeCode: safeId(path.currentNodeCode),
      nodeName: safeText(path.currentNode)
    },
    nextNode: {
      nodeCode: safeId(path.nextNodeCode),
      nodeName: safeText(path.nextNode)
    },
    exportImpactCode: normalizeStatus('exportImpact', path.exportImpact, `${base}.exportImpact`, diagnostics),
    weeklyAction: safeText(path.weeklyAction),
    department: normalizeDepartment(path.department || path.departmentCode, path.departmentLabel),
    primaryAlert: {
      alertId: safeId(path.alertId),
      categoryCode: alertCategory(path, 'progress'),
      sourceType: safeId(path.sourceType),
      sourceId: safeId(path.sourceId)
    },
    nodes,
    updatedAt: normalizeIsoTime(path.updatedAt, { sourceMode, fieldPath: `${base}.updatedAt`, diagnostics })
  };
}

function alertCategory(item, fallback) {
  const value = safeText(item.primaryType || item.type, fallback || 'unknown');
  return ['risk', 'todo', 'documents', 'manual', 'progress', 'coordination'].includes(value) ? value : fallback || 'unknown';
}

function normalizeAlert(item = {}, index, sourceMode, diagnostics, fallbackCategory) {
  const base = `alerts[${index}]`;
  const alertId = safeId(item.alertId || item.id);
  const sourceType = safeId(item.sourceType || item.todoType || fallbackCategory);
  const sourceId = safeId(item.sourceId || item.sourceKey || item.id);
  if (!alertId) markMissing(diagnostics, `${base}.alertId`);
  if (!sourceType) markMissing(diagnostics, `${base}.source.sourceType`);
  if (!sourceId) markMissing(diagnostics, `${base}.source.sourceId`);

  return {
    alertId,
    categoryCode: alertCategory(item, fallbackCategory),
    source: { sourceType, sourceId },
    tradePathId: safeId(item.tradePathId || item.pathId),
    pathName: safeText(item.pathName),
    projectId: safeId(item.projectId),
    title: safeText(item.title),
    statusCode: normalizeStatus('node', item.status, `${base}.status`, diagnostics),
    levelCode: normalizeStatus('alert', item.level || item.severity, `${base}.level`, diagnostics),
    department: normalizeDepartment(item.department || item.departmentCode, item.departmentLabel),
    owner: safeText(item.owner),
    ownerRole: safeText(item.ownerRole),
    isOverdue: safeBoolean(item.isOverdue) || safeText(item.status) === 'overdue',
    isDueThisWeek: safeBoolean(item.isDueThisWeek),
    dueAt: normalizeIsoTime(item.dueDate, { sourceMode, fieldPath: `${base}.dueAt`, diagnostics }),
    summary: safeText(item.summary),
    impact: safeText(item.impact),
    suggestion: safeText(item.suggestedAction || item.suggestion),
    relatedNode: {
      nodeCode: safeId(item.relatedNode || item.nodeCode),
      nodeName: safeText(item.relatedNodeLabel || item.nodeName)
    },
    manualId: safeId(item.manualId),
    displayManualNo: safeText(item.manualNo),
    sourceLabel: safeText(item.sourceLabel || item.todoTypeLabel),
    sortOrder: safeNonNegativeInteger(item.sortOrder || index + 1),
    updatedAt: normalizeIsoTime(item.updatedAt, { sourceMode, fieldPath: `${base}.updatedAt`, diagnostics })
  };
}

function dedupeAlerts(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item.alertId || `${item.source.sourceType || 'unknown'}:${item.source.sourceId || item.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeMetric(item = {}, index, sourceMode, diagnostics) {
  return {
    metricId: safeId(item.id) || `metric-${index + 1}`,
    title: safeText(item.title),
    value: safeNumber(item.value === undefined ? item.quantity : item.value, 0),
    unit: safeText(item.unit),
    statusCode: normalizeStatus('project', item.status, `overview.metrics[${index}].status`, diagnostics),
    summary: safeText(item.summary),
    updatedAt: normalizeIsoTime(item.updatedAt, { sourceMode, fieldPath: `overview.metrics[${index}].updatedAt`, diagnostics })
  };
}

function normalizeSummaryValue(value, sourceMode, diagnostics, fieldPath) {
  if (Array.isArray(value)) {
    return value.map((item, index) => normalizeSummaryValue(item, sourceMode, diagnostics, `${fieldPath}[${index}]`));
  }
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (/(At|updatedAt)$/.test(key)) {
      return [key, normalizeIsoTime(item, { sourceMode, fieldPath: `${fieldPath}.${key}`, diagnostics })];
    }
    return [key, normalizeSummaryValue(item, sourceMode, diagnostics, `${fieldPath}.${key}`)];
  }));
}

function normalizeOverview(data, sourceMode, diagnostics) {
  const paths = safeArray(data.tradePaths).map((item, index) => normalizePath(item, index, sourceMode, diagnostics));
  const focusSource = safeArray(data.todayFocus).length ? data.todayFocus : safeArray(data.todayAlerts);
  const todayFocus = dedupeAlerts(focusSource.map((item, index) => normalizeAlert(item, index, sourceMode, diagnostics, 'risk'))).slice(0, 3);
  const projectId = safeId(data.projectId);
  const productCode = safeText(data.productCode || (paths[0] && paths[0].productCode));
  if (!projectId) markMissing(diagnostics, 'overview.project.projectId');
  if (!productCode) markMissing(diagnostics, 'overview.product.productCode');

  return {
    project: {
      projectId,
      projectName: safeText(data.projectName, sourceMode === 'demo' ? '进料加工项目' : ''),
      statusCode: normalizeStatus('project', data.overallStatus || data.projectStatus, 'overview.project.status', diagnostics),
      exportImpactCode: normalizeStatus('exportImpact', data.exportImpact, 'overview.project.exportImpact', diagnostics),
      summary: safeText(data.leadershipProjectSummary || data.projectSummary),
      updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'overview.project.updatedAt', diagnostics })
    },
    product: {
      productCode,
      productName: safeText(data.productName || productCode)
    },
    tradePaths: paths,
    todayFocus,
    metrics: safeArray(data.keyMetrics).map((item, index) => normalizeMetric(item, index, sourceMode, diagnostics)),
    summaries: {
      risk: normalizeSummaryValue(data.riskSummary || {}, sourceMode, diagnostics, 'overview.summaries.risk'),
      todo: normalizeSummaryValue(data.todoSummary || {}, sourceMode, diagnostics, 'overview.summaries.todo'),
      manual: normalizeSummaryValue(data.manualBalanceSummary || {}, sourceMode, diagnostics, 'overview.summaries.manual'),
      progress: normalizeSummaryValue(
        Array.isArray(data.progressSummary) ? { items: data.progressSummary } : data.progressSummary || {},
        sourceMode,
        diagnostics,
        'overview.summaries.progress'
      ),
      weekly: normalizeSummaryValue(data.weeklySummary || {}, sourceMode, diagnostics, 'overview.summaries.weekly'),
      documents: normalizeSummaryValue(data.documentSummary || {}, sourceMode, diagnostics, 'overview.summaries.documents')
    },
    coordinationAlerts: dedupeAlerts(safeArray(data.coordinationItems).map((item, index) => normalizeAlert(item, index, sourceMode, diagnostics, 'coordination'))),
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'overview.updatedAt', diagnostics })
  };
}

function normalizeProgress(data, sourceMode, diagnostics) {
  const paths = safeArray(data.tradePaths).map((item, index) => normalizePath(item, index, sourceMode, diagnostics));
  const rawNodes = safeArray(data.nodes);
  const unassignedNodes = paths.length
    ? []
    : rawNodes.map((node, index) => normalizeNode(node, index, sourceMode, diagnostics));
  const projectId = safeId(data.projectId || (sourceMode === 'demo' && demoScenario.project.projectId));
  const productCode = safeText(data.productCode || (sourceMode === 'demo' && demoScenario.product.productCode));
  if (!projectId) markMissing(diagnostics, 'progress.projectId');
  if (!productCode) markMissing(diagnostics, 'progress.product.productCode');

  return {
    projectId,
    product: {
      productCode,
      productName: safeText(data.productName || productCode)
    },
    title: safeText(data.title),
    summary: safeText(data.summary),
    statusCode: normalizeStatus('project', data.status, 'progress.status', diagnostics),
    paths,
    unassignedNodes,
    currentNodeCode: safeId(data.currentNodeCode),
    counts: {
      total: safeNonNegativeInteger(data.totalCount === undefined ? rawNodes.length : data.totalCount),
      completed: safeNonNegativeInteger(data.completedCount),
      inProgress: safeNonNegativeInteger(data.processingCount),
      pending: safeNonNegativeInteger(data.pendingCount),
      attention: safeNonNegativeInteger(data.attentionCount === undefined ? data.warningCount : data.attentionCount),
      blocked: safeNonNegativeInteger(data.blockedCount)
    },
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'progress.updatedAt', diagnostics })
  };
}

function normalizeRiskResource(data, sourceMode, diagnostics) {
  const alerts = dedupeAlerts(safeArray(data.risks).map((item, index) => normalizeAlert(item, index, sourceMode, diagnostics, 'risk')));
  return {
    title: safeText(data.title),
    summaryText: safeText(data.summary),
    statusCode: normalizeStatus('project', data.status, 'risks.status', diagnostics),
    paths: safeArray(data.tradePaths).map((item, index) => normalizePath(item, index, sourceMode, diagnostics)),
    summary: {
      total: alerts.length,
      immediate: alerts.filter((item) => item.levelCode === 'immediate').length,
      thisWeek: alerts.filter((item) => item.levelCode === 'this-week').length,
      follow: alerts.filter((item) => item.levelCode === 'follow').length,
      normal: alerts.filter((item) => item.levelCode === 'normal').length,
      overdue: alerts.filter((item) => item.isOverdue).length
    },
    alerts,
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'risks.updatedAt', diagnostics })
  };
}

function normalizeTodoResource(data, sourceMode, diagnostics) {
  const items = dedupeAlerts(safeArray(data.todos).map((item, index) => normalizeAlert(item, index, sourceMode, diagnostics, 'todo')));
  return {
    title: safeText(data.title),
    summaryText: safeText(data.summary),
    statusCode: normalizeStatus('project', data.status, 'todos.status', diagnostics),
    paths: safeArray(data.tradePaths).map((item, index) => normalizePath(item, index, sourceMode, diagnostics)),
    summary: {
      total: items.length,
      overdue: items.filter((item) => item.isOverdue).length,
      dueThisWeek: items.filter((item) => item.isDueThisWeek).length,
      focus: items.filter((item) => ['immediate', 'this-week'].includes(item.levelCode)).length
    },
    departmentSummary: safeArray(data.departmentSummary || (data.todoSummary && data.todoSummary.departmentSummary)).map((item) => ({
      department: normalizeDepartment(item.department, item.departmentLabel),
      total: safeNonNegativeInteger(item.total === undefined ? item.count : item.total),
      overdue: safeNonNegativeInteger(item.overdue === undefined ? item.overdueCount : item.overdue),
      focus: safeNonNegativeInteger(item.highPriority === undefined ? item.p0p1Count : item.highPriority)
    })),
    items,
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'todos.updatedAt', diagnostics })
  };
}

function normalizeWeeklyItem(item = {}, index, sourceMode, diagnostics, kind) {
  return {
    itemId: safeId(item.alertId || item.id),
    alertId: safeId(item.alertId),
    nodeCode: safeId(item.nodeCode || item.relatedNode),
    title: safeText(item.title),
    summary: safeText(item.summary),
    department: normalizeDepartment(item.department, item.departmentLabel),
    levelCode: normalizeStatus('alert', item.level, `weekly.${kind}[${index}].level`, diagnostics),
    suggestion: safeText(item.suggestedAction),
    statusCode: normalizeStatus('node', item.status, `weekly.${kind}[${index}].status`, diagnostics),
    updatedAt: normalizeIsoTime(item.updatedAt, { sourceMode, fieldPath: `weekly.${kind}[${index}].updatedAt`, diagnostics })
  };
}

function normalizeWeekly(data, sourceMode, diagnostics) {
  const mapList = (key) => safeArray(data[key]).map((item, index) => normalizeWeeklyItem(item, index, sourceMode, diagnostics, key));
  if (!data.period || !data.period.startAt) markMissing(diagnostics, 'weekly.period.startAt');
  if (!data.period || !data.period.endAt) markMissing(diagnostics, 'weekly.period.endAt');
  return {
    period: {
      startAt: normalizeIsoTime(data.period && data.period.startAt, { sourceMode, fieldPath: 'weekly.period.startAt', diagnostics }),
      endAt: normalizeIsoTime(data.period && data.period.endAt, { sourceMode, fieldPath: 'weekly.period.endAt', diagnostics })
    },
    completedItems: mapList('completedItems'),
    inProgressItems: mapList('inProgressItems'),
    newRisks: mapList('newRisks'),
    nextWeekFocus: mapList('nextWeekFocus'),
    coordinationItems: mapList('coordinationNeeds'),
    alertIds: [...new Set([
      ...safeArray(data.newRisks),
      ...safeArray(data.nextWeekFocus),
      ...safeArray(data.coordinationNeeds)
    ].map((item) => safeId(item.alertId)).filter(Boolean))],
    documentSummary: { ...(data.documentSummary || {}) },
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'weekly.updatedAt', diagnostics })
  };
}

function normalizeBalanceSummary(value, sourceMode, diagnostics, fieldPath) {
  const source = value || {};
  return {
    title: safeText(source.title),
    quantity: safeNumber(source.quantity === undefined ? source.remainingQuantity : source.quantity, 0),
    unit: safeText(source.unit),
    summary: safeText(source.summary),
    updatedAt: normalizeIsoTime(source.updatedAt, { sourceMode, fieldPath: `${fieldPath}.updatedAt`, diagnostics })
  };
}

function normalizeManual(data, sourceMode, diagnostics) {
  const warningAlerts = dedupeAlerts(safeArray(data.warningItems).map((item, index) => normalizeAlert(item, index, sourceMode, diagnostics, 'manual')));
  const manualId = safeId(data.manualId);
  if (!manualId) markMissing(diagnostics, 'manual.manualId');
  return {
    manualId,
    displayManualNo: safeText(data.manualNo || data.displayManualNo),
    statusCode: normalizeStatus('project', data.status, 'manual.status', diagnostics),
    materialBalanceSummary: normalizeBalanceSummary(data.bondedMaterialBalance || data.materialBalanceSummary, sourceMode, diagnostics, 'manual.materialBalanceSummary'),
    finishedGoodsBalanceSummary: normalizeBalanceSummary(data.finishedGoodsBalance || data.finishedGoodsBalanceSummary, sourceMode, diagnostics, 'manual.finishedGoodsBalanceSummary'),
    warningAlertIds: warningAlerts.map((item) => item.alertId).filter(Boolean),
    warningAlerts,
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'manual.updatedAt', diagnostics })
  };
}

function packageFromScenario(item, sourceMode, diagnostics) {
  const counts = normalizeCountPair(item.totalCount, item.missingCount, `documents.packages.${item.documentPackageId}`, diagnostics);
  return {
    documentPackageId: safeId(item.documentPackageId),
    tradePathId: safeId(item.tradePathId),
    documentTypeCode: DOCUMENT_TYPES.includes(item.documentType) ? item.documentType : 'unknown',
    statusCode: normalizeStatus('document', item.status, `documents.packages.${item.documentPackageId}.status`, diagnostics),
    ...counts,
    department: normalizeDepartment(item.departmentCode, ''),
    suggestion: safeText(item.suggestion),
    updatedAt: normalizeIsoTime(item.updatedAt, { sourceMode, fieldPath: `documents.packages.${item.documentPackageId}.updatedAt`, diagnostics }),
    items: safeArray(item.items).map((entry) => ({
      documentItemId: safeId(entry.documentItemId),
      itemName: safeText(entry.itemName),
      statusCode: normalizeStatus('document', entry.status, `documents.items.${entry.documentItemId}.status`, diagnostics),
      isMissing: !['complete', 'archived'].includes(normalizeStatus('document', entry.status, '', null))
    }))
  };
}

function normalizeDocumentItem(item, index, sourceMode, diagnostics) {
  const statusCode = normalizeStatus('document', item.status, `documents.unassignedItems[${index}].status`, diagnostics);
  return {
    documentItemId: safeId(item.documentItemId || item.id),
    itemName: safeText(item.title || item.itemName),
    statusCode,
    isMissing: !['complete', 'archived'].includes(statusCode),
    alertId: safeId(item.alertId),
    categoryCode: alertCategory(item, 'documents'),
    source: {
      sourceType: safeId(item.sourceType || 'documentItem'),
      sourceId: safeId(item.sourceId || item.documentItemId || item.id)
    },
    tradePathId: safeId(item.tradePathId || item.pathId),
    pathName: safeText(item.pathName),
    department: normalizeDepartment(item.department, item.departmentLabel),
    owner: safeText(item.owner),
    ownerRole: safeText(item.ownerRole),
    relatedNode: {
      nodeCode: safeId(item.relatedNode || item.nodeCode),
      nodeName: safeText(item.relatedNodeLabel || item.nodeName)
    },
    summary: safeText(item.summary),
    suggestion: safeText(item.suggestedAction),
    updatedAt: normalizeIsoTime(item.updatedAt, { sourceMode, fieldPath: `documents.unassignedItems[${index}].updatedAt`, diagnostics })
  };
}

function normalizeDocuments(data, sourceMode, diagnostics) {
  const counts = normalizeCountPair(data.totalRequired, data.missing, 'documents.summary', diagnostics);
  const packages = sourceMode === 'demo'
    ? demoScenario.documentPackages.map((item) => packageFromScenario(item, sourceMode, diagnostics))
    : [];
  if (sourceMode === 'api' && !packages.length) markMissing(diagnostics, 'documents.packages');
  const unassignedItems = safeArray(data.missingItems).map((item, index) => normalizeDocumentItem(item, index, sourceMode, diagnostics));

  return {
    summary: {
      totalCount: counts.totalCount,
      completedCount: Math.min(safeNonNegativeInteger(data.completed), counts.totalCount),
      missingCount: counts.missingCount,
      statusCode: normalizeStatus('document', data.status, 'documents.summary.status', diagnostics)
    },
    packages,
    unassignedItems,
    updatedAt: normalizeIsoTime(data.updatedAt, { sourceMode, fieldPath: 'documents.updatedAt', diagnostics })
  };
}

const RESOURCE_MAPPERS = {
  overview: normalizeOverview,
  progress: normalizeProgress,
  risks: normalizeRiskResource,
  todos: normalizeTodoResource,
  'weekly-summary': normalizeWeekly,
  'manual-balance': normalizeManual,
  'documents-summary': normalizeDocuments
};

function mapSourceResource({ resourceKey, data, sourceMode, diagnostics }) {
  auditSourcePresence({ resourceKey, data: data || {}, sourceMode, diagnostics });
  return RESOURCE_MAPPERS[resourceKey](data || {}, sourceMode, diagnostics);
}

module.exports = {
  SOURCE_MAIN_COLLECTIONS,
  dedupeAlerts,
  mapSourceResource,
  normalizeAlert,
  normalizeNode,
  normalizePath
};
