const assert = require('node:assert/strict');
const test = require('node:test');

const documentsSummary = require('../../../mocks/documents-summary').data;
const { buildDocumentsTopicModel } = require('./documentsTopicModel');

test('builds documents topic with categories and status groups', () => {
  const model = buildDocumentsTopicModel(documentsSummary);

  assert.equal(model.header.title, '资料完整性专题');
  assert.equal(model.summaryCards.length, 3);
  assert.deepEqual(
    model.categoryCards.map((item) => item.title),
    ['出口资料', '手册资料', '质检资料', '归档资料']
  );
  assert.ok(model.statusGroups.some((item) => item.title === '待盖章资料'));
  assert.ok(model.statusGroups.some((item) => item.title === '已归档资料'));
});

test('documents topic keeps attachment and sensitive content out of the model', () => {
  const model = buildDocumentsTopicModel(documentsSummary);
  const serialized = JSON.stringify(model);

  assert.equal(serialized.includes('storagePath'), false);
  assert.equal(serialized.includes('contractSensitiveText'), false);
  assert.equal(serialized.includes('personalIdentity'), false);
  assert.ok(model.boundaryNotes.some((note) => note.includes('不展示附件原文')));
  assert.ok(model.boundaryNotes.some((note) => note.includes('合同敏感条款')));
});

test('documents topic handles empty API data safely', () => {
  const model = buildDocumentsTopicModel({
    totalRequired: 0,
    completed: 0,
    missing: 0,
    dataState: {
      sourceType: 'api',
      sourceLabel: 'API / 主系统数据',
      fallbackToMock: false
    }
  });

  assert.equal(model.dataState.sourceLabel, 'API / 主系统数据');
  assert.equal(model.statusGroups.length, 0);
  assert.equal(model.categoryCards.length, 0);
  assert.equal(model.pageState.stateCode, 'empty');
  assert.equal(model.pageState.showContent, false);
  assert.equal(JSON.stringify(model).includes('暂无缺口'), false);
  assert.ok(model.boundaryNotes.some((note) => note.includes('仅供查看')));
  assert.equal(JSON.stringify(model.boundaryNotes).includes('正式微信登录'), false);
});
