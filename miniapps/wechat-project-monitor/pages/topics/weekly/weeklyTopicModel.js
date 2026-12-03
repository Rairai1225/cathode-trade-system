const {
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sanitizeDisplayText,
  sortByAttention
} = require('../topicModelUtils');
const { resolveMobilePageDataState } = require('../../../services/mobile-page-state/index.js');

function normalizeList(items) {
  return (items || []).map(normalizeBusinessItem).sort(sortByAttention);
}

function firstTitles(items) {
  return (items || []).slice(0, 2).map((item) => item.title).filter(Boolean);
}

function buildReportSections(model) {
  return [
    ['本周进展', firstTitles(model.completedItems)],
    ['推进中事项', firstTitles(model.inProgressItems)],
    ['新增风险', firstTitles(model.newRisks)],
    ['资料归档', model.documentArchiveSummary ? [model.documentArchiveSummary] : []],
    ['逾期事项', firstTitles(model.overdueItems)],
    ['下周重点', firstTitles(model.nextWeekFocus)],
    ['需协调事项', firstTitles(model.coordinationNeeds)]
  ].filter(([, values]) => values.length).map(([label, values]) => ({ label, values }));
}
function buildReportDraft(model) {
  const sections = buildReportSections(model);
  if (!sections.length) return '';
  return [
    '本周内部管理参考摘要：',
    ...sections.map(({ label, values }, index) => `${index + 1}. ${label}：${values.join('；')}`),
    '说明：本摘要为内部管理参考，不替代正式项目报告或业务结论。'
  ].join('\n');
}

function buildWeeklyTopicModel({ weeklySummary, todosData, risksData, documentsSummary }) {
  const weekly = weeklySummary || {};
  const docs = documentsSummary || {};
  const dataState = pickTopicDataState([weeklySummary, todosData, risksData, documentsSummary]);
  const completedItems = normalizeList(weekly.completedItems);
  const newRisks = normalizeList(weekly.newRisks || ((risksData && risksData.topRisks) || []));
  const nextWeekFocus = normalizeList(weekly.nextWeekFocus);
  const coordinationNeeds = normalizeList(weekly.coordinationNeeds);
  const todos = normalizeList((todosData && todosData.todos) || []);
  const overdueItems = todos.filter((todo) => todo.isOverdue).slice(0, 4);
  const inProgressItems = [
    ...nextWeekFocus,
    ...todos.filter((todo) => ['processing', 'pending'].includes(todo.status)).slice(0, 3)
  ].slice(0, 5);
  const hasReliableDocumentSummary = ['completed', 'totalRequired', 'missing'].every((key) => Number.isFinite(docs[key]));
  const documentArchiveSummary = hasReliableDocumentSummary
    ? `已备 ${docs.completed}/${docs.totalRequired} 项资料，缺失 ${docs.missing} 项。`
    : '';
  const hasUsableContent = [completedItems, inProgressItems, newRisks, nextWeekFocus, coordinationNeeds, overdueItems]
    .some((items) => items.length > 0) || Boolean(documentArchiveSummary);
  const pageState = resolveMobilePageDataState({
    pageKey: 'weekly-topic',
    resources: { weeklySummary, todosData, risksData, documentsSummary },
    context: {
      hasUsableContent,
      explicitEmpty: Boolean(weeklySummary && !hasUsableContent),
      forcePartial: hasUsableContent && !hasReliableDocumentSummary
    }
  });
  const model = {
    header: {
      title: '本周总结专题',
      statusLabel: overdueItems.length || newRisks.length ? '需关注' : '内部参考',
      summary: '汇总本周进展、推进中、新增风险、资料归档、逾期和下周重点。',
      updatedAt: weekly.updatedAt || docs.updatedAt,
      tone: overdueItems.length ? 'danger' : newRisks.length ? 'warning' : 'normal'
    },
    dataState,
    pageState,
    completedItems,
    inProgressItems,
    newRisks,
    documentArchiveSummary,
    documentCounts: hasReliableDocumentSummary ? [docs.completed, docs.totalRequired, docs.missing] : null,
    overdueItems,
    nextWeekFocus,
    coordinationNeeds,
    boundaryNotes: [
      '本摘要为内部管理参考，不替代正式项目报告或业务结论。',
      buildDataModeBoundary(dataState, '本周总结专题'),
      '摘要基于当前演示版数据在前端生成，不调用 AI、不调用外部服务。',
      '正式汇报仍需项目负责人结合主系统和线下资料确认。'
    ]
  };

  return {
    ...model,
    reportSections: buildReportSections(model),
    reportDraft: dataState.sourceType === 'api' ? buildReportDraft(model) : sanitizeDisplayText(buildReportDraft(model))
  };
}

module.exports = {
  buildWeeklyTopicModel
};
