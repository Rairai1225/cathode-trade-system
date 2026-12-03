const {
  pickTopicDataState,
  sortByAttention,
  toneFromLevel
} = require('../topics/topicModelUtils');
const { suggestionText } = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

const CATEGORY_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'risk', label: '风险' },
  { id: 'todo', label: '待办' },
  { id: 'documents', label: '资料' },
  { id: 'manual', label: '手册' },
  { id: 'progress', label: '进度' },
  { id: 'coordination', label: '协调事项' }
];

const PRIORITY_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'P0', label: '立即关注' },
  { id: 'P1', label: '本周关注' },
  { id: 'P2', label: '持续跟进' }
];

const TYPE_LABELS = {
  risk: '风险',
  todo: '待办',
  documents: '资料',
  manual: '手册',
  progress: '进度',
  coordination: '协调事项'
};

const PRIORITY_LABELS = {
  P0: '立即关注',
  P1: '本周关注',
  P2: '持续跟进',
  P3: '普通提醒'
};

function normalizePriority(item, fallback = 'P3') {
  if (item && ['P0', 'P1', 'P2', 'P3'].includes(item.level)) {
    return item.level;
  }

  if (item && item.isOverdue) {
    return 'P0';
  }

  if (item && ['danger', 'overdue', 'blocked'].includes(item.status)) {
    return 'P0';
  }

  if (item && ['warning', 'pending', 'processing'].includes(item.status)) {
    return 'P1';
  }

  return fallback;
}

function buildRoute(type, item) {
  if (type === 'risk') {
    if (!item.id) return { route: '', navigationType: '' };
    return {
      route: `/pages/topics/risks/index?id=${encodeURIComponent(item.id)}`,
      navigationType: 'navigateTo'
    };
  }

  if (type === 'todo') {
    if (!item.department) return { route: '', navigationType: '' };
    return {
      route: `/pages/topics/todos/index?department=${encodeURIComponent(item.department)}`,
      navigationType: 'navigateTo'
    };
  }

  if (type === 'documents') {
    return {
      route: '/pages/topics/documents/index',
      navigationType: 'navigateTo'
    };
  }

  if (type === 'manual') {
    return {
      route: '/pages/topics/manual/index',
      navigationType: 'navigateTo'
    };
  }

  if (type === 'progress') {
    return {
      route: '/pages/progress/index',
      navigationType: 'switchTab'
    };
  }

  return {
    route: '/pages/topics/weekly/index',
    navigationType: 'navigateTo'
  };
}

function boundaryTextForType(type) {
  if (type === 'manual') {
    return '只读提醒，手册摘要不替代正式报关、报核、财务或税务依据。';
  }

  if (type === 'documents') {
    return '只读提醒，仅为内部资料完整性提醒，不展示附件原文、存储路径或敏感条款。';
  }

  return '只读提醒，后续跟进需回主系统或相关业务流程。';
}

function buildAlert(type, item, options = {}) {
  const alertType = item.primaryType || options.primaryType || type;
  const priority = options.priority || normalizePriority(item, options.fallbackPriority);
  const routeInfo = buildRoute(alertType, item || {});
  const isOverdue = Boolean(item && item.isOverdue) || ['overdue', 'blocked'].includes(item && item.status);

  return {
    id: options.id || item.alertId || `${alertType}-${item.id || item.nodeCode || item.title}`,
    alertId: item.alertId || options.alertId || '',
    sourceType: item.sourceType || options.sourceType || '',
    sourceId: item.sourceId || options.sourceId || '',
    primaryType: alertType,
    type: alertType,
    typeLabel: TYPE_LABELS[alertType],
    priority,
    priorityLabel: PRIORITY_LABELS[priority] || '普通提示',
    title: safeDisplayText(item.title || item.nodeName, '提醒事项'),
    pathName: safeDisplayText(item.pathName || options.pathName, '项目级提醒'),
    moduleLabel: options.moduleLabel || item.relatedNodeLabel || item.typeLabel || TYPE_LABELS[alertType],
    departmentLabel: safeDepartmentLabel(item.departmentLabel || options.departmentLabel),
    suggestedAction: suggestionText(safeSuggestion(item.suggestedAction || options.suggestedAction)),
    updatedAt: item.updatedAt || options.updatedAt || '',
    sourceLabel: options.sourceLabel || item.sourceLabel || item.todoTypeLabel || TYPE_LABELS[alertType],
    isOverdue,
    isDueThisWeek: Boolean(item.isDueThisWeek || options.isDueThisWeek),
    summary: item.summary || options.summary || '',
    route: routeInfo.route,
    navigationType: routeInfo.navigationType,
    canNavigate: Boolean(routeInfo.route),
    tone: toneForUnknown(item.level || item.status, toneFromLevel(priority, isOverdue ? 'overdue' : item.status)),
    boundaryText: boundaryTextForType(alertType),
    sortOrder: item.sortOrder || options.sortOrder || 999
  };
}

