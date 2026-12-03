const assert = require('node:assert/strict');
const test = require('node:test');

const manualBalance = require('../../../mocks/manual-balance').data;
const risksData = require('../../../mocks/risks').data;
const todosData = require('../../../mocks/todos').data;
const { buildManualTopicModel } = require('./manualTopicModel');

test('builds manual balance topic with internal summary boundary', () => {
  const model = buildManualTopicModel({
    manualBalance,
    risksData,
    todosData
  });

  assert.equal(model.header.title, '手册余额专题');
  assert.equal(model.manualNo, manualBalance.manualNo);
  assert.equal(model.balanceCards.length, 2);
  assert.ok(model.warningItems.length >= 1);
  assert.ok(model.boundaryNotes.some((note) => note.includes('内部管理摘要')));
  assert.ok(model.boundaryNotes.some((note) => note.includes('不替代正式报关、报核、财务或税务依据')));
});

test('manual topic does not create formal conclusion or write affordances', () => {
  const model = buildManualTopicModel({
    manualBalance,
    risksData,
    todosData
  });
  const serialized = JSON.stringify(model);

  assert.equal(serialized.includes('正式核销结论'), false);
  assert.equal(serialized.includes('正式报关结论'), false);
  assert.equal(serialized.includes('自动申报'), false);
  assert.equal(serialized.includes('自动报核'), false);
  assert.ok(model.warningItems.every((item) => !item.actionButtonText));
  assert.ok(model.confirmItems.every((item) => !item.actionButtonText));
});

test('manual topic shows API fallback state when any source falls back', () => {
  const model = buildManualTopicModel({
    manualBalance: {
      ...manualBalance,
      dataState: {
        sourceLabel: '演示版',
        fallbackToMock: true,
        bannerText: '演示版提醒'
      }
    },
    risksData,
    todosData
  });

  assert.equal(model.dataState.fallbackToMock, true);
  assert.match(model.boundaryNotes.join(' '), /演示版提醒/);
});
