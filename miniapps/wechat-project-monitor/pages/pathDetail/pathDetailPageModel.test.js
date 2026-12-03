const assert = require('node:assert/strict');
const test = require('node:test');

const progress = require('../../mocks/progress').data;
const { buildPathDetailPageModel } = require('./pathDetailPageModel');

test('builds read-only path detail with node list for a valid path', () => {
  const model = buildPathDetailPageModel(progress, 'SIM-PATH-TRANSFER');

  assert.equal(model.found, true);
  assert.equal(model.path.name, '结转交付');
  assert.equal(model.path.statusLabel, '高风险');
  assert.equal(model.path.currentNode, '返还前驱体');
  assert.equal(model.path.nextNode, '正极生产');
  assert.equal(model.path.exportImpact, '可能影响');
  assert.ok(model.nodes.length >= 4 && model.nodes.length <= 6);
  assert.ok(model.nodes.every((node) => node.nodeName));
  assert.ok(model.nodes.every((node) => node.statusLabel));
  assert.ok(model.nodes.every((node) => node.suggestionText));
  assert.ok(model.nodes.every((node) => !node.suggestionText.includes('建议关注：建议关注')));
  assert.deepEqual(model.boundaryNotes, []);

  const serialized = JSON.stringify(model);
  assert.equal(serialized.includes('当前页面仅用于'), false);
  assert.equal(serialized.includes('节点明细下沉'), false);
  [
    '处理',
    '审批',
    '提交',
    '上传',
    '扫码',
    '入库',
    '出库',
    '放行'
  ].forEach((phrase) => {
    assert.equal(serialized.includes(phrase), false, `path detail should not include ${phrase}`);
  });
});

test('returns a safe empty state for an invalid path id', () => {
  const model = buildPathDetailPageModel(progress, 'unknown-path');

  assert.equal(model.found, false);
  assert.equal(model.emptyState.title, '未找到路径');
  assert.match(model.emptyState.summary, /回到路径页/);
  assert.deepEqual(model.nodes, []);
});
