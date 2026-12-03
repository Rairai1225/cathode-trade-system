const {
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sortByAttention,
  toneFromStatus
} = require('../topicModelUtils');
const {
  resolveMobilePageDataState,
  safeDisplayText,
  safeStatusLabel,
  toneForUnknown
} = require('../../../services/mobile-page-state/index.js');

function textQuantity(balance) {
  if (typeof balance.quantity === 'number' || typeof balance.quantity === 'string') {
    return `${balance.quantity}${balance.unit || ''}`;
  }
  return '';
}

function buildBalanceCard(id, fallbackTitle, balance, manual) {
  if (!balance || (balance.quantity === undefined && !balance.summary && !balance.title)) return null;
  return {
    id,
    title: safeDisplayText(balance.title, fallbackTitle),
    value: textQuantity(balance),
    summary: safeDisplayText(balance.summary, '余额摘要待同步'),
    updatedAt: balance.updatedAt || manual.updatedAt || '',
    tone: toneForUnknown(manual.statusLabel || manual.status, toneFromStatus(manual.status))
  };
}

function isManualRelated(item, manualNo) {
  const text = [
    item.manualNo,
    item.type,
    item.typeLabel,
    item.title,
    item.summary,
    item.relatedNode,
    item.relatedNodeLabel
  ].filter(Boolean).join(' ');

  return Boolean(
    (manualNo && item.manualNo === manualNo) ||
    text.includes('手册') ||
    text.includes('余额') ||
    text.includes('返还')
  );
}

function buildManualTopicModel({ manualBalance, risksData, todosData }) {
  const manual = manualBalance || {};
  const dataState = pickTopicDataState([manualBalance, risksData, todosData]);
  const warnings = (manual.warningItems || []).map(normalizeBusinessItem).sort(sortByAttention);
  const relatedRisks = ((risksData && risksData.risks) || [])
    .filter((item) => isManualRelated(item, manual.manualNo))
    .map(normalizeBusinessItem)
    .sort(sortByAttention)
    .slice(0, 4);
  const confirmItems = ((todosData && todosData.todos) || [])
    .filter((item) => isManualRelated(item, manual.manualNo))
    .map(normalizeBusinessItem)
    .sort(sortByAttention)
    .slice(0, 4);
  const balanceCards = [
    buildBalanceCard('bonded-material', '保税料件余额', manual.bondedMaterialBalance, manual),
    buildBalanceCard('finished-goods', '成品余额', manual.finishedGoodsBalance, manual)
  ].filter(Boolean);
  const hasManualContent = Boolean(manual.manualId || manual.manualNo || balanceCards.length || warnings.length);
  const pageState = resolveMobilePageDataState({
    pageKey: 'manual-topic',
    resources: { manualBalance, risksData, todosData },
    context: {
      hasUsableContent: hasManualContent,
      explicitEmpty: Boolean(manualBalance && !hasManualContent),
      forcePartial: hasManualContent && (!manual.manualId || balanceCards.length < 2)
    }
  });
  const statusLabel = safeStatusLabel('document', manual.statusLabel || manual.status);

  return {
    header: {
      title: '手册余额专题',
      statusLabel,
      summary: manual.manualNo
        ? `${manual.manualNo} 的料件、成品和余额预警摘要。`
        : '当前展示手册余额内部管理摘要。',
      updatedAt: manual.updatedAt,
      tone: toneForUnknown(statusLabel, toneFromStatus(manual.status))
    },
    dataState,
    pageState,
    manualNo: safeDisplayText(manual.manualNo, '手册编号待同步'),
    balanceCards,
    warningItems: warnings,
    relatedRisks,
    confirmItems,
    boundaryNotes: [
      '本页面仅为内部管理摘要，不替代正式报关、报核、财务或税务依据。',
      buildDataModeBoundary(dataState, '手册余额专题'),
      '不提供申报、报核、外部流转、库存修改或业务数据变更能力。',
      '正式判断仍需回主系统和线下合规流程确认。'
    ]
  };
}

module.exports = {
  buildManualTopicModel
};
