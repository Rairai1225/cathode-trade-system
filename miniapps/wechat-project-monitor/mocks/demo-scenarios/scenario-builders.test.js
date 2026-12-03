const assert = require('node:assert/strict');
const test = require('node:test');

const scenario = require('./demo-trade-paths');
const { buildCompatibilityMocks } = require('./scenario-builders');

const mocks = buildCompatibilityMocks(scenario);

test('builds the seven existing business mock response envelopes', () => {
  const names = [
    'overview',
    'progress',
    'risks',
    'todos',
    'weeklySummary',
    'manualBalance',
    'documentsSummary'
  ];

  names.forEach((name) => {
    assert.equal(mocks[name].success, true, name);
    assert.equal(typeof mocks[name].data, 'object', name);
    assert.equal(mocks[name].meta.dataMode, 'mock', name);
    assert.equal(mocks[name].meta.source, 'wechat-project-monitor', name);
    assert.equal(mocks[name].meta.version, 'demo-v1-scenario', name);
    assert.equal(mocks[name].meta.timezone, 'Asia/Shanghai', name);
  });
});

test('builds compatible overview and progress from the same two paths', () => {
  const overviewPaths = mocks.overview.data.tradePaths;
  const progressPaths = mocks.progress.data.tradePaths;

  assert.equal(mocks.overview.data.productName, 'NCM-D01');
  assert.equal(mocks.progress.data.productName, 'NCM-D01');
  assert.deepEqual(
    overviewPaths.map((path) => path.id),
    ['SIM-PATH-DIRECT', 'SIM-PATH-TRANSFER']
  );
  assert.deepEqual(overviewPaths, progressPaths);
  assert.equal(mocks.overview.data.todayFocus.length, 3);
  assert.ok(mocks.overview.data.todayFocus.every((item) => item.id.startsWith('SIM-ALERT-')));
  assert.ok(progressPaths.every((path) => path.nodes.length >= 4 && path.nodes.length <= 6));
});

test('builds compatible risks and todos from canonical alerts', () => {
  const riskIds = mocks.risks.data.risks.map((item) => item.alertId);
  const todoIds = mocks.todos.data.todos.map((item) => item.alertId);
  const canonicalIds = new Set(scenario.alerts.map((item) => item.alertId));

  assert.ok(riskIds.length > 0);
  assert.ok(todoIds.length > 0);
  assert.ok([...riskIds, ...todoIds].every((id) => canonicalIds.has(id)));
  assert.ok(mocks.risks.data.risks.every((item) => item.id.startsWith('SIM-ALERT-')));
  assert.ok(mocks.todos.data.todos.every((item) => item.id.startsWith('SIM-ALERT-')));
});

test('builds four document categories from package items without independent totals', () => {
  const documents = mocks.documentsSummary.data;

  assert.deepEqual(
    documents.categorySummary.map((item) => item.id),
    ['export', 'manual', 'quality', 'archive']
  );
  assert.equal(documents.totalRequired, scenario.documentPackages.reduce((sum, item) => sum + item.items.length, 0));
  assert.equal(documents.missing, scenario.documentPackages.reduce((sum, item) => sum + item.missingCount, 0));
  assert.equal(documents.completed, documents.totalRequired - documents.missing);
  assert.ok(documents.missingItems.every((item) => item.id.startsWith('SIM-DOC-ITEM-')));
});

test('builds manual warnings and weekly items from shared scenario references', () => {
  const manual = mocks.manualBalance.data;
  const weekly = mocks.weeklySummary.data;

  assert.equal(manual.manualId, 'SIM-MANUAL-001');
  assert.equal(manual.manualNo, 'SIM-MANUAL-NO-001');
  assert.deepEqual(
    manual.warningItems.map((item) => item.alertId),
    scenario.manualSummary.warningAlertIds
  );
  assert.ok(weekly.completedItems.length > 0);
  assert.ok(weekly.newRisks.length > 0);
  assert.ok(weekly.nextWeekFocus.length > 0);
  assert.ok(weekly.coordinationNeeds.length > 0);
  assert.equal(weekly.updatedAt, '2034-04-26 09:30');
});

test('keeps internal priority codes out of user-facing labels', () => {
  const serialized = JSON.stringify(mocks);
  const visibleLabels = [
    ...mocks.risks.data.risks.map((item) => item.levelLabel),
    ...mocks.todos.data.todos.map((item) => item.levelLabel),
    ...mocks.overview.data.todayFocus.map((item) => item.severityLabel)
  ].join('\n');

  assert.match(serialized, /SIM-SCENARIO-NCM-D01-TWO-PATHS/);
  ['P0', 'P1', 'P2', 'P3'].forEach((code) => assert.equal(visibleLabels.includes(code), false));
  assert.equal(serialized.includes('undefined'), false);
  assert.equal(serialized.includes('[object Object]'), false);
});
