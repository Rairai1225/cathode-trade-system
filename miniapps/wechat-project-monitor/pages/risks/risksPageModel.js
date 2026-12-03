const { buildAlertsPageModel } = require('../alerts/alertsPageModel');
const { attentionLabel, suggestionText } = require('../../utils/displayCopy');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeSuggestion,
  toneForUnknown
} = require('../../services/mobile-page-state/index.js');

function toneFromAlert(alert) {
  if (alert.priority === 'P0' || alert.isOverdue || alert.tone === 'danger') {
    return 'danger';
  }

  if (alert.priority === 'P1' || alert.tone === 'warning') {
    return 'warning';
  }

  return 'normal';
}

function buildTopReminders(alerts) {
  return alerts.slice(0, 3).map((alert) => ({
    id: alert.id,
    title: safeDisplayText(alert.title, '提醒事项'),
    pathName: safeDisplayText(alert.pathName, '项目级提醒'),
    priority: alert.priority,
    severityLabel: alert.priorityLabel || attentionLabel(alert),
    departmentLabel: safeDepartmentLabel(alert.departmentLabel),
    suggestedAction: suggestionText(safeSuggestion(alert.suggestedAction)),
    updatedAt: alert.updatedAt || '',
    tone: toneForUnknown(alert.priority || alert.status, toneFromAlert(alert))
  }));
}

function buildPathReminderSummaries(alerts, tradePaths = []) {
  const pathNames = tradePaths.map((path) => path.name).filter(Boolean);

  return pathNames.map((pathName) => {
    const matched = alerts.filter((alert) => alert.pathName === pathName);
    const focusCount = matched.filter((alert) => alert.priority === 'P0' || alert.priority === 'P1').length;
    const overdueCount = matched.filter((alert) => alert.isOverdue).length;
    const first = matched[0];

    return {
      id: pathName,
      pathName,
      count: matched.length,
      focusCount,
      overdueCount,
      statusLabel: overdueCount || focusCount ? '需关注' : '平稳',
      suggestedAction: first ? suggestionText(safeSuggestion(first.suggestedAction)) : '',
      tone: overdueCount ? 'danger' : focusCount ? 'warning' : 'normal'
    };
  });
}

function buildRisksPageModel(sourceData) {
  const source = sourceData || {};
  const alertsModel = buildAlertsPageModel(source);
  const topReminders = buildTopReminders(alertsModel.allAlerts);
  const pathReminderSummaries = buildPathReminderSummaries(
    alertsModel.allAlerts,
    (source.progress && source.progress.tradePaths) || (source.overview && source.overview.tradePaths) || []
  );
  const pageState = resolveMobilePageDataState({
    pageKey: 'risks',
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
      hasUsableContent: alertsModel.allAlerts.length > 0,
      explicitEmpty: alertsModel.allAlerts.length === 0 && [source.risksData, source.todosData, source.progress].every(Boolean)
    }
  });

  return {
    header: {
      title: '提醒摘要',
      statusLabel: alertsModel.summary.highPriority ? '需关注' : '平稳',
      summary: '只看今天最需要关注的风险、超期和路径卡点。',
      updatedAt: alertsModel.header.updatedAt,
      tone: alertsModel.header.tone
    },
    summary: {
      focusCount: alertsModel.summary.highPriority,
      overdueCount: alertsModel.summary.overdue,
      totalCount: alertsModel.summary.total,
      weekFocusCount: alertsModel.summary.weekFocus,
      followCount: alertsModel.allAlerts.filter((alert) => alert.priority === 'P2' || alert.priority === 'P3').length
    },
    summaryCards: [
      { id: 'focus', label: '重点提醒', value: alertsModel.summary.highPriority, unit: '条', tone: alertsModel.summary.highPriority ? 'danger' : 'normal' },
      { id: 'overdue', label: '已超期', value: alertsModel.summary.overdue, unit: '条', tone: alertsModel.summary.overdue ? 'danger' : 'normal' },
      { id: 'week', label: '本周关注', value: alertsModel.summary.weekFocus, unit: '条', tone: alertsModel.summary.weekFocus ? 'warning' : 'normal' },
      {
        id: 'follow',
        label: '持续跟进',
        value: alertsModel.allAlerts.filter((alert) => alert.priority === 'P2' || alert.priority === 'P3').length,
        unit: '条',
        tone: 'normal'
      }
    ],
    topReminders,
    pathReminderSummaries,
    detailEntry: {
      title: '查看提醒',
      summary: '查看按类别整理的提醒。',
      route: '/pages/alerts/index',
      actionLabel: '查看提醒',
      canNavigate: pageState.showContent
    },
    updatedAt: alertsModel.header.updatedAt,
    dataState: alertsModel.dataState,
    pageState,
    boundaryNotes: []
  };
}

module.exports = {
  buildRisksPageModel
};
