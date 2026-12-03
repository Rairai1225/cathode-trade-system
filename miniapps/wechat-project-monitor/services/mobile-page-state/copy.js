const GENERIC_COPY = {
  loading: ['正在读取数据', '请稍候。'],
  partial: ['部分信息待同步', '已显示可用内容，其余信息待同步。'],
  empty: ['暂无可展示记录', '当前来源已确认暂无记录。'],
  'pending-sync': ['数据待同步', '当前还不能形成可靠判断。'],
  error: ['暂时无法读取数据', '请稍后重新进入页面查看。'],
  fallback: ['主系统数据暂未同步', '当前显示备用演示数据。'],
  ready: ['', '']
};

const PAGE_COPY = {
  home: {
    partial: ['部分信息待同步', '项目摘要已显示，部分路径、时间或责任信息待同步。'],
    'pending-sync': ['路径信息待同步', '当前还不能判断两条路径和出口影响。']
  },
  progress: {
    partial: ['部分信息待同步', '路径摘要已显示，部分节点信息待同步。'],
    empty: ['暂未建立路径进度', '当前来源已确认尚未建立路径记录。'],
    'pending-sync': ['路径进度待同步', '暂未同步到可用的路径进度。'],
    error: ['暂时无法读取路径', '请稍后重新进入路径页查看。']
  },
  'path-detail': {
    partial: ['部分信息待同步', '路径摘要已显示，节点进度待同步。'],
    empty: ['未找到路径', '当前路径不存在或已失效，请回到路径页重新查看。'],
    'pending-sync': ['节点进度待同步', '路径存在，但节点信息尚未同步。'],
    error: ['暂时无法读取路径', '请稍后返回路径页重新查看。']
  },
  risks: {
    partial: ['部分信息待同步', '提醒已显示，部分来源、路径或责任信息待补充。'],
    empty: ['暂无重点提醒', '当前来源已确认暂无需要重点关注的提醒。'],
    'pending-sync': ['提醒数据待同步', '当前还不能判断是否存在重点提醒。'],
    error: ['暂时无法读取提醒', '请稍后重新进入提醒页查看。']
  },
  alerts: {
    partial: ['部分信息待同步', '提醒已显示，部分来源、路径或责任信息待补充。'],
    empty: ['暂无重点提醒', '当前来源已确认暂无重点提醒。'],
    'pending-sync': ['提醒数据待同步', '提醒来源尚未完整同步。'],
    error: ['暂时无法读取提醒', '请稍后重新进入提醒中心查看。']
  },
  documents: {
    partial: ['部分信息待同步', '资料摘要已显示，部分分类状态待确认。'],
    empty: ['暂未建立资料清单', '当前来源已确认尚未建立资料项。'],
    'pending-sync': ['资料状态待同步', '当前不能判断资料是否齐全。'],
    error: ['暂时无法读取资料状态', '请稍后重新进入资料页查看。']
  },
  'documents-topic': {
    partial: ['部分信息待同步', '已显示可用资料分类，其余状态待同步。'],
    empty: ['当前没有已确认的资料缺口', '当前来源已确认暂无资料缺口。'],
    'pending-sync': ['资料状态待同步', '当前不能判断资料是否齐全。'],
    error: ['暂时无法读取资料状态', '请稍后重新进入资料专题查看。']
  },
  'manual-topic': {
    partial: ['部分信息待同步', '手册摘要已显示，部分余额或关联信息待同步。'],
    empty: ['暂无手册摘要', '当前来源已确认暂无可展示的手册摘要。'],
    'pending-sync': ['手册摘要待同步', '当前还不能形成手册余额判断。'],
    error: ['暂时无法读取手册摘要', '请稍后重新进入手册专题查看。']
  },
  'risk-topic': {
    partial: ['部分信息待同步', '风险摘要已显示，部分责任或影响信息待同步。'],
    empty: ['暂无重点风险', '当前来源已确认暂无重点风险。'],
    'pending-sync': ['风险信息待同步', '当前还不能判断是否存在重点风险。'],
    error: ['暂时无法读取风险信息', '请稍后重新进入风险专题查看。']
  },
  'todo-topic': {
    partial: ['部分信息待同步', '部门事项已显示，部分责任信息待同步。'],
    empty: ['暂无需要重点关注的事项', '当前来源已确认暂无部门关注事项。'],
    'pending-sync': ['部门事项待同步', '当前还不能判断部门关注事项。'],
    error: ['暂时无法读取部门事项', '请稍后重新进入部门事项专题查看。']
  },
  'weekly-topic': {
    partial: ['部分信息待同步', '已显示可用的本周摘要，其余内容待同步。'],
    empty: ['本周暂无可展示记录', '当前来源已确认本周暂无记录。'],
    'pending-sync': ['本周数据待同步', '当前还不能形成完整的周度摘要。'],
    error: ['暂时无法读取本周总结', '请稍后重新进入本周总结查看。']
  }
};

