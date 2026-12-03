const LEVEL_CODES = {
  immediate: 'P0',
  'this-week': 'P1',
  follow: 'P2',
  normal: 'P3'
};

const LEVEL_LABELS = {
  immediate: '立即关注',
  'this-week': '本周关注',
  follow: '持续跟进',
  normal: '普通提醒'
};

const DOCUMENT_LABELS = {
  export: '出口资料',
  manual: '手册资料',
  quality: '质检资料',
  archive: '归档资料'
};

const TYPE_LABELS = {
  risk: '风险',
  todo: '关注事项',
  documents: '资料',
  manual: '手册',
  progress: '进度',
  coordination: '协调事项'
};

function formatDateTime(value) {
  if (!value) return '';
  return String(value).slice(0, 16).replace('T', ' ');
}

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : '';
}

function legacyStatus(status) {
  return {
    attention: 'warning',
    'high-risk': 'danger',
    completed: 'completed',
    'in-progress': 'processing',
    pending: 'pending',
    'pending-confirm': 'pending',
    overdue: 'overdue',
    archived: 'completed',
    missing: 'warning',
    stamping: 'pending',
    normal: 'normal'
  }[status] || 'pending';
}

function statusLabel(status) {
  return {
    attention: '需关注',
    'high-risk': '高风险',
    completed: '已完成',
    'in-progress': '推进中',
    pending: '待开始',
    'pending-confirm': '待确认',
    overdue: '已超期',
    archived: '已归档',
    missing: '待补齐',
    stamping: '待盖章',
    normal: '正常'
  }[status] || '待确认';
}

function exportImpactLabel(value) {
  return {
    'no-impact': '暂不影响',
    attention: '需关注',
    'possible-impact': '可能影响',
    impacted: '已影响',
    'pending-judgment': '待判断'
  }[value] || '待判断';
}

function createIndexes(scenario) {
  const departments = new Map(scenario.departments.map((item) => [item.departmentCode, item]));
  const paths = new Map(scenario.tradePaths.map((item) => [item.tradePathId, item]));
  const nodes = new Map(scenario.tradePaths.flatMap((path) => path.nodes).map((item) => [item.nodeCode, item]));
  const alerts = new Map(scenario.alerts.map((item) => [item.alertId, item]));
  const documentItems = new Map(
    scenario.documentPackages.flatMap((item) => item.items).map((item) => [item.documentItemId, item])
  );

  return { departments, paths, nodes, alerts, documentItems };
}

function buildMeta(scenario) {
  return {
    dataMode: 'mock',
    source: 'wechat-project-monitor',
    scenarioId: scenario.scenarioId,
    generatedAt: scenario.demoClock.generatedAt,
    timezone: scenario.demoClock.timezone,
    version: 'demo-v1-scenario'
  };
}

function response(data, scenario) {
  return {
    success: true,
    data,
    meta: buildMeta(scenario)
  };
}

function departmentLabel(indexes, code) {
  const department = indexes.departments.get(code);
  return department ? department.departmentLabel : '待明确';
}

function buildLegacyNode(node, path, scenario, indexes) {
  const current = node.nodeCode === path.currentNodeCode;
  const overdue = !node.actualAt && dateOnly(node.plannedAt) < scenario.demoClock.scenarioDate;

  return {
    id: node.nodeCode,
    nodeCode: node.nodeCode,
    nodeName: node.nodeName,
    sortOrder: node.sortOrder,
    status: legacyStatus(node.status),
    statusLabel: statusLabel(node.status),
    department: node.departmentCode,
    departmentLabel: departmentLabel(indexes, node.departmentCode),
    plannedAt: node.plannedAt,
    actualAt: node.actualAt,
    dueDate: dateOnly(node.plannedAt),
    isCurrent: current,
    isOverdue: overdue,
    summary: node.suggestion,
    suggestedAction: node.suggestion,
    relatedObjectType: node.relatedObjectType,
    relatedObjectId: node.relatedObjectId,
    pathId: path.tradePathId,
    pathName: path.name,
    updatedAt: formatDateTime(node.updatedAt)
  };
}

