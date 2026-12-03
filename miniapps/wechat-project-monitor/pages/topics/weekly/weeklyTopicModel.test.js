const assert = require('node:assert/strict');
const test = require('node:test');

const weeklySummary = require('../../../mocks/weekly-summary').data;
const todosData = require('../../../mocks/todos').data;
const risksData = require('../../../mocks/risks').data;
const documentsSummary = require('../../../mocks/documents-summary').data;
const { buildWeeklyTopicModel } = require('./weeklyTopicModel');

test('builds weekly topic with report draft from local data', () => {
  const model = buildWeeklyTopicModel({
    weeklySummary,
    todosData,
    risksData,
    documentsSummary
  });

  assert.equal(model.header.title, '本周总结专题');
  assert.ok(model.completedItems.length >= 1);
  assert.ok(model.newRisks.length >= 1);
  assert.match(model.reportDraft, /本周内部管理参考摘要/);
  assert.match(model.reportDraft, /本摘要为内部管理参考/);
});

test('weekly topic is not a formal report or approval conclusion', () => {
  const model = buildWeeklyTopicModel({
    weeklySummary,
    todosData,
    risksData,
    documentsSummary
  });
  const serialized = JSON.stringify(model);

  assert.ok(model.boundaryNotes.some((note) => note.includes('不替代正式项目报告')));
  assert.equal(serialized.includes('正式项目报告已生成'), false);
  assert.equal(serialized.includes('审批通过'), false);
  assert.equal(serialized.includes('AI 已生成'), false);
});

test('weekly topic surfaces API fallback state without hiding it', () => {
  const model = buildWeeklyTopicModel({
    weeklySummary: {
      ...weeklySummary,
      dataState: {
        sourceLabel: '演示版',
        fallbackToMock: true,
        bannerText: '演示版提醒'
      }
    },
    todosData,
    risksData,
    documentsSummary
  });

  assert.equal(model.dataState.fallbackToMock, true);
  assert.match(model.boundaryNotes.join(' '), /演示版提醒/);
});
