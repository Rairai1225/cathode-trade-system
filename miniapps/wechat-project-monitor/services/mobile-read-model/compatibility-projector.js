const DOCUMENT_LABELS = {
  export: '出口资料',
  manual: '手册资料',
  quality: '质检资料',
  archive: '归档资料',
  unknown: '其他资料'
};

const LEVEL_TO_LEGACY = {
  immediate: 'P0',
  'this-week': 'P1',
  follow: 'P2',
  normal: 'P3',
  unknown: 'P3'
};

const LEVEL_LABELS = {
  immediate: '立即关注',
  'this-week': '本周关注',
  follow: '持续跟进',
  normal: '普通提醒',
  unknown: '普通提醒'
};

const PROJECT_STATUS = {
  normal: ['normal', '正常'],
  attention: ['warning', '需关注'],
  paused: ['blocked', '暂停'],
  'high-risk': ['danger', '高风险'],
  completed: ['completed', '已完成'],
  unknown: ['pending', '待确认']
};

const PATH_STATUS = {
  'not-started': ['pending', '待开始'],
  'in-progress': ['processing', '推进中'],
  attention: ['warning', '需关注'],
  overdue: ['overdue', '已超期'],
  paused: ['blocked', '暂停'],
  completed: ['completed', '已完成'],
  unknown: ['pending', '待确认']
};

const NODE_STATUS = {
  pending: ['pending', '待开始'],
  'in-progress': ['processing', '推进中'],
  'pending-confirm': ['warning', '需关注'],
  completed: ['completed', '已完成'],
  overdue: ['overdue', '已超期'],
  paused: ['blocked', '暂停'],
  unknown: ['pending', '待确认']
};

const DOCUMENT_STATUS = {
  complete: ['completed', '已完成'],
  missing: ['warning', '待补齐'],
  'pending-confirm': ['pending', '待确认'],
  stamping: ['pending', '待盖章'],
  archived: ['completed', '已归档'],
  attention: ['warning', '需关注'],
  unknown: ['pending', '待确认']
};

const EXPORT_IMPACT_LABELS = {
  'no-impact': '暂不影响',
  attention: '需关注',
  'possible-impact': '可能影响',
  impacted: '已影响',
  'pending-judgment': '待判断',
  unknown: '待判断'
};

function displayTime(value) {
  return value ? String(value).slice(0, 16).replace('T', ' ') : '';
}

function legacyPair(map, code) {
  return map[code] || map.unknown;
}

function projectNode(node) {
  const [status, statusLabel] = legacyPair(NODE_STATUS, node.statusCode);
  return {
    id: node.nodeCode,
    nodeCode: node.nodeCode,
    nodeName: node.nodeName,
    sortOrder: node.sortOrder,
    status,
    statusLabel,
    department: node.department.departmentCode || '',
    departmentLabel: node.department.departmentLabel,
    plannedAt: node.plannedAt,
    actualAt: node.actualAt,
    dueDate: node.plannedAt ? node.plannedAt.slice(0, 10) : '',
    isCurrent: node.isCurrent,
    isOverdue: node.isOverdue,
    summary: node.summary || node.suggestion,
    suggestedAction: node.suggestion,
    relatedObjectType: node.relatedObject.objectType || '',
    relatedObjectId: node.relatedObject.objectId || '',
    pathName: node.pathName,
    updatedAt: displayTime(node.updatedAt)
  };
}

