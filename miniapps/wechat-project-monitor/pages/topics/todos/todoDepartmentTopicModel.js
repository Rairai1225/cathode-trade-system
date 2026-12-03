const {
  buildDataModeBoundary,
  normalizeBusinessItem,
  pickTopicDataState,
  sortByAttention,
  toneFromStatus
} = require('../topicModelUtils');
const {
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  toneForUnknown
} = require('../../../services/mobile-page-state/index.js');

function groupTodosByDepartment(todos) {
  const groups = {};

  todos.forEach((todo) => {
    const key = todo.department || 'unknown';

    if (!groups[key]) {
      groups[key] = {
        department: key,
        departmentLabel: safeDepartmentLabel(todo.departmentLabel),
        todos: [],
        total: 0,
        overdue: 0,
        dueThisWeek: 0,
        focusCount: 0
      };
    }

    groups[key].todos.push(todo);
    groups[key].total += 1;

    if (todo.isOverdue) {
      groups[key].overdue += 1;
    }

    if (todo.isDueThisWeek) {
      groups[key].dueThisWeek += 1;
    }

    if (todo.level === 'P0' || todo.level === 'P1') {
      groups[key].focusCount += 1;
    }
  });

  return Object.keys(groups)
    .map((key) => ({
      ...groups[key],
      tone: groups[key].overdue ? 'danger' : groups[key].focusCount ? 'warning' : 'normal'
    }))
    .sort((a, b) => b.overdue - a.overdue || b.focusCount - a.focusCount || b.total - a.total);
}

function buildSourceSummary(todos) {
  const groups = {};

  todos.forEach((todo) => {
    const key = todo.sourceType || todo.todoType || 'unknown';
    const label = todo.sourceLabel || todo.todoTypeLabel || '其他来源';

    if (!groups[key]) {
      groups[key] = {
        id: key,
        label,
        count: 0
      };
    }

    groups[key].count += 1;
  });

  return Object.keys(groups).map((key) => groups[key]).sort((a, b) => b.count - a.count);
}

function buildTodoDepartmentTopicModel({ todosData, selectedDepartment }) {
  const source = todosData || {};
  const dataState = pickTopicDataState([todosData]);
  const todos = (source.todos || []).map(normalizeBusinessItem).sort(sortByAttention);
  const departmentGroups = groupTodosByDepartment(todos);
  const selectedGroup = selectedDepartment
    ? departmentGroups.find((group) => group.department === selectedDepartment)
    : null;
  const invalidSelection = Boolean(selectedDepartment && !selectedGroup);
  const visibleTodos = invalidSelection ? [] : (selectedGroup ? selectedGroup.todos : todos).sort(sortByAttention);
  const summary = {
    total: visibleTodos.length,
    overdue: visibleTodos.filter((todo) => todo.isOverdue).length,
    dueThisWeek: visibleTodos.filter((todo) => todo.isDueThisWeek).length,
    focusCount: visibleTodos.filter((todo) => todo.level === 'P0' || todo.level === 'P1').length
  };
  const pageState = resolveMobilePageDataState({
    pageKey: 'todo-topic',
    resources: { todosData },
    context: {
      hasUsableContent: visibleTodos.length > 0,
      notFound: invalidSelection,
      explicitEmpty: !selectedDepartment && visibleTodos.length === 0 && Boolean(todosData),
      forcePartial: visibleTodos.some((todo) => !todo.department || !todo.departmentLabel)
    }
  });
  const statusLabel = summary.overdue ? '有超期' : summary.focusCount ? '需关注' : safeStatusLabel('alert', visibleTodos.length ? '普通提醒' : 'unknown');

  return {
    header: {
      title: selectedGroup ? `${selectedGroup.departmentLabel}待办详情` : '部门待办详情',
      statusLabel,
      summary: selectedGroup
        ? `${selectedGroup.departmentLabel}当前 ${summary.total} 项待办。`
        : '按部门查看待办数量、来源和建议关注。',
      updatedAt: source.updatedAt || (source.todoSummary && source.todoSummary.updatedAt),
      tone: toneForUnknown(statusLabel, summary.overdue ? 'danger' : summary.focusCount ? 'warning' : 'normal')
    },
    dataState,
    pageState,
    summaryCards: visibleTodos.length ? [
      { id: 'total', label: '待办数量', value: summary.total, unit: '项', tone: 'normal' },
      { id: 'overdue', label: '超期数量', value: summary.overdue, unit: '项', tone: summary.overdue ? 'danger' : 'normal' },
      { id: 'due-week', label: '本周到期', value: summary.dueThisWeek, unit: '项', tone: summary.dueThisWeek ? 'warning' : 'normal' },
      { id: 'focus', label: '重点提醒', value: summary.focusCount, unit: '项', tone: summary.focusCount ? 'warning' : 'normal' }
    ] : [],
    departmentGroups,
    selectedDepartment: selectedGroup || null,
    sourceSummary: buildSourceSummary(visibleTodos),
    visibleTodos,
    boundaryNotes: [
      '本页面仅作查看和提醒，需回主系统或相关线下流程跟进。',
      buildDataModeBoundary(dataState, '部门待办详情'),
      '本页不提供业务动作、状态变更、资料变更或外部流转能力。',
      '待办来源用于辅助判断，不替代正式业务流程。'
    ]
  };
}

module.exports = {
  buildTodoDepartmentTopicModel
};
