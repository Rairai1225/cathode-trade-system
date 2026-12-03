const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const scenario = require('./demo-trade-paths');
const { validateScenario } = require('./scenario-validator');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test('defines one fixed NCM-D01 scenario with two stable demo paths', () => {
  assert.equal(scenario.scenarioId, 'SIM-SCENARIO-NCM-D01-TWO-PATHS');
  assert.equal(scenario.scenarioVersion, 'demo-v1');
  assert.equal(scenario.project.projectId, 'SIM-PROJECT-001');
  assert.equal(scenario.product.productCode, 'NCM-D01');
  assert.equal(scenario.product.productName, 'NCM-D01');
  assert.equal(scenario.tradePaths.length, 2);
  assert.deepEqual(
    scenario.tradePaths.map((path) => path.tradePathId),
    ['SIM-PATH-DIRECT', 'SIM-PATH-TRANSFER']
  );
  assert.ok(scenario.tradePaths.every((path) => path.productCode === 'NCM-D01'));
  assert.equal(scenario.demoClock.scenarioDate, '2034-04-26');
  assert.equal(scenario.demoClock.updatedAt, '2034-04-26T09:30:00+08:00');
  assert.equal(scenario.demoClock.weekStart, '2034-04-24');
  assert.equal(scenario.demoClock.weekEnd, '2034-04-30');
  assert.equal(Object.isFrozen(scenario), true);
  assert.equal(Object.isFrozen(scenario.tradePaths), true);
  const source = fs.readFileSync(path.join(__dirname, 'demo-trade-paths.js'), 'utf8');
  assert.equal(source.includes('new Date('), false);
});

test('defines eleven ordered nodes with valid current and next references', () => {
  const nodes = scenario.tradePaths.flatMap((path) => path.nodes);

  assert.deepEqual(scenario.tradePaths.map((path) => path.nodes.length), [5, 6]);
  assert.equal(nodes.length, 11);
  assert.equal(new Set(nodes.map((node) => node.nodeCode)).size, nodes.length);
  assert.ok(nodes.every((node) => node.nodeCode.startsWith('SIM-NODE-')));
  assert.ok(nodes.every((node) => Number.isInteger(node.sortOrder) && node.sortOrder > 0));
  assert.ok(nodes.every((node) => node.departmentCode.startsWith('SIM-DEPT-')));
  assert.ok(nodes.every((node) => Object.prototype.hasOwnProperty.call(node, 'plannedAt')));
  assert.ok(nodes.every((node) => Object.prototype.hasOwnProperty.call(node, 'actualAt')));
  assert.ok(nodes.every((node) => node.relatedObjectId.startsWith('SIM-')));

  scenario.tradePaths.forEach((path) => {
    const codes = new Set(path.nodes.map((node) => node.nodeCode));
    assert.ok(codes.has(path.currentNodeCode));
    assert.ok(codes.has(path.nextNodeCode));
  });
});

test('uses one alert collection, eight document packages and fixed demo references', () => {
  const alertIds = scenario.alerts.map((alert) => alert.alertId);
  const packageIds = scenario.documentPackages.map((item) => item.documentPackageId);

  assert.equal(new Set(alertIds).size, alertIds.length);
  assert.ok(alertIds.every((id) => id.startsWith('SIM-ALERT-')));
  assert.ok(scenario.alerts.every((alert) => ['immediate', 'this-week', 'follow', 'normal'].includes(alert.level)));
  assert.ok(scenario.alerts.every((alert) => alert.tradePathId || alert.projectId));
  assert.equal(scenario.documentPackages.length, 8);
  assert.equal(new Set(packageIds).size, packageIds.length);
  assert.deepEqual(
    [...new Set(scenario.documentPackages.map((item) => item.documentType))].sort(),
    ['archive', 'export', 'manual', 'quality']
  );
  scenario.documentPackages.forEach((item) => {
    assert.equal(item.totalCount, item.items.length);
    assert.equal(item.missingCount, item.items.filter((entry) => entry.status !== 'complete' && entry.status !== 'archived').length);
  });
  assert.ok(scenario.manualSummary.warningAlertIds.every((id) => alertIds.includes(id)));
  assert.ok(scenario.weeklySummary.coordinationAlertIds.every((id) => alertIds.includes(id)));
});

test('scenario validator accepts the canonical scenario', () => {
  const result = validateScenario(scenario);

  assert.equal(result.valid, true, result.errors.join('\n'));
  assert.deepEqual(result.errors, []);
});

test('scenario validator rejects duplicate ids, invalid references and inconsistent totals', () => {
  const invalid = clone(scenario);
  invalid.tradePaths[1].tradePathId = invalid.tradePaths[0].tradePathId;
  invalid.tradePaths[0].currentNodeCode = 'SIM-NODE-MISSING';
  invalid.alerts[0].sourceId = 'SIM-UNKNOWN-001';
  invalid.alerts[1].sourceType = invalid.alerts[0].sourceType;
  invalid.alerts[1].sourceId = invalid.alerts[0].sourceId;
  invalid.documentPackages[0].totalCount += 1;

  const result = validateScenario(invalid);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes('tradePathId')));
  assert.ok(result.errors.some((message) => message.includes('currentNodeCode')));
  assert.ok(result.errors.some((message) => message.includes('sourceId')));
  assert.ok(result.errors.some((message) => message.includes('alert source')));
  assert.ok(result.errors.some((message) => message.includes('totalCount')));
});

test('scenario validator rejects non-demo object ids and unsafe display values', () => {
  const invalid = clone(scenario);
  invalid.project.projectId = 'PROJECT-REAL-001';
  invalid.alerts[0].suggestion = '[object Object]';
  invalid.tradePaths[0].nodes[0].actualAt = null;

  const result = validateScenario(invalid);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes('SIM-')));
  assert.ok(result.errors.some((message) => message.includes('[object Object]')));
  assert.ok(result.errors.some((message) => message.includes('null')));
});