function projectPath(path) {
  const [status, statusLabel] = legacyPair(PATH_STATUS, path.statusCode);
  const highRisk = path.riskLevelCode === 'high';
  return {
    id: path.tradePathId,
    tradePathId: path.tradePathId,
    pathType: path.pathTypeCode,
    name: path.pathName,
    counterpart: path.counterpartName,
    product: path.productCode,
    productCode: path.productCode,
    status: highRisk ? 'danger' : status,
    statusLabel: highRisk ? '高风险' : statusLabel,
    currentNode: path.currentNode.nodeName,
    currentNodeCode: path.currentNode.nodeCode || '',
    nextNode: path.nextNode.nodeName,
    nextNodeCode: path.nextNode.nodeCode || '',
    riskLevel: highRisk ? '高' : '中',
    riskLevelLabel: highRisk ? '高风险' : '中风险',
    weeklyAction: path.weeklyAction,
    exportImpact: EXPORT_IMPACT_LABELS[path.exportImpactCode] || '待判断',
    department: path.department.departmentCode || '',
    departmentLabel: path.department.departmentLabel,
    alertId: path.primaryAlert.alertId || '',
    primaryType: path.primaryAlert.categoryCode,
    sourceType: path.primaryAlert.sourceType || '',
    sourceId: path.primaryAlert.sourceId || '',
    nodes: path.nodes.map(projectNode),
    updatedAt: displayTime(path.updatedAt)
  };
}

function projectAlert(alert) {
  const level = LEVEL_TO_LEGACY[alert.levelCode] || 'P3';
  const levelLabel = LEVEL_LABELS[alert.levelCode] || '普通提醒';
  const [status, statusLabel] = legacyPair(NODE_STATUS, alert.statusCode);
  return {
    id: alert.alertId || `${alert.source.sourceType || 'alert'}:${alert.source.sourceId || alert.title}`,
    alertId: alert.alertId || '',
    primaryType: alert.categoryCode,
    sourceType: alert.source.sourceType || '',
    sourceId: alert.source.sourceId || '',
    sourceKey: alert.source.sourceId || '',
    sortOrder: alert.sortOrder,
    title: alert.title,
    status: alert.isOverdue ? 'overdue' : status,
    statusLabel: alert.isOverdue ? '已超期' : statusLabel,
    level,
    levelLabel,
    severity: level,
    severityLabel: levelLabel,
    type: alert.categoryCode,
    typeLabel: alert.categoryCode,
    pathId: alert.tradePathId || '',
    pathName: alert.pathName,
    projectId: alert.projectId || '',
    department: alert.department.departmentCode || '',
    departmentLabel: alert.department.departmentLabel,
    owner: alert.owner,
    ownerRole: alert.ownerRole,
    dueDate: alert.dueAt ? alert.dueAt.slice(0, 10) : '',
    isOverdue: alert.isOverdue,
    isDueThisWeek: alert.isDueThisWeek,
    relatedNode: alert.relatedNode.nodeCode || '',
    relatedNodeLabel: alert.relatedNode.nodeName,
    manualId: alert.manualId || '',
    manualNo: alert.displayManualNo,
    batchNo: '',
    summary: alert.summary,
    impact: alert.impact,
    suggestedAction: alert.suggestion,
    needExecutiveAttention: ['immediate', 'this-week'].includes(alert.levelCode) || alert.isOverdue,
    sourceLabel: alert.sourceLabel,
    todoType: alert.source.sourceType || '',
    todoTypeLabel: alert.sourceLabel,
    updatedAt: displayTime(alert.updatedAt)
  };
}