function shouldIncludeRisk(risk) {
  return (
    Boolean(risk.alertId) ||
    risk.level === 'P0' ||
    risk.level === 'P1' ||
    risk.isOverdue ||
    risk.needExecutiveAttention ||
    ['danger', 'overdue', 'blocked', 'warning'].includes(risk.status)
  );
}

function buildRiskAlerts(risksData) {
  return ((risksData && risksData.risks) || [])
    .filter(shouldIncludeRisk)
    .map((risk) => buildAlert('risk', risk, {
      sourceLabel: '风险摘要',
      moduleLabel: risk.relatedNodeLabel || risk.typeLabel
    }));
}

function shouldIncludeTodo(todo) {
  return (
    Boolean(todo.alertId) ||
    todo.level === 'P0' ||
    todo.level === 'P1' ||
    todo.isOverdue ||
    todo.isDueThisWeek ||
    todo.needExecutiveAttention
  );
}

function buildTodoAlerts(todosData) {
  return ((todosData && todosData.todos) || [])
    .filter(shouldIncludeTodo)
    .map((todo) => buildAlert('todo', todo, {
      sourceLabel: todo.sourceLabel || todo.todoTypeLabel || '待办摘要',
      moduleLabel: todo.pathName || todo.todoTypeLabel,
      isDueThisWeek: todo.isDueThisWeek
    }));
}

function buildDocumentAlerts(documentsSummary) {
  const source = documentsSummary || {};
  const missingItems = (source.missingItems || []).map((item) => buildAlert('documents', item, {
    priority: item.status === 'overdue' ? 'P1' : 'P2',
    sourceLabel: '资料完整性摘要',
    moduleLabel: '资料缺口'
  }));
  const statusGroupAlerts = (source.statusGroups || [])
    .filter((group) => ['missing', 'stamping'].includes(group.id) && group.count > 0)
    .map((group) => buildAlert('documents', {
      alertId: group.alertId,
      primaryType: group.primaryType,
      sourceType: 'documentStatusGroup',
      sourceId: group.id,
      id: group.id,
      title: group.title,
      status: group.status,
      statusLabel: group.statusLabel,
      summary: group.summary,
      updatedAt: group.updatedAt
    }, {
      priority: group.id === 'missing' ? 'P2' : 'P3',
      sourceLabel: '资料状态摘要',
      moduleLabel: '资料完整性'
    }));

  return [...missingItems, ...statusGroupAlerts];
}

function buildManualAlerts(manualBalance) {
  const source = manualBalance || {};
  const warnings = (source.warningItems || []).map((item) => buildAlert('manual', item, {
    sourceLabel: '手册余额摘要',
    moduleLabel: item.relatedNodeLabel || '手册余额'
  }));

  if (source.status && source.status !== 'normal' && !warnings.length) {
    warnings.push(buildAlert('manual', {
      id: 'manual-status',
      title: `${source.manualNo || '当前手册'}状态需关注`,
      status: source.status,
      statusLabel: source.statusLabel,
      summary: '手册状态存在待确认事项，请结合主系统摘要查看。',
      updatedAt: source.updatedAt
    }, {
      priority: source.status === 'warning' ? 'P1' : 'P2',
      sourceLabel: '手册状态摘要',
      moduleLabel: '手册余额'
    }));
  }

  return warnings;
}

function shouldIncludeProgressNode(node) {
  return (
    node.isCurrent ||
    node.isOverdue ||
    ['warning', 'danger', 'blocked', 'overdue'].includes(node.status)
  );
}