function buildTradePaths(scenario, indexes) {
  return scenario.tradePaths.map((path) => {
    const nodes = path.nodes.map((node) => buildLegacyNode(node, path, scenario, indexes));
    const current = indexes.nodes.get(path.currentNodeCode);
    const next = indexes.nodes.get(path.nextNodeCode);
    const primaryAlert = indexes.alerts.get(path.primaryAlertId);
    const highRisk = path.riskLevel === 'high';

    return {
      id: path.tradePathId,
      tradePathId: path.tradePathId,
      pathType: path.pathType,
      name: path.name,
      counterpart: path.counterpart,
      product: scenario.product.productName,
      productCode: path.productCode,
      salesOrderId: path.salesOrderId,
      status: highRisk ? 'danger' : legacyStatus(path.status),
      statusLabel: highRisk ? '高风险' : statusLabel(path.status),
      currentNode: current.nodeName,
      currentNodeCode: current.nodeCode,
      nextNode: next.nodeName,
      nextNodeCode: next.nodeCode,
      riskLevel: highRisk ? '高' : '中',
      riskLevelLabel: highRisk ? '高风险' : '中风险',
      weeklyAction: path.weeklyAction,
      exportImpact: exportImpactLabel(path.exportImpact),
      department: path.departmentCode,
      departmentLabel: departmentLabel(indexes, path.departmentCode),
      alertId: path.primaryAlertId,
      primaryType: primaryAlert.primaryType,
      sourceType: primaryAlert.sourceType,
      sourceId: primaryAlert.sourceId,
      updatedAt: formatDateTime(path.updatedAt),
      nodes
    };
  });
}

function priorityRank(level) {
  return { immediate: 0, 'this-week': 1, follow: 2, normal: 3 }[level] ?? 9;
}

function sortedAlerts(scenario) {
  return [...scenario.alerts].sort((a, b) => {
    const rank = priorityRank(a.level) - priorityRank(b.level);
    if (rank) return rank;
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    return a.focusRank - b.focusRank;
  });
}

function relatedNodeForAlert(alert, indexes) {
  if (indexes.nodes.has(alert.sourceId)) return indexes.nodes.get(alert.sourceId);
  const documentItem = indexes.documentItems.get(alert.sourceId);
  if (documentItem) return indexes.nodes.get(documentItem.relatedNodeCode);
  for (const node of indexes.nodes.values()) {
    if (node.relatedObjectId === alert.sourceId) return node;
  }
  return null;
}

function buildLegacyAlert(alert, scenario, indexes) {
  const path = indexes.paths.get(alert.tradePathId);
  const node = relatedNodeForAlert(alert, indexes);
  const level = LEVEL_CODES[alert.level];
  const levelLabel = LEVEL_LABELS[alert.level];
  const department = departmentLabel(indexes, alert.departmentCode);

  return {
    id: alert.alertId,
    alertId: alert.alertId,
    primaryType: alert.primaryType,
    sourceType: alert.sourceType,
    sourceId: alert.sourceId,
    sortOrder: alert.focusRank,
    title: alert.title,
    status: alert.isOverdue ? 'overdue' : legacyStatus(alert.status),
    statusLabel: alert.isOverdue ? '已超期' : statusLabel(alert.status),
    level,
    levelLabel,
    severity: level,
    severityLabel: levelLabel,
    type: alert.primaryType,
    typeLabel: TYPE_LABELS[alert.primaryType],
    pathId: alert.tradePathId,
    pathName: path ? path.name : '',
    projectId: alert.projectId || scenario.project.projectId,
    department: alert.departmentCode,
    departmentLabel: department,
    owner: `${department}关注人`,
    ownerRole: alert.departmentCode,
    dueDate: alert.dueDate,
    isOverdue: alert.isOverdue,
    isDueThisWeek: ['immediate', 'this-week'].includes(alert.level),
    relatedNode: node ? node.nodeCode : '',
    relatedNodeLabel: node ? node.nodeName : '项目协调',
    manualId: scenario.manualSummary.manualId,
    manualNo: scenario.manualSummary.displayManualNo,
    batchNo: alert.sourceType.toLowerCase().includes('batch') ? alert.sourceId : '',
    summary: alert.summary,
    impact: alert.impact,
    suggestedAction: alert.suggestion,
    needExecutiveAttention: ['immediate', 'this-week'].includes(alert.level),
    requiresDocument: ['documents', 'documentItem', 'documentPackage'].includes(alert.primaryType) || alert.sourceType.startsWith('document'),
    impactsDelivery: ['risk', 'documents', 'progress'].includes(alert.primaryType),
    todoType: alert.sourceType,
    todoTypeLabel: TYPE_LABELS[alert.primaryType],
    sourceLabel: `${TYPE_LABELS[alert.primaryType]}摘要`,
    updatedAt: formatDateTime(alert.updatedAt)
  };
}

