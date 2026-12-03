const assert = require('node:assert/strict');
const test = require('node:test');

const fixtures = require('../services/mobile-page-state/fixtures/page-state-fixtures');
const overview = require('../mocks/overview').data;
const progress = require('../mocks/progress').data;
const risksData = require('../mocks/risks').data;
const todosData = require('../mocks/todos').data;
const weeklySummary = require('../mocks/weekly-summary').data;
const manualBalance = require('../mocks/manual-balance').data;
const documentsSummary = require('../mocks/documents-summary').data;
const { buildHomeDashboardModel } = require('./home/homeDashboardModel');
const { buildProgressPageModel } = require('./progress/progressPageModel');
const { buildPathDetailPageModel } = require('./pathDetail/pathDetailPageModel');
const { buildAlertsPageModel } = require('./alerts/alertsPageModel');
const { buildTodosPageModel } = require('./todos/todosPageModel');
const { buildManualTopicModel } = require('./topics/manual/manualTopicModel');
const { buildDocumentsTopicModel } = require('./topics/documents/documentsTopicModel');
const { buildRiskDetailTopicModel } = require('./topics/risks/riskDetailTopicModel');
const { buildTodoDepartmentTopicModel } = require('./topics/todos/todoDepartmentTopicModel');
const { buildWeeklyTopicModel } = require('./topics/weekly/weeklyTopicModel');

test('normal Personal Demo models stay ready', () => {
  const home = buildHomeDashboardModel({ overview, progress, weeklySummary, manualBalance, documentsSummary });
  const path = buildProgressPageModel(progress);
  const alerts = buildAlertsPageModel({ overview, progress, risksData, todosData, weeklySummary, manualBalance, documentsSummary });
  const documents = buildTodosPageModel({ documentsSummary, manualBalance, risksData, todosData });

  assert.deepEqual([home, path, alerts, documents].map((model) => model.pageState.stateCode), ['ready', 'ready', 'ready', 'ready']);
  assert.equal(home.tradePathCards.length, 2);
  assert.ok(home.todayFocusItems.length <= 3);
});

test('home and path pages do not create fake paths or detail links', () => {
  const home = buildHomeDashboardModel({ overview: fixtures.pendingSync, progress: fixtures.pendingSync });
  const path = buildProgressPageModel({ ...fixtures.partial, tradePaths: [{ name: '待同步路径', status: 'unknown' }] });

  assert.equal(home.pageState.stateCode, 'pending-sync');
  assert.equal(home.tradePathCards.length, 0);
  assert.equal(home.pageState.showContent, false);
  assert.equal(path.pageState.stateCode, 'partial');
  assert.equal(path.pathSummaries[0].route, '');
  assert.equal(path.pathSummaries[0].actionLabel, '');
  assert.equal(path.pathSummaries[0].statusLabel, '路径状态待确认');
});

test('path detail uses safe states for invalid ids and missing nodes', () => {
  const invalid = buildPathDetailPageModel(progress, 'NOT-FOUND');
  const noNodes = buildPathDetailPageModel({ ...fixtures.partial, tradePaths: [{ id: 'API-PATH-001', name: '测试路径', nodes: [] }] }, 'API-PATH-001');

  assert.equal(invalid.pageState.stateCode, 'empty');
  assert.equal(invalid.pageState.showContent, false);
  assert.equal(noNodes.pageState.stateCode, 'partial');
  assert.equal(noNodes.nodes.length, 0);
});

test('alert failures are not presented as no reminders', () => {
  const model = buildAlertsPageModel({
    progress: fixtures.error,
    risksData: fixtures.error,
    todosData: fixtures.error
  });

  assert.equal(model.pageState.stateCode, 'error');
  assert.equal(model.pageState.title, '暂时无法读取提醒');
  assert.equal(model.pageState.showContent, false);
  assert.notEqual(model.pageState.title, '暂无重点提醒');
});

test('document states never turn missing structures into complete or zero gaps', () => {
  const tab = buildTodosPageModel({ documentsSummary: fixtures.partialDocuments });
  const pending = buildDocumentsTopicModel(fixtures.pendingSync);
  const empty = buildDocumentsTopicModel({ totalRequired: 0, completed: 0, missing: 0, categorySummary: [], statusGroups: [], missingItems: [], dataState: fixtures.empty.dataState });

  assert.equal(tab.pageState.stateCode, 'partial');
  assert.equal(tab.summaryCards.length, 1);
  assert.equal(tab.summary.gapTotalLabel, '1');
  assert.equal(pending.pageState.stateCode, 'pending-sync');
  assert.equal(pending.summaryCards.length, 0);
  assert.equal(empty.pageState.stateCode, 'empty');
  assert.equal(JSON.stringify({ tab, pending, empty }).includes('已齐套'), false);
});

test('topic pages do not fall back to unrelated objects or fabricated summaries', () => {
  const risk = buildRiskDetailTopicModel({ risksData, selectedRiskId: 'NOT-FOUND' });
  const todo = buildTodoDepartmentTopicModel({ todosData, selectedDepartment: 'NOT-FOUND' });
  const manual = buildManualTopicModel({ manualBalance: fixtures.pendingSync, risksData: fixtures.empty, todosData: fixtures.empty });
  const weekly = buildWeeklyTopicModel({ weeklySummary: fixtures.emptyWeekly, todosData: fixtures.empty, risksData: fixtures.empty, documentsSummary: fixtures.pendingSync });

  assert.equal(risk.pageState.stateCode, 'empty');
  assert.equal(risk.detailRows.length, 0);
  assert.equal(todo.pageState.stateCode, 'empty');
  assert.equal(todo.visibleTodos.length, 0);
  assert.equal(manual.balanceCards.length, 0);
  assert.equal(weekly.reportDraft, '');
  assert.notEqual(weekly.pageState.stateCode, 'ready');
});

test('fallback stays visible and technical values never reach visible copy', () => {
  const home = buildHomeDashboardModel({ overview: fixtures.fallback, progress: fixtures.fallback });
  const serialized = JSON.stringify(home);

  assert.equal(home.pageState.stateCode, 'fallback');
  assert.equal(home.pageState.showNotice, true);
  assert.equal(home.pageState.description, '当前显示备用演示数据。');
  assert.doesNotMatch(serialized, /\[object Object\]|undefined|NaN|network failure|https?:\/\//i);
});
