const {
  attentionLabel,
  suggestionText
} = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

const LIGHT_BOUNDARY_TAGS = ['演示版', '只读', '非正式'];

function buildSuggestionText(value) {
  return suggestionText(value);
}

function toneFromStatus(status) {
  const text = String(status || '');
  if (text.includes('高风险') || text.includes('严重') || text.includes('可能影响')) return 'danger';
  if (text.includes('关注') || text.includes('预警') || text.includes('待')) return 'warning';
  if (text.includes('暂停')) return 'muted';
  return 'success';
}

function pickDashboardDataState(...sources) {
  const candidates = Array.isArray(sources[0]) ? sources[0] : sources;
  const states = candidates
    .map((source) => source && source.dataState)
    .filter(Boolean);

  if (states.some((state) => state.fallbackToMock || state.mode === 'api-fallback' || state.tone === 'warning')) {
    return {
      sourceLabel: 'Mock / 演示数据',
      bannerText: 'API 联调失败，当前使用 Mock 兜底',
      fallbackToMock: true,
      title: 'API 联调失败，当前使用 Mock 兜底',
      tone: 'warning',
      detail: '当前页面仍为只读演示视图',
    };
  }

  if (states.some((state) => state.sourceType === 'api' || state.mode === 'api' || state.tone === 'api')) {
    return {
      sourceLabel: 'API / 主系统数据',
      bannerText: '',
      fallbackToMock: false,
      title: 'API / 主系统数据',
      tone: 'api',
      detail: 'API 联调模式不代表正式微信登录',
    };
  }

  return {
    sourceLabel: '演示版',
    bannerText: '',
    fallbackToMock: false,
    title: '演示版',
    tone: 'mock',
    detail: '当前为只读演示视图'
  };
}

function normalizePath(path, index = 0) {
  const id = path.id || path.tradePathId || '';
  const statusLabel = safeStatusLabel('path', path.statusLabel || path.status, '路径状态待确认');
  const exportImpact = safeStatusLabel('exportImpact', path.exportImpact, '影响待判断');
  const route = id ? '/pages/progress/index' : '';
  return {
    id: id || `display-path-${index + 1}`,
    stableId: id,
    name: safeDisplayText(path.name, `路径 ${index + 1}`),
    product: safeDisplayText(path.product || path.productCode, ''),
    counterpart: safeDisplayText(path.counterpart || path.buyer || path.receiver, '协作方待明确'),
    statusLabel,
    tone: toneForUnknown(statusLabel, path.tone || toneFromStatus(`${statusLabel} ${exportImpact} ${path.riskLevel || ''}`)),
    currentNode: safeDisplayText(path.currentNode, '暂未同步进度'),
    nextNode: safeDisplayText(path.nextNode, '待确认'),
    riskLevel: safeDisplayText(path.riskLevel, '待确认'),
    riskLabel: safeDisplayText(path.riskLabel, '风险待确认'),
    weeklyAction: safeSuggestion(path.weeklyAction),
    exportImpact,
    departmentLabel: safeDepartmentLabel(path.departmentLabel || path.department),
    updatedAt: path.updatedAt || '',
    route,
    actionLabel: route ? '查看详情' : '',
  };
}

function pickTradePaths(overview, progress) {
  const source = (overview && Array.isArray(overview.tradePaths) && overview.tradePaths.length > 0)
    ? overview.tradePaths
    : (progress && Array.isArray(progress.tradePaths) ? progress.tradePaths : []);
  return source.map(normalizePath).slice(0, 2);
}

function buildOverallCard(overview, paths) {
  const summary = safeDisplayText(
    overview.leadershipProjectSummary || overview.projectSummary,
    '项目摘要待同步。'
  );
  const statusLabel = safeStatusLabel('project', overview.overallStatusLabel || overview.projectStatusLabel || overview.overallStatus || overview.projectStatus);
  const exportImpact = safeStatusLabel('exportImpact', overview.exportImpact);
  return {
    title: '项目状态',
    statusLabel,
    tone: toneForUnknown(statusLabel, toneFromStatus(`${overview.overallStatus || overview.projectStatus || ''} ${exportImpact}`)),
    productName: safeDisplayText(overview.productName || (paths[0] && paths[0].product), ''),
    pathCount: paths.length,
    todayFocusCount: Number.isFinite(overview.todayFocusCount) ? overview.todayFocusCount : 0,
    exportImpact,
    summary,
    updatedAt: overview.updatedAt || '',
  };
}

function normalizeFocusItem(item, index = 0) {
  const severity = item.severity || item.priority || 'P1';
  const isOverdue = Boolean(item.isOverdue);
  const severityLabel = safeStatusLabel('alert', item.severityLabel || attentionLabel({ priority: severity, isOverdue, tone: item.tone }));
  return {
    id: item.id || `focus-${index + 1}`,
    title: safeDisplayText(item.title || item.name, '重点事项'),
    pathId: item.pathId || '',
    pathName: safeDisplayText(item.pathName, '项目级提醒'),
    severity,
    severityLabel,
    tone: toneForUnknown(item.severityLabel || item.severity || item.priority, item.tone || (severity === 'P0' || isOverdue ? 'danger' : 'warning')),
    departmentLabel: safeDepartmentLabel(item.departmentLabel || item.department),
    suggestedAction: safeSuggestion(item.suggestedAction || item.suggestion),
    suggestionText: buildSuggestionText(safeSuggestion(item.suggestedAction || item.suggestion)),
    isOverdue,
    dueDate: item.dueDate || '',
    updatedAt: item.updatedAt || '',
  };
}

function buildTodayFocusItems(overview, paths) {
  const source = Array.isArray(overview.todayFocus) && overview.todayFocus.length > 0
    ? overview.todayFocus
    : (Array.isArray(overview.todayAlerts) ? overview.todayAlerts : []);

  return source.map(normalizeFocusItem).slice(0, 3);
}

function buildHomeDashboardModel({
  overview = {},
  progress = {},
  weeklySummary = {},
  manualBalance = {},
  documentsSummary = {},
} = {}) {
  const tradePathCards = pickTradePaths(overview, progress);
  const overallCard = buildOverallCard(overview, tradePathCards);
  const todayFocusItems = buildTodayFocusItems(overview, tradePathCards);
  const pageState = resolveMobilePageDataState({
    pageKey: 'home',
    resources: { overview, progress, weeklySummary, manualBalance, documentsSummary },
    context: {
      hasUsableContent: tradePathCards.length > 0,
      pendingSync: tradePathCards.length === 0,
      forcePartial: tradePathCards.some((path) => !path.stableId)
    }
  });
  overallCard.todayFocusCount = Math.min(todayFocusItems.length, 3);

  return {
    topBar: {
      title: '进料加工项目看板',
      productName: overallCard.productName || '产品待同步',
      tags: LIGHT_BOUNDARY_TAGS,
    },
    overallCard,
    tradePathCards,
    todayFocusItems,
    pageState,
  };
}

module.exports = {
  buildHomeDashboardModel,
  pickDashboardDataState,
  toneFromStatus,
};