function projectOverview(data) {
  const [projectStatus, projectStatusLabel] = legacyPair(PROJECT_STATUS, data.project.statusCode);
  const tradePaths = data.tradePaths.map(projectPath);
  const todayFocus = data.todayFocus.map(projectAlert).slice(0, 3);
  return {
    projectId: data.project.projectId || '',
    projectStatus,
    projectStatusLabel,
    overallStatus: projectStatus,
    overallStatusLabel: projectStatusLabel,
    projectSummary: data.project.summary,
    leadershipProjectSummary: data.project.summary,
    productCode: data.product.productCode,
    productName: data.product.productName,
    pathCount: tradePaths.length,
    todayFocusCount: todayFocus.length,
    exportImpact: EXPORT_IMPACT_LABELS[data.project.exportImpactCode] || '待判断',
    tradePaths,
    todayFocus,
    todayAlerts: todayFocus,
    keyMetrics: data.metrics.map((item) => {
      const [status, statusLabel] = legacyPair(PROJECT_STATUS, item.statusCode);
      return {
        id: item.metricId,
        title: item.title,
        value: item.value,
        quantity: item.value,
        unit: item.unit,
        status,
        statusLabel,
        summary: item.summary,
        updatedAt: displayTime(item.updatedAt)
      };
    }),
    riskSummary: data.summaries.risk,
    todoSummary: data.summaries.todo,
    manualBalanceSummary: data.summaries.manual,
    progressSummary: data.summaries.progress.items || data.summaries.progress,
    weeklySummary: data.summaries.weekly,
    documentSummary: data.summaries.documents,
    coordinationItems: data.coordinationAlerts.map(projectAlert),
    updatedAt: displayTime(data.updatedAt)
  };
}

function projectProgress(data) {
  const [status, statusLabel] = legacyPair(PROJECT_STATUS, data.statusCode);
  const tradePaths = data.paths.map(projectPath);
  const nodes = tradePaths.length ? tradePaths.flatMap((path) => path.nodes) : data.unassignedNodes.map(projectNode);
  return {
    title: data.title,
    status,
    statusLabel,
    summary: data.summary,
    productCode: data.product.productCode,
    productName: data.product.productName,
    tradePaths,
    currentNodeCode: data.currentNodeCode || '',
    totalCount: data.counts.total || nodes.length,
    completedCount: data.counts.completed,
    processingCount: data.counts.inProgress,
    pendingCount: data.counts.pending,
    warningCount: data.counts.attention,
    blockedCount: data.counts.blocked,
    attentionCount: data.counts.attention,
    nodes,
    updatedAt: displayTime(data.updatedAt)
  };
}

function summaryFromAlerts(items) {
  return {
    total: items.length,
    totalCount: items.length,
    p0: items.filter((item) => item.level === 'P0').length,
    p1: items.filter((item) => item.level === 'P1').length,
    p2: items.filter((item) => item.level === 'P2').length,
    p3: items.filter((item) => item.level === 'P3').length,
    overdue: items.filter((item) => item.isOverdue).length,
    overdueCount: items.filter((item) => item.isOverdue).length
  };
}

function projectRisks(data) {
  const alerts = data.alerts.map(projectAlert);
  const [status, statusLabel] = legacyPair(PROJECT_STATUS, data.statusCode);
  return {
    title: data.title,
    status,
    statusLabel,
    summary: data.summaryText,
    tradePaths: data.paths.map(projectPath),
    riskSummary: { ...summaryFromAlerts(alerts), updatedAt: displayTime(data.updatedAt) },
    topRisks: alerts.filter((item) => item.needExecutiveAttention || item.isOverdue).slice(0, 5),
    risks: alerts,
    updatedAt: displayTime(data.updatedAt)
  };
}

function projectTodos(data) {
  const items = data.items.map(projectAlert);
  const [status, statusLabel] = legacyPair(PROJECT_STATUS, data.statusCode);
  const todoSummary = {
    ...summaryFromAlerts(items),
    dueThisWeek: items.filter((item) => item.isDueThisWeek).length,
    dueThisWeekCount: items.filter((item) => item.isDueThisWeek).length,
    departmentSummary: data.departmentSummary.map((item) => ({
      department: item.department.departmentCode || '',
      departmentLabel: item.department.departmentLabel,
      count: item.total,
      total: item.total,
      overdueCount: item.overdue,
      overdue: item.overdue,
      p0p1Count: item.focus,
      highPriority: item.focus
    })),
    updatedAt: displayTime(data.updatedAt)
  };
  return {
    title: data.title,
    status,
    statusLabel,
    summary: data.summaryText,
    tradePaths: data.paths.map(projectPath),
    todoSummary,
    departmentSummary: todoSummary.departmentSummary,
    overdueTodos: items.filter((item) => item.isOverdue).slice(0, 5),
    weekDueTodos: items.filter((item) => item.isDueThisWeek).slice(0, 5),
    topTodos: items.filter((item) => item.needExecutiveAttention || item.isOverdue).slice(0, 5),
    todos: items,
    updatedAt: displayTime(data.updatedAt)
  };
}

