const assert = require('node:assert/strict');
const test = require('node:test');

const progress = require('../../mocks/progress').data;
const { buildProgressPageModel } = require('./progressPageModel');

test('builds progress page model as a two-path view', () => {
  const model = buildProgressPageModel(progress);

  assert.equal(model.header.title, '按交付方式查看进度');
  assert.equal(model.productName, 'NCM-D01');
  assert.equal(model.pathSummaries.length, 2);
  assert.deepEqual(
    model.pathSummaries.map((item) => item.name),
    ['直接出口', '结转交付']
  );
  assert.ok(model.pathSummaries.every((item) => item.currentNode));
  assert.ok(model.pathSummaries.every((item) => item.nextNode));
  assert.ok(model.pathSummaries.every((item) => item.weeklyAction));
  assert.ok(model.pathSummaries.every((item) => item.exportImpact));
  assert.ok(model.pathSummaries.every((item) => item.route && item.route.includes('/pages/pathDetail/index')));
  assert.equal(Array.isArray(model.pathNodes), false);
  assert.equal(model.header.statusLabel, '需关注');
  assert.equal(model.updatedAt, '2034-04-26 09:30');
});

test('keeps path tab summary-only and read-only', () => {
  const model = buildProgressPageModel(progress);

  assert.equal(model.defaultFocusPath.id, 'SIM-PATH-TRANSFER');
  assert.equal(model.defaultFocusPath.currentNode, '返还前驱体');
  assert.equal(model.defaultFocusPath.exportImpact, '可能影响');
  assert.deepEqual(model.boundaryNotes, []);
  assert.ok(model.boundaryNotes.every((note) => !note.includes('入库')));
  assert.ok(model.boundaryNotes.every((note) => !note.includes('出库')));
  assert.ok(model.boundaryNotes.every((note) => !note.includes('审批')));
  assert.ok(model.pathSummaries.every((path) => !Object.prototype.hasOwnProperty.call(path, 'nodes')));
});

test('uses API data mode wording without claiming formal login', () => {
  const model = buildProgressPageModel({
    ...progress,
    dataState: {
      sourceLabel: 'API / 主系统数据',
      fallbackToMock: false
    }
  });

  assert.equal(Object.prototype.hasOwnProperty.call(model, 'dataState'), false);
  assert.deepEqual(model.boundaryNotes, []);
  assert.equal(JSON.stringify(model).includes('正式微信登录'), false);
  assert.equal(JSON.stringify(model).includes('当前数据为 Mock 演示数据'), false);
});
