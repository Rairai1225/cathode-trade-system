const assert = require('node:assert/strict');
const test = require('node:test');

const overview = require('../../mocks/overview').data;
const progress = require('../../mocks/progress').data;
const risksData = require('../../mocks/risks').data;
const todosData = require('../../mocks/todos').data;
const manualBalance = require('../../mocks/manual-balance').data;
const documentsSummary = require('../../mocks/documents-summary').data;
const weeklySummary = require('../../mocks/weekly-summary').data;
const { buildRisksPageModel } = require('./risksPageModel');

function buildModel(overrides = {}) {
  return buildRisksPageModel({
    overview,
    progress,
    risksData,
    todosData,
    manualBalance,
    documentsSummary,
    weeklySummary,
    ...overrides
  });
}

test('builds reminder tab as a compact leadership summary', () => {
  const model = buildModel();

  assert.equal(model.header.title, '提醒摘要');
  assert.equal(model.summary.focusCount > 0, true);
  assert.equal(model.summary.overdueCount > 0, true);
  assert.ok(model.topReminders.length > 0);
  assert.ok(model.topReminders.length <= 3);
  assert.equal(model.pathReminderSummaries.length, 2);
  assert.deepEqual(
    model.pathReminderSummaries.map((item) => item.pathName),
    ['直接出口', '结转交付']
  );
  assert.equal(model.detailEntry.route, '/pages/alerts/index');
  assert.equal(model.detailEntry.actionLabel, '查看提醒');

  const visibleText = [
    model.header.title,
    model.header.statusLabel,
    model.header.summary,
    ...model.summaryCards.flatMap((item) => [item.label, String(item.value), item.unit]),
    ...model.topReminders.flatMap((item) => [
      item.title,
      item.pathName,
      item.severityLabel,
      item.departmentLabel,
      item.suggestedAction
    ]),
    ...model.pathReminderSummaries.flatMap((item) => [
      item.pathName,
      item.statusLabel,
      item.suggestedAction
    ]),
    model.detailEntry.title,
    model.detailEntry.summary,
    model.detailEntry.actionLabel
  ].join('\n');
  ['P0', 'P1', 'P2', 'P3', 'P0/P1', 'warning', 'overdue'].forEach((phrase) => {
    assert.equal(visibleText.includes(phrase), false, `reminder tab visible model should not include ${phrase}`);
  });
  ['立即关注', '本周关注', '持续跟进', '已超期'].forEach((phrase) => {
    assert.equal(visibleText.includes(phrase), true, `reminder tab should include ${phrase}`);
  });
});

test('reminder tab does not expose ledger-style risk detail by default', () => {
  const model = buildModel();

  assert.equal(Object.prototype.hasOwnProperty.call(model, 'allRisks'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'levelCards'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'typeSummaries'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'auxiliarySummaries'), false);
});

test('reminder tab copy stays read-only and avoids write-action wording', () => {
  const model = buildModel();
  const serialized = JSON.stringify(model);

  [
    '处理',
    '完成',
    '关闭',
    '审批',
    '提交',
    '上传',
    '扫码',
    '入库',
    '出库',
    '放行'
  ].forEach((phrase) => {
    assert.equal(serialized.includes(phrase), false, `reminder tab should not include ${phrase}`);
  });
});