function projectWeeklyItem(item) {
  const level = LEVEL_TO_LEGACY[item.levelCode] || 'P3';
  const [status, statusLabel] = legacyPair(NODE_STATUS, item.statusCode);
  return {
    id: item.itemId || item.alertId || item.nodeCode || item.title,
    alertId: item.alertId || '',
    nodeCode: item.nodeCode || '',
    title: item.title,
    summary: item.summary,
    status,
    statusLabel,
    department: item.department.departmentCode || '',
    departmentLabel: item.department.departmentLabel,
    relatedNode: item.nodeCode || '',
    relatedNodeLabel: '',
    level,
    levelLabel: LEVEL_LABELS[item.levelCode] || '普通提醒',
    suggestedAction: item.suggestion,
    updatedAt: displayTime(item.updatedAt)
  };
}

function projectWeekly(data) {
  return {
    completedItems: data.completedItems.map(projectWeeklyItem),
    inProgressItems: data.inProgressItems.map(projectWeeklyItem),
    newRisks: data.newRisks.map(projectWeeklyItem),
    nextWeekFocus: data.nextWeekFocus.map(projectWeeklyItem),
    coordinationNeeds: data.coordinationItems.map(projectWeeklyItem),
    documentSummary: data.documentSummary,
    updatedAt: displayTime(data.updatedAt)
  };
}

function projectManual(data) {
  const [status, statusLabel] = legacyPair(PROJECT_STATUS, data.statusCode);
  const balance = (item) => ({
    title: item.title,
    quantity: item.quantity,
    unit: item.unit,
    summary: item.summary,
    updatedAt: displayTime(item.updatedAt || data.updatedAt)
  });
  return {
    manualId: data.manualId || '',
    manualNo: data.displayManualNo,
    status,
    statusLabel,
    bondedMaterialBalance: balance(data.materialBalanceSummary),
    finishedGoodsBalance: balance(data.finishedGoodsBalanceSummary),
    warningItems: data.warningAlerts.map(projectAlert),
    updatedAt: displayTime(data.updatedAt)
  };
}