const UNKNOWN_LABELS = {
  project: '状态待确认',
  path: '路径状态待确认',
  node: '节点状态待确认',
  alert: '普通提醒',
  document: '资料状态待确认',
  exportImpact: '影响待判断'
};

const STATUS_CODE_LABELS = {
  project: {
    normal: '正常', attention: '需关注', paused: '暂停', 'high-risk': '高风险', completed: '已完成'
  },
  path: {
    'not-started': '未开始', 'in-progress': '推进中', attention: '需关注', overdue: '已超期', paused: '暂停', completed: '已完成'
  },
  node: {
    pending: '待确认', 'in-progress': '推进中', 'pending-confirm': '待确认', completed: '已完成', overdue: '已超期', paused: '暂停'
  },
  alert: {
    immediate: '立即关注', 'this-week': '本周关注', follow: '持续跟进', normal: '普通提醒'
  },
  document: {
    complete: '已齐', missing: '待补齐', 'pending-confirm': '待确认', stamping: '待盖章', archived: '已归档', attention: '需关注'
  },
  exportImpact: {
    'no-impact': '暂不影响', attention: '需关注', 'possible-impact': '可能影响', impacted: '已影响'
  }
};

const LEGACY_STATUS_LABELS = {
  warning: '需关注',
  danger: '高风险',
  blocked: '高风险',
  overdue: '已超期',
  processing: '推进中',
  pending: '待确认',
  completed: '已完成',
  success: '正常'
};

function safeDisplayText(value, fallback = '') {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text || text === 'undefined' || text === 'null' || text.includes('[object Object]')) return fallback;
    if (/^https?:\/\//i.test(text) || /(?:Error|at\s+\S+\s+\(|stack trace)/i.test(text)) return fallback;
    return text;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function isUnknownDisplayValue(value) {
  const text = safeDisplayText(value).toLowerCase();
  return !text || ['unknown', 'pending-judgment'].includes(text) || /待确认|待判断|待同步|待完善/.test(text);
}

function safeStatusLabel(kind, value, fallback) {
  if (isUnknownDisplayValue(value)) return UNKNOWN_LABELS[kind] || fallback || '待确认';
  const text = safeDisplayText(value, fallback || UNKNOWN_LABELS[kind] || '待确认');
  return (STATUS_CODE_LABELS[kind] && STATUS_CODE_LABELS[kind][text]) || LEGACY_STATUS_LABELS[text] || text;
}

function safeDepartmentLabel(value) {
  return safeDisplayText(value, '待明确');
}

function safeSuggestion(value) {
  return safeDisplayText(value, '');
}

function safeUpdatedAt(value) {
  return safeDisplayText(value, '待同步');
}

function toneForUnknown(value, currentTone = 'normal') {
  return isUnknownDisplayValue(value) ? 'neutral' : currentTone;
}

function getPageStateCopy(pageKey, stateCode) {
  const pair = (PAGE_COPY[pageKey] && PAGE_COPY[pageKey][stateCode]) || GENERIC_COPY[stateCode] || GENERIC_COPY.error;
  return { title: pair[0], description: pair[1] };
}

module.exports = {
  getPageStateCopy,
  isUnknownDisplayValue,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  safeSuggestion,
  safeUpdatedAt,
  toneForUnknown
};