function buildProgressAlerts(progress) {
  if (progress && Array.isArray(progress.tradePaths) && progress.tradePaths.length > 0) {
    return progress.tradePaths
      .filter((path) => path.status === '高风险' || path.status === '需关注' || path.exportImpact !== '否')
      .map((path, index) => buildAlert('progress', {
        id: path.id || `path-${index + 1}`,
        alertId: path.alertId,
        primaryType: path.primaryType,
        sourceType: path.sourceType,
        sourceId: path.sourceId,
        title: `${path.name}${path.currentNode}需关注`,
        level: path.status === '高风险' || path.riskLevel === '高' ? 'P0' : 'P1',
        status: path.status === '高风险' ? 'danger' : 'warning',
        summary: path.weeklyAction,
        pathName: path.name,
        departmentLabel: path.departmentLabel,
        suggestedAction: path.weeklyAction,
        updatedAt: path.updatedAt
      }, {
        sourceLabel: '路径进度摘要',
        moduleLabel: path.currentNode,
        pathName: path.name,
        isDueThisWeek: true,
        sortOrder: index + 1
      }));
  }

  return ((progress && progress.nodes) || [])
    .filter(shouldIncludeProgressNode)
    .map((node) => buildAlert('progress', {
      ...node,
      id: node.id || node.nodeCode,
      title: `${node.nodeName}节点需关注`,
      level: node.isOverdue ? 'P1' : node.status === 'warning' ? 'P2' : undefined,
      summary: node.summary
    }, {
      sourceLabel: '主链路进度摘要',
      moduleLabel: node.nodeName,
      pathName: node.pathName || '',
      isDueThisWeek: node.isCurrent
    }));
}

function buildCoordinationAlerts(overview, weeklySummary) {
  const items = [
    ...((overview && overview.coordinationItems) || []),
    ...((weeklySummary && weeklySummary.coordinationNeeds) || [])
  ];

  return items.map((item, index) => buildAlert('coordination', {
    ...item,
    id: item.id || `coordination-${index + 1}`,
    level: item.level || 'P1'
  }, {
    sourceLabel: '协调事项摘要',
    moduleLabel: item.relatedNodeLabel || '跨部门协调',
    isDueThisWeek: true
  }));
}

function alertPriorityRank(priority) {
  return { P0: 0, P1: 1, P2: 2, P3: 3 }[priority] ?? 9;
}

function sortAlerts(a, b) {
  const priorityDiff = alertPriorityRank(a.priority) - alertPriorityRank(b.priority);

  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  if (a.isOverdue !== b.isOverdue) {
    return a.isOverdue ? -1 : 1;
  }

  return sortByAttention(a, b);
}