function projectDocuments(data, meta) {
  const unavailable = new Set(meta.missingFields);
  const hasTotal = !unavailable.has('documents.summary.totalRequired');
  const hasCompleted = hasTotal && !unavailable.has('documents.summary.completed');
  const hasMissing = hasTotal && !unavailable.has('documents.summary.missing');
  const [status, statusLabel] = legacyPair(DOCUMENT_STATUS, data.summary.statusCode);
  const grouped = new Map();
  data.packages.forEach((item) => {
    const current = grouped.get(item.documentTypeCode) || { totalCount: 0, missingCount: 0 };
    current.totalCount += item.totalCount;
    current.missingCount += item.missingCount;
    grouped.set(item.documentTypeCode, current);
  });
  const categorySummary = [...grouped.entries()].map(([id, counts]) => ({
    id,
    title: DOCUMENT_LABELS[id] || DOCUMENT_LABELS.unknown,
    ...counts,
    statusLabel: counts.missingCount ? '待补齐' : id === 'archive' ? '已归档' : '已齐'
  }));
  const missingItems = data.unassignedItems.map((item) => ({
    id: item.documentItemId,
    documentItemId: item.documentItemId,
    alertId: item.alertId || '',
    primaryType: item.categoryCode,
    sourceType: item.source.sourceType || '',
    sourceId: item.source.sourceId || '',
    title: item.itemName,
    status: legacyPair(DOCUMENT_STATUS, item.statusCode)[0],
    statusLabel: legacyPair(DOCUMENT_STATUS, item.statusCode)[1],
    department: item.department.departmentCode || '',
    departmentLabel: item.department.departmentLabel,
    owner: item.owner,
    ownerRole: item.ownerRole,
    pathId: item.tradePathId || '',
    pathName: item.pathName,
    relatedNode: item.relatedNode.nodeCode || '',
    relatedNodeLabel: item.relatedNode.nodeName,
    summary: item.summary,
    suggestedAction: item.suggestion,
    updatedAt: displayTime(item.updatedAt)
  }));
  const packageItems = data.packages.flatMap((item) => item.items);
  const statusCount = (code) => packageItems.filter((item) => item.statusCode === code).length;
  const missingAlert = data.unassignedItems.find((item) => item.categoryCode === 'documents' && item.isMissing);
  const stampingAlert = data.unassignedItems.find((item) => item.categoryCode === 'manual' && item.isMissing);
  return {
    totalRequired: hasTotal ? data.summary.totalCount : null,
    completed: hasCompleted ? data.summary.completedCount : null,
    missing: hasMissing ? data.summary.missingCount : null,
    status,
    statusLabel,
    categorySummary,
    statusGroups: [
      { id: 'completed', title: '已完成资料', count: hasCompleted ? data.summary.completedCount : null, status: 'completed', statusLabel: '已完成', summary: '已完成资料摘要。', updatedAt: displayTime(data.updatedAt) },
      { id: 'missing', alertId: missingAlert && missingAlert.alertId, primaryType: missingAlert && missingAlert.categoryCode, title: '待补充资料', count: hasMissing ? data.summary.missingCount : null, status: 'warning', statusLabel: '待补齐', summary: '待补资料摘要。', updatedAt: displayTime(data.updatedAt) },
      { id: 'stamping', alertId: stampingAlert && stampingAlert.alertId, primaryType: stampingAlert && stampingAlert.categoryCode, title: '待盖章资料', count: data.packages.length ? statusCount('stamping') : null, status: 'pending', statusLabel: '待盖章', summary: '待盖章资料摘要。', updatedAt: displayTime(data.updatedAt) },
      { id: 'submitted', title: '已提交资料', count: null, status: 'processing', statusLabel: '待确认', summary: '尚未记录提交情况。', updatedAt: displayTime(data.updatedAt) },
      { id: 'archived', title: '已归档资料', count: data.packages.length ? statusCount('archived') : null, status: 'completed', statusLabel: '已归档', summary: '归档资料摘要。', updatedAt: displayTime(data.updatedAt) }
    ].filter((group) => group.count !== null || data.packages.length || group.alertId),
    missingItems,
    updatedAt: displayTime(data.updatedAt)
  };
}

const PROJECTORS = {
  overview: projectOverview,
  progress: projectProgress,
  risks: projectRisks,
  todos: projectTodos,
  'weekly-summary': projectWeekly,
  'manual-balance': projectManual,
  'documents-summary': projectDocuments
};

function projectMobileResourceForPages(response) {
  if (!response || !response.success || !response.meta || !PROJECTORS[response.meta.resourceKey]) return null;
  const pageData = PROJECTORS[response.meta.resourceKey](response.data, response.meta);
  if (response.meta.sourceMode === 'api') {
    const authoredLists = ['todayFocus', 'todayAlerts', 'risks', 'topRisks', 'todos', 'warningItems',
      'missingItems', 'completedItems', 'inProgressItems', 'newRisks', 'nextWeekFocus', 'coordinationNeeds'];
    for (const key of authoredLists) {
      for (const item of pageData[key] || []) item.preserveBusinessText = true;
    }
  }
  return pageData;
}

module.exports = {
  projectMobileResourceForPages
};
