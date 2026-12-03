const { normalizePath, toneFromStatus } = require('../progress/progressPageModel');
const { suggestionText } = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

function normalizeDetailNode(node, index) {
  const item = {
    ...node,
    id: node.id || node.nodeCode || `node-${index + 1}`,
    nodeName: safeDisplayText(node.nodeName || node.name, `节点 ${index + 1}`),
    statusLabel: safeStatusLabel('node', node.statusLabel || node.status),
    departmentLabel: safeDepartmentLabel(node.departmentLabel || node.department),
    sortOrder: node.sortOrder || index + 1
  };
  item.tone = toneForUnknown(item.statusLabel, node.tone || toneFromStatus(`${item.statusLabel} ${node.status || ''}`));
  const nodeSuggestion = suggestionText(safeSuggestion(item.suggestedAction || item.summary));

  return {
    id: item.id,
    nodeName: item.nodeName,
    statusLabel: item.statusLabel,
    departmentLabel: item.departmentLabel,
    tone: item.tone,
    suggestionText: nodeSuggestion,
    sortOrder: item.sortOrder
  };
}

function buildPathDetailPageModel(progress, pathId) {
  const source = progress || {};
  const paths = (Array.isArray(source.tradePaths) ? source.tradePaths : [])
    .map(normalizePath)
    .slice(0, 2);
  const selectedPath = paths.find((path) => path.stableId && path.stableId === pathId);

  if (!selectedPath) {
    const pageState = resolveMobilePageDataState({
      pageKey: 'path-detail',
      resources: { progress: source },
      context: { hasUsableContent: false, notFound: Boolean(pathId), pendingSync: !pathId }
    });
    return {
      found: false,
      header: {
        title: '查看路径',
        productName: safeDisplayText(source.productName, '产品待同步'),
        statusLabel: '未找到',
        tone: 'normal'
      },
      path: {},
      nodes: [],
      emptyState: {
        title: pageState.title,
        summary: pageState.description
      },
      pageState,
      boundaryNotes: []
    };
  }

  const nodes = (selectedPath.nodes || [])
    .map(normalizeDetailNode)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 6);
  const pageState = resolveMobilePageDataState({
    pageKey: 'path-detail',
    resources: { progress: source },
    context: {
      hasUsableContent: true,
      forcePartial: nodes.length === 0 || !selectedPath.stableId
    }
  });

  return {
    found: true,
    header: {
      title: '查看路径',
      productName: safeDisplayText(selectedPath.product || source.productName, '产品待同步'),
      statusLabel: selectedPath.statusLabel,
      tone: selectedPath.tone
    },
    path: {
      id: selectedPath.id,
      name: selectedPath.name,
      statusLabel: selectedPath.statusLabel,
      tone: selectedPath.tone,
      currentNode: selectedPath.currentNode,
      nextNode: selectedPath.nextNode,
      exportImpact: selectedPath.exportImpact,
      weeklyAction: selectedPath.weeklyAction,
      counterpart: selectedPath.counterpart
    },
    nodes,
    emptyState: null,
    pageState,
    boundaryNotes: []
  };
}

module.exports = {
  buildPathDetailPageModel
};
