const assert = require('node:assert/strict');
const test = require('node:test');

const documentsSummary = require('../../mocks/documents-summary').data;
const manualBalance = require('../../mocks/manual-balance').data;
const risksData = require('../../mocks/risks').data;
const todosData = require('../../mocks/todos').data;
const { buildTodosPageModel } = require('./todosPageModel');

function buildModel(overrides = {}) {
  return buildTodosPageModel({
    documentsSummary,
    manualBalance,
    risksData,
    todosData,
    ...overrides
  });
}

test('builds material tab as four document readiness summaries', () => {
  const model = buildModel();

  assert.equal(model.header.title, '出口前资料齐不齐');
  assert.equal(model.summaryCards.length, 4);
  assert.deepEqual(
    model.summaryCards.map((item) => item.title),
    ['出口资料', '手册资料', '质检资料', '归档资料']
  );
  assert.ok(model.summaryCards.every((item) => item.statusLabel));
  assert.ok(model.summaryCards.every((item) => Number.isInteger(item.gapCount)));
  assert.ok(model.summaryCards.every((item) => item.departmentLabel));
  assert.ok(model.summaryCards.every((item) => item.suggestionText));
  assert.ok(model.summaryCards.every((item) => item.route));
  assert.deepEqual(model.boundaryNotes, []);

  const visibleText = [
    model.header.title,
    model.header.statusLabel,
    model.header.summary,
    ...model.summaryCards.flatMap((item) => [
      item.title,
      item.statusLabel,
      item.departmentLabel,
      item.suggestionText,
      item.actionLabel
    ])
  ].join('\n');
  assert.equal(visibleText.includes('当前页面仅用于'), false);
  assert.equal(visibleText.includes('Mock'), false);
  assert.equal(visibleText.includes('P0'), false);
  assert.equal(visibleText.includes('P1'), false);
});

test('material tab does not expose todo ledger fields or sensitive document details', () => {
  const model = buildModel();

  assert.equal(Object.prototype.hasOwnProperty.call(model, 'attentionItems'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'departmentChips'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'allTodos'), false);

  const serialized = JSON.stringify(model);
  [
    '附件原文',
    '存储路径',
    '合同敏感条款',
    '真实客户订单',
    '真实合同金额',
    '真实手册号',
    '真实批次号'
  ].forEach((phrase) => {
    assert.equal(serialized.includes(phrase), false, `material tab should not include ${phrase}`);
  });
});

test('material tab stays read-only without business action wording', () => {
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
    assert.equal(serialized.includes(phrase), false, `material tab should not include ${phrase}`);
  });
});
