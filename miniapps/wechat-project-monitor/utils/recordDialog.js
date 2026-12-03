const { preserveScrollOnReturn } = require('./pageScroll');
const { buildPathDetailPageModel } = require('../pages/pathDetail/pathDetailPageModel');

function field(label, value, authored = false) {
  return { label, value, authored };
}

function deliveryDetails(row, progress) {
  const detail = buildPathDetailPageModel(progress, row.stableId);
  const path = detail.found ? detail.path : row;
  return {
    title: row.name,
    authoredTitle: true,
    status: path.statusLabel,
    rows: [
      field('往来单位', path.counterpart, true),
      field('目前进展', path.currentNode, true),
      field('下一步', path.nextNode, true),
      field('出口影响', path.exportImpact),
      field('本周要办的事', path.weeklyAction, true)
    ],
    steps: detail.nodes
  };
}

function documentDetails(row, source) {
  const category = ((source && source.categorySummary) || []).find((item) => item.id === row.id);
  const total = category && category.totalCount;
  return {
    title: row.title,
    status: row.statusLabel,
    rows: [
      field('所需资料数', Number.isSafeInteger(total) && total >= 0 ? total : '待确认'),
      field('待补资料数', row.gapCount === null ? '待确认' : row.gapCount),
      field('责任部门', row.departmentLabel),
      field('建议', row.suggestionText),
      field('更新时间', row.updatedAt)
    ],
    topic: { route: row.route, navigationType: 'navigateTo' }
  };
}

function alertDetails(row) {
  return {
    title: row.title,
    authoredTitle: true,
    status: row.priorityLabel,
    rows: [
      field('提醒类别', row.typeLabel),
      field('事项说明', row.summary, true),
      field('责任部门', row.departmentLabel),
      field('建议', row.suggestedAction, true),
      field('更新时间', row.updatedAt)
    ],
    topic: { route: row.route, navigationType: row.navigationType }
  };
}

function openRecord(page, id, record) {
  if (!id || page.data.recordDialog) return;
  page.setData({
    activeRecordId: id,
    lastRecordId: '',
    recordVisible: true,
    recordDialog: { ...record, rows: record.rows.filter((item) => item.value !== '' && item.value != null) }
  });
}

const recordDialogMethods = {
  closeRecord() {
    this.setData({ recordVisible: false });
  },

  openRelatedTopic() {
    const topic = this.data.recordDialog && this.data.recordDialog.topic;
    if (!topic || !topic.route || !this.data.recordVisible) return;
    this.topicAfterRecordClose = topic;
    this.closeRecord();
  },

  onRecordClosed() {
    if (!this.data.recordDialog) return;
    const topic = this.topicAfterRecordClose;
    this.topicAfterRecordClose = null;
    this.setData({
      lastRecordId: this.data.activeRecordId,
      activeRecordId: '',
      recordVisible: false,
      recordDialog: null
    });
    if (!topic) return;
    if (topic.navigationType === 'switchTab') {
      wx.switchTab({ url: topic.route });
    } else {
      wx.navigateTo({ url: topic.route, success: () => preserveScrollOnReturn(this) });
    }
  }
};

module.exports = { alertDetails, deliveryDetails, documentDetails, openRecord, recordDialogMethods };
