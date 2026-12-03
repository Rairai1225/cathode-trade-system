const assert = require('node:assert/strict');
const test = require('node:test');

const todosData = require('../../../mocks/todos').data;
const { buildTodoDepartmentTopicModel } = require('./todoDepartmentTopicModel');

test('builds department todo detail topic with selected department', () => {
  const model = buildTodoDepartmentTopicModel({
    todosData,
    selectedDepartment: 'SIM-DEPT-QUALITY'
  });

  assert.equal(model.header.title, '品质待办详情');
  assert.equal(model.selectedDepartment.department, 'SIM-DEPT-QUALITY');
  assert.ok(model.summaryCards.some((item) => item.label === '超期数量'));
  assert.ok(model.visibleTodos.every((todo) => todo.department === 'SIM-DEPT-QUALITY'));
});

test('todo detail topic keeps source labels visible and avoids write affordances', () => {
  const model = buildTodoDepartmentTopicModel({
    todosData,
    selectedDepartment: ''
  });
  const serialized = JSON.stringify(model);

  assert.ok(model.sourceSummary.length >= 1);
  assert.ok(model.boundaryNotes.some((note) => note.includes('仅作查看和提醒')));
  assert.equal(serialized.includes('actionButtonText'), false);
  assert.equal(serialized.includes('submitButtonText'), false);
  assert.equal(serialized.includes('approveButtonText'), false);
});

test('todo detail topic uses API mode wording without claiming login', () => {
  const model = buildTodoDepartmentTopicModel({
    todosData: {
      ...todosData,
      dataState: {
        sourceType: 'api',
        sourceLabel: 'API / 主系统数据',
        fallbackToMock: false
      }
    },
    selectedDepartment: ''
  });

  assert.ok(model.boundaryNotes.some((note) => note.includes('仅供查看')));
  assert.equal(JSON.stringify(model).includes('正式微信登录'), false);
});
