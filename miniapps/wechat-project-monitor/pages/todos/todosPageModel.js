const { suggestionText } = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDisplayText,
  safeStatusLabel,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

const CATEGORY_CONFIG = {
  export: {
    title: '出口资料',
    departmentLabel: '销售 / 关务',
    suggestedAction: '确认还缺哪些出口资料。',
    route: '/pages/topics/documents/index'
  },
  manual: {
    title: '手册资料',
    departmentLabel: '关务',
    suggestedAction: '核对加工贸易手册上的剩余数量。',
    route: '/pages/topics/manual/index'
  },
  quality: {
    title: '质检资料',
    departmentLabel: '品质',
    suggestedAction: '确认质检需要哪些资料。',
    route: '/pages/topics/documents/index'
  },
  archive: {
    title: '归档资料',
    departmentLabel: '项目管理',
    suggestedAction: '查看待补资料和归档状态。',
    route: '/pages/topics/documents/index'
  }
};

function toneFromGap(gapCount, statusLabel = '') {
  if (!Number.isFinite(gapCount)) return 'neutral';
  if (gapCount > 1 || statusLabel.includes('超期')) return 'danger';
  if (gapCount > 0 || statusLabel.includes('待') || statusLabel.includes('关注')) return 'warning';
  return 'normal';
}

function buildMaterialSummaryCards(documentsSummary) {
  const source = documentsSummary || {};
  return (Array.isArray(source.categorySummary) ? source.categorySummary : [])
    .filter((item) => item && CATEGORY_CONFIG[item.id])
    .map((item) => {
      const config = CATEGORY_CONFIG[item.id];
      const hasGapCount = Number.isSafeInteger(item.missingCount) && item.missingCount >= 0;
      const statusLabel = safeStatusLabel('document', item.statusLabel);
      return {
        id: item.id,
        title: safeDisplayText(item.title, config.title),
        statusLabel,
        gapCount: hasGapCount ? item.missingCount : null,
        departmentLabel: config.departmentLabel,
        suggestionText: suggestionText(config.suggestedAction),
        route: config.route,
        actionLabel: '查看',
        updatedAt: source.updatedAt || '',
        tone: toneForUnknown(statusLabel, toneFromGap(hasGapCount ? item.missingCount : null, statusLabel))
      };
    });
}

function buildTodosPageModel(sourceData) {
  const source = sourceData || {};
  const documentsSummary = source.documentsSummary || {};
  const cards = buildMaterialSummaryCards(documentsSummary);
  const allGapCountsKnown = cards.length > 0 && cards.every((item) => Number.isFinite(item.gapCount));
  const gapTotal = allGapCountsKnown ? cards.reduce((sum, item) => sum + item.gapCount, 0) : null;
  const pageState = resolveMobilePageDataState({
    pageKey: 'documents',
    resources: {
      documentsSummary: source.documentsSummary,
      manualBalance: source.manualBalance,
      risksData: source.risksData,
      todosData: source.todosData
    },
    context: {
      hasUsableContent: cards.length > 0,
      explicitEmpty: Array.isArray(documentsSummary.categorySummary) && documentsSummary.categorySummary.length === 0,
      forcePartial: cards.length > 0 && (!allGapCountsKnown || cards.length < 4)
    }
  });
  const headerStatus = gapTotal === null
    ? '资料状态待确认'
    : gapTotal > 0 ? '需关注' : '已齐套';

  return {
    header: {
      title: '出口前资料齐不齐',
      statusLabel: headerStatus,
      summary: '查看出口、加工贸易手册、质检和归档资料的准备情况。',
      updatedAt: documentsSummary.updatedAt || '',
      tone: gapTotal === null ? 'neutral' : gapTotal > 1 ? 'warning' : 'normal'
    },
    summary: {
      categoryCount: cards.length,
      gapTotal,
      gapTotalLabel: gapTotal === null ? '待同步' : String(gapTotal)
    },
    summaryCards: cards,
    updatedAt: documentsSummary.updatedAt || '',
    dataState: documentsSummary.dataState || {},
    pageState,
    boundaryNotes: []
  };
}

module.exports = {
  buildMaterialSummaryCards,
  buildTodosPageModel
};