function dedupeAlerts(alerts) {
  const seen = new Set();

  return alerts.filter((alert) => {
    const key = alert.alertId || alert.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getFilterLabel(filters) {
  const category = CATEGORY_FILTERS.find((item) => item.id === filters.category);
  const priority = PRIORITY_FILTERS.find((item) => item.id === filters.priority);

  if (priority && priority.id !== 'all') {
    return `${priority.label} 提醒`;
  }

  if (category && category.id !== 'all') {
    return `${category.label}提醒`;
  }

  return '重点提醒';
}

function filterAlerts(alerts, filters) {
  return alerts.filter((alert) => {
    const categoryMatched = filters.category === 'all' || alert.type === filters.category;
    const priorityMatched = filters.priority === 'all' || alert.priority === filters.priority;

    return categoryMatched && priorityMatched;
  });
}

function buildSummary(alerts) {
  const highPriority = alerts.filter((alert) => alert.priority === 'P0' || alert.priority === 'P1' || alert.isOverdue).length;
  const overdue = alerts.filter((alert) => alert.isOverdue).length;
  const weekFocus = alerts.filter((alert) => alert.isDueThisWeek || alert.priority === 'P0' || alert.priority === 'P1').length;

  return {
    total: alerts.length,
    highPriority,
    overdue,
    weekFocus
  };
}

function buildSummaryCards(summary) {
  return [
    { id: 'total', label: '总提醒', value: summary.total, unit: '条', tone: 'normal' },
    { id: 'high', label: '重点提醒', value: summary.highPriority, unit: '条', tone: summary.highPriority ? 'danger' : 'normal' },
    { id: 'overdue', label: '已超期', value: summary.overdue, unit: '条', tone: summary.overdue ? 'danger' : 'normal' },
    { id: 'week', label: '本周关注', value: summary.weekFocus, unit: '条', tone: summary.weekFocus ? 'warning' : 'normal' }
  ];
}

function buildFocusHighlights(alerts, summary) {
  const priorityAlert = alerts.find((alert) => alert.priority === 'P0' || alert.priority === 'P1');
  const overdueAlert = alerts.find((alert) => alert.isOverdue);
  const nodeAlert = alerts.find((alert) => alert.type === 'progress' && (alert.isOverdue || alert.priority === 'P0' || alert.priority === 'P1'));

  return [
    {
      id: 'priority',
      title: '马上要看',
      count: summary.highPriority,
      alertTitle: priorityAlert && priorityAlert.title,
      summary: priorityAlert ? '先看：{0}' : '当前暂无重点提醒。',
      tone: summary.highPriority ? 'danger' : 'normal'
    },
    {
      id: 'overdue',
      title: '已超期',
      count: summary.overdue,
      alertTitle: overdueAlert && overdueAlert.title,
      summary: overdueAlert ? '已超期：{0}' : '当前暂无超期提醒。',
      tone: summary.overdue ? 'danger' : 'normal'
    },
    {
      id: 'key-node',
      title: '关键节点',
      value: nodeAlert ? nodeAlert.moduleLabel : '交付进度',
      alertTitle: nodeAlert && nodeAlert.title,
      summary: nodeAlert ? '交付提醒：{0}' : '目前没有需要优先处理的交付提醒。',
      tone: nodeAlert ? nodeAlert.tone : 'normal'
    }
  ];
}

function latestUpdatedAt(source) {
  return [
    source.overview && source.overview.updatedAt,
    source.progress && source.progress.updatedAt,
    source.risksData && source.risksData.updatedAt,
    source.todosData && source.todosData.updatedAt,
    source.manualBalance && source.manualBalance.updatedAt,
    source.documentsSummary && source.documentsSummary.updatedAt,
    source.weeklySummary && source.weeklySummary.updatedAt
  ].filter(Boolean)[0] || '';
}

function buildAlertsPageModel(sourceData, filters = {}) {
  const source = sourceData || {};
  const activeFilters = {
    category: filters.category || 'all',
    priority: filters.priority || 'all'
  };
  const dataState = pickTopicDataState([
    source.overview,
    source.progress,
    source.risksData,
    source.todosData,
    source.manualBalance,
    source.documentsSummary,
    source.weeklySummary
  ]);
  const allAlerts = dedupeAlerts([
    ...buildRiskAlerts(source.risksData),
    ...buildTodoAlerts(source.todosData),
    ...buildDocumentAlerts(source.documentsSummary),
    ...buildManualAlerts(source.manualBalance),
    ...buildProgressAlerts(source.progress),
    ...buildCoordinationAlerts(source.overview, source.weeklySummary)
  ]).sort(sortAlerts);
  const visibleAlerts = filterAlerts(allAlerts, activeFilters);
  const summary = buildSummary(allAlerts);
  const pageState = resolveMobilePageDataState({
    pageKey: 'alerts',
    resources: {
      overview: source.overview,
      progress: source.progress,
      risksData: source.risksData,
      todosData: source.todosData,
      manualBalance: source.manualBalance,
      documentsSummary: source.documentsSummary,
      weeklySummary: source.weeklySummary
    },
    context: {
      hasUsableContent: allAlerts.length > 0,
      explicitEmpty: allAlerts.length === 0 && [source.risksData, source.todosData, source.progress].every(Boolean)
    }
  });

  return {
    header: {
      title: '提醒中心',
      statusLabel: summary.highPriority ? '需关注' : '只读提醒',
      summary: '查看今天需要跟进的进度、资料和出口准备事项。',
      updatedAt: latestUpdatedAt(source),
      tone: summary.overdue || allAlerts.some((alert) => alert.priority === 'P0') ? 'danger' : summary.highPriority ? 'warning' : 'normal'
    },
    filters: activeFilters,
    dataState,
    pageState,
    summary,
    summaryCards: buildSummaryCards(summary),
    focusHighlights: buildFocusHighlights(allAlerts, summary),
    categoryFilters: CATEGORY_FILTERS.map((item) => ({
      ...item,
      active: item.id === activeFilters.category
    })),
    priorityFilters: PRIORITY_FILTERS.map((item) => ({
      ...item,
      active: item.id === activeFilters.priority
    })),
    allAlerts,
    visibleAlerts,
    emptyText: `当前暂无${getFilterLabel(activeFilters)}。`,
    boundaryNotes: []
  };
}

function buildAlertCenterSummary(sourceData) {
  const model = buildAlertsPageModel(sourceData);

  return {
    title: '提醒中心',
    total: model.summary.total,
    highPriority: model.summary.highPriority,
    overdue: model.summary.overdue,
    weekFocus: model.summary.weekFocus,
    statusLabel: model.summary.highPriority ? '需关注' : '暂无重点提醒',
    summary: `共 ${model.summary.total} 条提醒，重点提醒 ${model.summary.highPriority} 条，已超期 ${model.summary.overdue} 条。`,
    route: '/pages/alerts/index',
    tone: model.header.tone,
    updatedAt: model.header.updatedAt
  };
}

module.exports = {
  buildAlertCenterSummary,
  buildAlertsPageModel,
  sortAlerts
};