function summarizeLevels(items) {
  const count = (level) => items.filter((item) => item.level === level).length;
  return {
    total: items.length,
    totalCount: items.length,
    p0: count('P0'),
    p0Count: count('P0'),
    p1: count('P1'),
    p1Count: count('P1'),
    p2: count('P2'),
    p2Count: count('P2'),
    p3: count('P3'),
    p3Count: count('P3'),
    overdueCount: items.filter((item) => item.isOverdue).length,
    needExecutiveAttention: items.filter((item) => item.needExecutiveAttention).length,
    needExecutiveAttentionCount: items.filter((item) => item.needExecutiveAttention).length
  };
}

function buildDocumentsSummary(scenario, indexes) {
  const packages = scenario.documentPackages;
  const allItems = packages.flatMap((item) => item.items.map((entry) => ({ ...entry, documentPackageId: item.documentPackageId, tradePathId: item.tradePathId, documentType: item.documentType })));
  const missingItems = allItems.filter((item) => !['complete', 'archived'].includes(item.status));
  const totalRequired = allItems.length;
  const missing = missingItems.length;
  const completed = totalRequired - missing;
  const categories = ['export', 'manual', 'quality', 'archive'];
  const alertById = indexes.alerts;

  const normalizedMissingItems = missingItems.map((item) => {
    const alert = item.alertId ? alertById.get(item.alertId) : null;
    const node = indexes.nodes.get(item.relatedNodeCode);
    const path = indexes.paths.get(item.tradePathId);
    return {
      id: item.documentItemId,
      documentItemId: item.documentItemId,
      documentPackageId: item.documentPackageId,
      alertId: item.alertId,
      primaryType: alert ? alert.primaryType : 'documents',
      sourceType: 'documentItem',
      sourceId: item.documentItemId,
      title: item.title,
      status: alert && alert.isOverdue ? 'overdue' : legacyStatus(item.status),
      statusLabel: alert && alert.isOverdue ? '已超期' : statusLabel(item.status),
      department: item.departmentCode,
      departmentLabel: departmentLabel(indexes, item.departmentCode),
      owner: `${departmentLabel(indexes, item.departmentCode)}关注人`,
      ownerRole: item.departmentCode,
      pathId: item.tradePathId,
      pathName: path.name,
      relatedNode: item.relatedNodeCode,
      relatedNodeLabel: node.nodeName,
      summary: item.summary,
      suggestedAction: alert ? alert.suggestion : '确认资料摘要状态。',
      updatedAt: formatDateTime(item.updatedAt)
    };
  });

  const statusCount = (status) => allItems.filter((item) => item.status === status).length;
  const firstMissingAlert = normalizedMissingItems.find((item) => item.primaryType === 'documents');
  const stampingAlert = normalizedMissingItems.find((item) => item.statusLabel === '待盖章');

  return {
    totalRequired,
    completed,
    missing,
    status: missing ? 'warning' : 'normal',
    statusLabel: missing ? '待补齐' : '已齐',
    categorySummary: categories.map((documentType) => {
      const items = allItems.filter((item) => item.documentType === documentType);
      const categoryMissing = items.filter((item) => !['complete', 'archived'].includes(item.status)).length;
      return {
        id: documentType,
        title: DOCUMENT_LABELS[documentType],
        totalCount: items.length,
        missingCount: categoryMissing,
        statusLabel: categoryMissing ? '待补齐' : documentType === 'archive' ? '已归档' : '已完成'
      };
    }),
    statusGroups: [
      { id: 'completed', title: '已完成资料', count: statusCount('complete'), status: 'completed', statusLabel: '已完成', summary: '已完成资料来自统一资料包。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'missing', alertId: firstMissingAlert ? firstMissingAlert.alertId : '', primaryType: firstMissingAlert ? firstMissingAlert.primaryType : 'documents', title: '待补充资料', count: statusCount('missing'), status: 'warning', statusLabel: '待补齐', summary: '待补资料按统一资料包统计。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'stamping', alertId: stampingAlert ? stampingAlert.alertId : '', primaryType: stampingAlert ? stampingAlert.primaryType : 'documents', title: '待盖章资料', count: statusCount('stamping'), status: 'pending', statusLabel: '待盖章', summary: '待盖章资料来自统一资料包。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'submitted', title: '已提交资料', count: 0, status: 'processing', statusLabel: '待确认', summary: '当前演示场景未单独维护提交事实。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'archived', title: '已归档资料', count: statusCount('archived'), status: 'completed', statusLabel: '已归档', summary: '归档数量来自统一资料包。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) }
    ],
    missingItems: normalizedMissingItems,
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };
}

function buildManualBalance(scenario, indexes) {
  const manual = scenario.manualSummary;
  const warnings = manual.warningAlertIds.map((id) => buildLegacyAlert(indexes.alerts.get(id), scenario, indexes));

  return {
    manualId: manual.manualId,
    manualNo: manual.displayManualNo,
    status: legacyStatus(manual.status),
    statusLabel: statusLabel(manual.status),
    bondedMaterialBalance: {
      ...manual.materialBalanceSummary,
      updatedAt: formatDateTime(manual.updatedAt)
    },
    finishedGoodsBalance: {
      ...manual.finishedGoodsBalanceSummary,
      updatedAt: formatDateTime(manual.updatedAt)
    },
    warningItems: warnings,
    updatedAt: formatDateTime(manual.updatedAt)
  };
}

function buildWeeklySummary(scenario, indexes) {
  const refs = scenario.weeklySummary;
  const completedItems = refs.completedNodeCodes.map((code) => {
    const node = indexes.nodes.get(code);
    return {
      id: code,
      nodeCode: code,
      title: `${node.nodeName}已推进`,
      status: 'completed',
      statusLabel: '已完成',
      department: node.departmentCode,
      departmentLabel: departmentLabel(indexes, node.departmentCode),
      relatedNode: code,
      relatedNodeLabel: node.nodeName,
      summary: node.suggestion,
      updatedAt: formatDateTime(node.updatedAt)
    };
  });
  const toWeeklyAlert = (id) => buildLegacyAlert(indexes.alerts.get(id), scenario, indexes);

  return {
    completedItems,
    newRisks: refs.newRiskAlertIds.map(toWeeklyAlert),
    nextWeekFocus: refs.nextWeekAlertIds.map(toWeeklyAlert),
    coordinationNeeds: refs.coordinationAlertIds.map(toWeeklyAlert),
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };
}

function buildCompatibilityMocks(scenario) {
  const indexes = createIndexes(scenario);
  const tradePaths = buildTradePaths(scenario, indexes);
  const allAlerts = sortedAlerts(scenario).map((alert) => buildLegacyAlert(alert, scenario, indexes));
  const risks = allAlerts.filter((item) => item.primaryType === 'risk');
  const todos = allAlerts.filter((item) => item.primaryType === 'todo');
  const documentsSummary = buildDocumentsSummary(scenario, indexes);
  const manualBalance = buildManualBalance(scenario, indexes);
  const weeklySummary = buildWeeklySummary(scenario, indexes);
  const todayFocus = allAlerts.slice(0, 3).map((item) => ({
    id: item.alertId,
    alertId: item.alertId,
    title: item.title,
    pathId: item.pathId,
    pathName: item.pathName,
    severity: item.level,
    severityLabel: item.levelLabel,
    department: item.department,
    departmentLabel: item.departmentLabel,
    suggestedAction: item.suggestedAction,
    isOverdue: item.isOverdue,
    dueDate: item.dueDate,
    updatedAt: item.updatedAt
  }));
  const projectStatus = legacyStatus(scenario.project.status);
  const projectStatusLabel = statusLabel(scenario.project.status);
  const coordinationItems = allAlerts.filter((item) => item.primaryType === 'coordination');
  const completedNodes = tradePaths.flatMap((path) => path.nodes).filter((node) => node.status === 'completed').length;
  const allNodes = tradePaths.flatMap((path) => path.nodes);
  const todoSummary = summarizeLevels(todos);
  todoSummary.overdue = todos.filter((item) => item.isOverdue).length;
  todoSummary.overdueCount = todoSummary.overdue;
  todoSummary.dueThisWeek = todos.filter((item) => item.isDueThisWeek).length;
  todoSummary.dueThisWeekCount = todoSummary.dueThisWeek;
  todoSummary.departmentCount = new Set(todos.map((item) => item.department)).size;
  todoSummary.departmentSummary = [...new Set(todos.map((item) => item.department))].map((code) => ({
    department: code,
    departmentLabel: departmentLabel(indexes, code),
    count: todos.filter((item) => item.department === code).length,
    overdueCount: todos.filter((item) => item.department === code && item.isOverdue).length,
    p0p1Count: todos.filter((item) => item.department === code && ['P0', 'P1'].includes(item.level)).length
  }));
  todoSummary.summary = '部门关注事项来自统一提醒集合。';
  todoSummary.updatedAt = formatDateTime(scenario.demoClock.updatedAt);
  const riskSummary = summarizeLevels(risks);
  riskSummary.summary = '风险摘要来自统一提醒集合。';
  riskSummary.updatedAt = formatDateTime(scenario.demoClock.updatedAt);

  const overviewData = {
    scenarioId: scenario.scenarioId,
    projectId: scenario.project.projectId,
    projectStatus,
    projectStatusLabel,
    overallStatus: projectStatus,
    overallStatusLabel: projectStatusLabel,
    projectSummary: '两条路径整体推进中，优先查看需关注路径。',
    leadershipProjectSummary: '两条路径整体推进中，优先查看需关注路径。',
    productCode: scenario.product.productCode,
    productName: scenario.product.productName,
    pathCount: tradePaths.length,
    todayFocusCount: todayFocus.length,
    exportImpact: exportImpactLabel(scenario.project.exportImpact),
    tradePaths,
    todayFocus,
    manualId: scenario.manualSummary.manualId,
    manualNo: scenario.manualSummary.displayManualNo,
    keyMetrics: [
      { id: 'SIM-METRIC-RISKS', title: '当前风险', status: risks.length ? 'warning' : 'normal', statusLabel: risks.length ? '需关注' : '正常', quantity: risks.length, unit: '项', summary: '风险数量来自统一提醒集合。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'SIM-METRIC-OVERDUE', title: '已超期', status: allAlerts.some((item) => item.isOverdue) ? 'overdue' : 'normal', statusLabel: allAlerts.some((item) => item.isOverdue) ? '已超期' : '无超期', quantity: allAlerts.filter((item) => item.isOverdue).length, unit: '项', summary: '超期数量来自统一提醒集合。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) },
      { id: 'SIM-METRIC-PROGRESS', title: '节点进度', status: 'processing', statusLabel: '推进中', quantity: Math.round((completedNodes / allNodes.length) * 100), unit: '%', summary: '按统一节点字典计算。', updatedAt: formatDateTime(scenario.demoClock.updatedAt) }
    ],
    todayAlerts: todayFocus,
    riskSummary,
    todoSummary,
    manualBalanceSummary: {
      manualId: manualBalance.manualId,
      manualNo: manualBalance.manualNo,
      status: manualBalance.status,
      statusLabel: manualBalance.statusLabel,
      bondedMaterialBalance: manualBalance.bondedMaterialBalance.quantity,
      finishedGoodsBalance: manualBalance.finishedGoodsBalance.quantity,
      unit: manualBalance.bondedMaterialBalance.unit,
      warningCount: manualBalance.warningItems.length,
      summary: manualBalance.bondedMaterialBalance.summary,
      updatedAt: manualBalance.updatedAt
    },
    progressSummary: tradePaths.map((path) => ({
      id: path.id,
      title: path.name,
      status: path.status,
      statusLabel: path.statusLabel,
      relatedNode: path.currentNodeCode,
      relatedNodeLabel: path.currentNode,
      summary: path.weeklyAction,
      updatedAt: path.updatedAt
    })),
    weeklySummary: {
      title: '本周摘要',
      status: projectStatus,
      statusLabel: projectStatusLabel,
      summary: '本周重点由统一节点、提醒和资料包生成。',
      updatedAt: weeklySummary.updatedAt
    },
    coordinationItems,
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };

  const progressData = {
    id: 'SIM-PROGRESS-NCM-D01',
    scenarioId: scenario.scenarioId,
    title: '两路径进度',
    status: projectStatus,
    statusLabel: projectStatusLabel,
    summary: '当前重点查看直接出口和结转交付。',
    productCode: scenario.product.productCode,
    productName: scenario.product.productName,
    tradePaths,
    currentNodeCode: scenario.tradePaths.find((path) => path.riskLevel === 'high').currentNodeCode,
    totalCount: allNodes.length,
    completedCount: completedNodes,
    processingCount: allNodes.filter((node) => node.status === 'processing').length,
    pendingCount: allNodes.filter((node) => node.status === 'pending').length,
    warningCount: allNodes.filter((node) => node.status === 'warning').length,
    blockedCount: allNodes.filter((node) => node.status === 'blocked').length,
    attentionCount: allNodes.filter((node) => node.status === 'warning' || node.isOverdue).length,
    nodes: allNodes,
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };

  const risksData = {
    id: 'SIM-RISKS-NCM-D01',
    scenarioId: scenario.scenarioId,
    title: '项目风险监控',
    status: risks.some((item) => item.level === 'P0' || item.isOverdue) ? 'danger' : 'warning',
    statusLabel: risks.length ? '需重点关注' : '暂无重点风险',
    summary: '风险列表由统一提醒集合生成。',
    tradePaths,
    riskSummary,
    risks,
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };

  const todosData = {
    id: 'SIM-TODOS-NCM-D01',
    scenarioId: scenario.scenarioId,
    title: '部门关注事项',
    status: todos.some((item) => item.isOverdue) ? 'danger' : todos.length ? 'warning' : 'normal',
    statusLabel: todos.some((item) => item.isOverdue) ? '有超期' : todos.length ? '需关注' : '暂无重点事项',
    summary: '部门关注事项由统一提醒集合生成。',
    tradePaths,
    todoSummary,
    todos,
    updatedAt: formatDateTime(scenario.demoClock.updatedAt)
  };

  const projectSummary = {
    projectId: scenario.project.projectId,
    projectName: scenario.project.projectName,
    productCode: scenario.product.productCode,
    productName: scenario.product.productName,
    overallStatus: projectStatusLabel,
    overallStatusCode: projectStatus,
    pathCount: tradePaths.length,
    todayFocusCount: todayFocus.length,
    exportImpact: exportImpactLabel(scenario.project.exportImpact),
    updatedAt: formatDateTime(scenario.project.updatedAt)
  };

  return {
    tradePaths: { projectSummary, tradePaths, todayFocus },
    overview: response(overviewData, scenario),
    progress: response(progressData, scenario),
    risks: response(risksData, scenario),
    todos: response(todosData, scenario),
    weeklySummary: response(weeklySummary, scenario),
    manualBalance: response(manualBalance, scenario),
    documentsSummary: response(documentsSummary, scenario)
  };
}

module.exports = {
  buildCompatibilityMocks,
  formatDateTime
};
