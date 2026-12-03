const { suggestionText } = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

function toneFromStatus(status) {
  const text = String(status || '');
  if (['danger', 'overdue', 'blocked'].includes(status) || text.includes('高风险') || text.includes('可能影响')) {
    return 'danger';
  }

  if (['warning', 'pending', 'processing'].includes(status) || text.includes('关注') || text.includes('待')) {
    return 'warning';
  }

  return 'normal';
}

function normalizeNode(node, index) {
  const statusLabel = safeStatusLabel('node', node.statusLabel || node.status);
  return {
    id: node.id || node.nodeCode || `node-${index + 1}`,
    nodeName: safeDisplayText(node.nodeName || node.name, `节点 ${index + 1}`),
    statusLabel,
    tone: toneForUnknown(statusLabel, node.tone || toneFromStatus(`${statusLabel} ${node.status || ''}`)),
    departmentLabel: safeDepartmentLabel(node.departmentLabel || node.department),
    dueDate: node.dueDate || '',
    isCurrent: Boolean(node.isCurrent),
    isOverdue: Boolean(node.isOverdue),
    suggestedAction: safeSuggestion(node.suggestedAction),
    sortOrder: node.sortOrder || index + 1,
  };
}

function normalizePath(path, index = 0) {
  const nodes = Array.isArray(path.nodes)
    ? path.nodes.map(normalizeNode).sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 6)
    : [];
  const stableId = path.id || path.tradePathId || '';
  const statusLabel = safeStatusLabel('path', path.statusLabel || path.status);
  const exportImpact = safeStatusLabel('exportImpact', path.exportImpact);

  return {
    id: stableId || `display-path-${index + 1}`,
    stableId,
    name: safeDisplayText(path.name, `路径 ${index + 1}`),
    product: safeDisplayText(path.product || path.productCode, ''),
    counterpart: safeDisplayText(path.counterpart || path.buyer || path.receiver, '协作方待明确'),
    statusLabel,
    tone: toneForUnknown(statusLabel, path.tone || toneFromStatus(`${statusLabel} ${exportImpact} ${path.riskLevel || ''}`)),
    currentNode: safeDisplayText(path.currentNode || (nodes.find((node) => node.isCurrent) || nodes[0] || {}).nodeName, '暂未同步进度'),
    nextNode: safeDisplayText(path.nextNode || (nodes.find((node) => !node.isCurrent && node.tone !== 'normal') || nodes[1] || {}).nodeName, '待确认'),
    exportImpact,
    weeklyAction: safeSuggestion(path.weeklyAction),
    riskLevel: safeDisplayText(path.riskLevel, '待确认'),
    departmentLabel: safeDepartmentLabel(path.departmentLabel),
    updatedAt: path.updatedAt || '',
    nodes,
    route: stableId ? `/pages/pathDetail/index?pathId=${encodeURIComponent(stableId)}` : '',
    actionLabel: stableId ? '查看办理步骤' : ''
  };
}

function pickSelectedPath(paths, selectedPathId) {
  if (selectedPathId) {
    const matched = paths.find((path) => path.id === selectedPathId);
    if (matched) return matched;
  }

  return (
    paths.find((path) => path.tone === 'danger') ||
    paths.find((path) => path.tone === 'warning') ||
    paths[0] ||
    {}
  );
}

function buildProgressPageModel(progress, options = {}) {
  const source = progress || {};
  const dataState = source.dataState || {};
  const tradePaths = (Array.isArray(source.tradePaths) ? source.tradePaths : [])
    .map(normalizePath)
    .slice(0, 2);
  const selectedPath = pickSelectedPath(tradePaths, options.selectedPathId);
  const pathSummaries = tradePaths.map(({ nodes, ...path }) => ({
    ...path,
    suggestionText: suggestionText(path.weeklyAction)
  }));
  const pageState = resolveMobilePageDataState({
    pageKey: 'progress',
    resources: { progress: source },
    context: {
      hasUsableContent: pathSummaries.length > 0,
      explicitEmpty: Array.isArray(source.tradePaths) && source.tradePaths.length === 0,
      forcePartial: pathSummaries.some((path) => !path.stableId)
    }
  });

  return {
    header: {
      title: '按交付方式查看进度',
      productName: safeDisplayText(source.productName || selectedPath.product, '产品待同步'),
      statusLabel: safeStatusLabel('project', source.statusLabel || source.overallStatus),
      summary: '查看直接出口和境内结转交付分别办到了哪一步。',
      updatedAt: source.updatedAt || selectedPath.updatedAt || '',
      tone: toneForUnknown(source.statusLabel, toneFromStatus(source.status || source.statusLabel || selectedPath.statusLabel)),
    },
    productName: safeDisplayText(source.productName || selectedPath.product, '产品待同步'),
    pathSummaries,
    defaultFocusPath: selectedPath,
    updatedAt: source.updatedAt || selectedPath.updatedAt || '',
    boundaryNotes: [],
    pageState
  };
}

module.exports = {
  buildProgressPageModel,
  normalizePath,
  toneFromStatus
};
