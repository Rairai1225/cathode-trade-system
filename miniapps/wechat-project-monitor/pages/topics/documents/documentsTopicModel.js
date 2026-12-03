const {
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sanitizeDisplayText,
  sortByAttention,
  toneFromStatus
} = require('../topicModelUtils');
const {
  resolveMobilePageDataState,
  safeDisplayText,
  safeStatusLabel,
  toneForUnknown
} = require('../../../services/mobile-page-state/index.js');

function buildStatusGroups(source) {
  if (Array.isArray(source.statusGroups) && source.statusGroups.length) {
    return source.statusGroups.map((group) => ({
      ...group,
      title: sanitizeDisplayText(group.title),
      statusLabel: sanitizeDisplayText(group.statusLabel),
      summary: sanitizeDisplayText(group.summary),
      tone: toneFromStatus(group.status),
      items: (group.items || []).map(normalizeBusinessItem)
    }));
  }

  return [];
}

function buildCategoryCards(source) {
  if (Array.isArray(source.categorySummary) && source.categorySummary.length) {
    return source.categorySummary.map((item) => ({
      ...item,
      tone: item.missingCount ? 'warning' : 'normal'
    }));
  }

  return [];
}

function buildSummaryCards(source) {
  const fields = [
    ['total', '应归档', source.totalRequired, 'normal'],
    ['completed', '已备', source.completed, 'normal'],
    ['missing', '待补充', source.missing, source.missing > 0 ? 'warning' : 'normal']
  ];
  return fields
    .filter(([, , value]) => Number.isFinite(value) && value >= 0)
    .map(([id, label, value, tone]) => ({ id, label, value, unit: '项', tone }));
}

function buildDocumentsTopicModel(documentsSummary) {
  const source = documentsSummary || {};
  const dataState = pickTopicDataState([documentsSummary]);
  const missingItems = (source.missingItems || []).map(normalizeBusinessItem).sort(sortByAttention);
  const categoryCards = buildCategoryCards(source);
  const statusGroups = buildStatusGroups(source);
  const summaryCards = buildSummaryCards(source);
  const hasUsableContent = categoryCards.length > 0 || statusGroups.length > 0 || missingItems.length > 0;
  const hasReliableTotals = ['totalRequired', 'completed', 'missing'].every((key) => Number.isFinite(source[key]));
  const pageState = resolveMobilePageDataState({
    pageKey: 'documents-topic',
    resources: { documentsSummary },
    context: {
      hasUsableContent,
      explicitEmpty: Boolean(documentsSummary && !hasUsableContent && hasReliableTotals && source.totalRequired === 0),
      forcePartial: hasUsableContent && (!hasReliableTotals || categoryCards.length < 4)
    }
  });
  const statusLabel = safeStatusLabel('document', source.statusLabel || source.status);
  const headerSummary = hasReliableTotals
    ? `应归档 ${source.totalRequired} 项，已备 ${source.completed} 项，缺失 ${source.missing} 项。`
    : '资料数量待同步。';

  return {
    header: {
      title: '资料完整性专题',
      statusLabel,
      summary: safeDisplayText(headerSummary, '资料数量待同步。'),
      updatedAt: source.updatedAt,
      tone: toneForUnknown(statusLabel, toneFromStatus(source.status))
    },
    dataState,
    pageState,
    summaryCards,
    categoryCards,
    statusGroups,
    missingItems,
    boundaryNotes: [
      '本页面只展示资料状态、缺失项、责任部门和建议关注。',
      buildDataModeBoundary(dataState, '资料完整性专题'),
      '不展示附件原文、存储路径、合同敏感条款或真实个人信息。',
      '不替代正式单证审核、海关、财务或税务资料。'
    ]
  };
}

module.exports = {
  buildDocumentsTopicModel
};
