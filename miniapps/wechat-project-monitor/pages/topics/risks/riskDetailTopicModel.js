const {
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sortByAttention,
  toneFromLevel
} = require('../topicModelUtils');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  safeUpdatedAt,
  toneForUnknown
} = require('../../../services/mobile-page-state/index.js');

function buildRiskDetailTopicModel({ risksData, selectedRiskId }) {
  const source = risksData || {};
  const dataState = pickTopicDataState([risksData]);
  const risks = (source.risks || []).map(normalizeBusinessItem).sort(sortByAttention);
  const topRisk = risks.find((risk) => risk.level === 'P0') || risks[0];
  const selectedRisk = selectedRiskId
    ? risks.find((risk) => risk.id === selectedRiskId)
    : topRisk;
  const found = Boolean(selectedRisk);
  const pageState = resolveMobilePageDataState({
    pageKey: 'risk-topic',
    resources: { risksData },
    context: {
      hasUsableContent: found,
      notFound: Boolean(selectedRiskId && !found),
      explicitEmpty: !selectedRiskId && risks.length === 0 && Boolean(risksData)
    }
  });
  const risk = selectedRisk || {};
  const otherRisks = found ? risks.filter((item) => item.id !== risk.id).slice(0, 4) : [];
  const statusLabel = safeStatusLabel('alert', risk.badge || risk.statusLabel || risk.status);

  return {
    found,
    header: {
      title: '风险详情专题',
      statusLabel,
      summary: safeDisplayText(risk.title, pageState.title),
      updatedAt: risk.updatedAt || source.updatedAt || '',
      tone: toneForUnknown(risk.level || risk.status, toneFromLevel(risk.level, risk.status))
    },
    dataState,
    pageState,
    selectedRisk: {
      ...risk,
      reason: safeDisplayText(risk.reason || risk.summary, '风险原因待同步'),
      scope: safeDisplayText(risk.impact, '影响范围待同步'),
      attention: safeSuggestion(risk.suggestedAction),
      sourceText: risk.sourceLabel ? `数据来源：${safeDisplayText(risk.sourceLabel, '风险摘要')}` : ''
    },
    detailRows: found ? [
      { id: 'level', label: '风险等级', value: statusLabel },
      { id: 'node', label: '所属环节', value: safeDisplayText(risk.relatedNodeLabel, '待确认') },
      { id: 'department', label: '责任部门', value: safeDepartmentLabel(risk.departmentLabel) },
      { id: 'owner', label: '责任角色', value: safeDisplayText(risk.ownerRole || risk.owner, '待明确') },
      { id: 'dueDate', label: '截止时间', value: safeDisplayText(risk.dueDate, '待同步') },
      { id: 'updatedAt', label: '更新时间', value: safeUpdatedAt(risk.updatedAt || source.updatedAt) }
    ] : [],
    otherRisks,
    boundaryNotes: [
      '本页面仅展示风险原因、影响范围和建议关注。',
      buildDataModeBoundary(dataState, '风险详情专题'),
      '本页不提供业务动作、状态变更或外部流转能力。',
      '后续跟进仍需回主系统或相关业务流程。'
    ]
  };
}

module.exports = {
  buildRiskDetailTopicModel
};
