const assert = require('node:assert/strict');
const test = require('node:test');

const mockAdapter = require('../mockAdapter');
const currentApiResponses = require('./fixtures/current-api-responses');
const {
  READ_MODEL_VERSION,
  RESOURCE_KEYS,
  normalizeMobileResource,
  projectMobileResourceForPages,
  validateMobileReadModel
} = require('./index');

const DEMO_GETTERS = {
  overview: 'getOverview',
  progress: 'getProgress',
  risks: 'getRisks',
  todos: 'getTodos',
  'weekly-summary': 'getWeeklySummary',
  'manual-balance': 'getManualBalance',
  'documents-summary': 'getDocumentsSummary'
};

function normalizeDemo(resourceKey) {
  return normalizeMobileResource({
    resourceKey,
    rawResponse: mockAdapter[DEMO_GETTERS[resourceKey]](),
    sourceMode: 'demo',
    transportVersion: 'demo-v1'
  });
}

test('normalizes all seven demo resources into one versioned response shell', () => {
  assert.equal(RESOURCE_KEYS.length, 7);

  RESOURCE_KEYS.forEach((resourceKey) => {
    const result = normalizeDemo(resourceKey);
    assert.equal(result.success, true, resourceKey);
    assert.equal(result.meta.readModelVersion, READ_MODEL_VERSION);
    assert.equal(result.meta.resourceKey, resourceKey);
    assert.equal(result.meta.sourceMode, 'demo');
    assert.equal(result.meta.sourceSystem, 'personal-demo');
    assert.equal(result.meta.transportVersion, 'demo-v1');
    assert.equal(result.error, null);
    assert.equal(validateMobileReadModel(result).valid, true);
  });
});

test('keeps demo-v1 paths, nodes, alerts, packages and fixed demo time', () => {
  const overview = normalizeDemo('overview');
  const progress = normalizeDemo('progress');
  const risks = normalizeDemo('risks');
  const todos = normalizeDemo('todos');
  const documents = normalizeDemo('documents-summary');

  assert.equal(overview.data.project.projectId, 'SIM-PROJECT-001');
  assert.equal(overview.data.product.productCode, 'NCM-D01');
  assert.equal(overview.data.tradePaths.length, 2);
  assert.equal(progress.data.paths.length, 2);
  assert.equal(progress.data.paths.flatMap((path) => path.nodes).length, 11);
  assert.equal(risks.data.alerts.length, 2);
  assert.equal(todos.data.items.length, 3);
  assert.equal(documents.data.packages.length, 8);
  assert.equal(documents.data.packages.reduce((total, item) => total + item.totalCount, 0), 11);
  assert.equal(overview.meta.aggregatedAt, '2034-04-26T09:30:00+08:00');
  assert.ok(overview.data.tradePaths.every((path) => path.tradePathId.startsWith('SIM-')));
});

test('maps current API data without inventing demo relationships', () => {
  const result = normalizeMobileResource({
    resourceKey: 'progress',
    sourceMode: 'api',
    transportVersion: 'current-mobile-api',
    rawResponse: {
      success: true,
      data: {
        title: '主链路',
        status: 'processing',
        currentNodeCode: 'api-node-1',
        nodes: [{
          id: 'api-node-1',
          nodeCode: 'api-node-1',
          nodeName: '接口节点',
          status: 'mystery-status',
          sortOrder: '2',
          department: '',
          plannedAt: 'not-a-time',
          actualAt: null,
          updatedAt: '2034-04-27T10:00:00.000Z'
        }],
        updatedAt: '2034-04-27T10:00:00.000Z'
      },
      meta: {
        version: 'mobile-api-v1',
        generatedAt: '2034-04-27T10:00:00.000Z'
      }
    }
  });

  assert.equal(result.success, true);
  assert.equal(result.data.paths.length, 0);
  assert.equal(result.data.unassignedNodes.length, 1);
  assert.equal(result.data.unassignedNodes[0].nodeCode, 'api-node-1');
  assert.equal(result.data.unassignedNodes[0].sortOrder, 2);
  assert.equal(result.data.unassignedNodes[0].statusCode, 'unknown');
  assert.equal(result.data.unassignedNodes[0].plannedAt, null);
  assert.equal(result.data.unassignedNodes[0].department.departmentLabel, '待明确');
  assert.equal(JSON.stringify(result).includes('SIM-PATH'), false);
  assert.ok(result.meta.missingFields.includes('progress.paths'));
  assert.ok(result.meta.diagnostics.unknownStatusFields.includes('progress.nodes[0].status'));
});

test('normalizes static current API fixtures for all seven resources without network access', () => {
  RESOURCE_KEYS.forEach((resourceKey) => {
    const result = normalizeMobileResource({
      resourceKey,
      sourceMode: 'api',
      transportVersion: 'current-mobile-api',
      rawResponse: currentApiResponses[resourceKey]
    });

    assert.equal(result.success, true, resourceKey);
    assert.equal(result.meta.sourceMode, 'api');
    assert.equal(result.meta.sourceSystem, 'mobile-api');
    assert.equal(result.meta.transportVersion, 'current-mobile-api');
    assert.equal(validateMobileReadModel(result).valid, true, resourceKey);
    assert.equal(JSON.stringify(result).includes('SIM-'), false, resourceKey);
  });

  const progress = normalizeMobileResource({
    resourceKey: 'progress',
    sourceMode: 'api',
    transportVersion: 'current-mobile-api',
    rawResponse: currentApiResponses.progress
  });
  const documents = normalizeMobileResource({
    resourceKey: 'documents-summary',
    sourceMode: 'api',
    transportVersion: 'current-mobile-api',
    rawResponse: currentApiResponses['documents-summary']
  });

  assert.equal(progress.data.paths.length, 0);
  assert.equal(progress.data.unassignedNodes.length, 1);
  assert.equal(documents.data.packages.length, 0);
  assert.equal(documents.data.unassignedItems.length, 1);
  assert.equal(documents.meta.isPartial, true);
});

test('keeps API failure as failure and rejects unknown resource keys safely', () => {
  const failed = normalizeMobileResource({
    resourceKey: 'overview',
    sourceMode: 'api',
    transportVersion: 'current-mobile-api',
    rawResponse: {
      success: false,
      error: { code: 'network_error', message: '接口暂时不可用。' }
    }
  });
  const unknown = normalizeMobileResource({
    resourceKey: 'not-supported',
    sourceMode: 'demo',
    rawResponse: { success: true, data: {}, meta: {} }
  });

  assert.equal(failed.success, false);
  assert.equal(failed.data, null);
  assert.equal(unknown.success, false);
  assert.equal(unknown.error.code, 'unsupported_resource');
});

test('projects standard resources back to existing page fields without raw transport', () => {
  const overview = projectMobileResourceForPages(normalizeDemo('overview'));
  const progress = projectMobileResourceForPages(normalizeDemo('progress'));
  const risks = projectMobileResourceForPages(normalizeDemo('risks'));
  const todos = projectMobileResourceForPages(normalizeDemo('todos'));
  const weekly = projectMobileResourceForPages(normalizeDemo('weekly-summary'));
  const manual = projectMobileResourceForPages(normalizeDemo('manual-balance'));
  const documents = projectMobileResourceForPages(normalizeDemo('documents-summary'));

  assert.equal(overview.tradePaths.length, 2);
  assert.equal(overview.todayFocus.length, 3);
  assert.equal(progress.tradePaths.length, 2);
  assert.ok(progress.tradePaths.every((path) => path.alertId && path.sourceType && path.sourceId));
  assert.equal(progress.nodes.length, 11);
  assert.equal(risks.risks.length, 2);
  assert.equal(todos.todos.length, 3);
  assert.ok(Array.isArray(weekly.completedItems));
  assert.equal(manual.manualNo, 'SIM-MANUAL-NO-001');
  assert.deepEqual(documents.categorySummary.map((item) => item.id), ['export', 'manual', 'quality', 'archive']);
  assert.ok(documents.missingItems.every((item) => item.alertId && item.sourceId));
  assert.equal(JSON.stringify({ overview, progress, risks, todos, weekly, manual, documents }).includes('[object Object]'), false);
});

test('validator rejects cycles, invalid counts and unsafe values without throwing', () => {
  const result = normalizeDemo('documents-summary');
  result.data.summary.missingCount = result.data.summary.totalCount + 1;
  result.data.packages[0].suggestion = '[object Object]';
  result.data.loop = result.data;

  const validation = validateMobileReadModel(result);

  assert.equal(validation.valid, false);
  assert.ok(validation.errors.some((message) => message.includes('missingCount')));
  assert.ok(validation.errors.some((message) => message.includes('[object Object]')));
  assert.ok(validation.errors.some((message) => message.includes('circular')));
});

test('validator rejects invalid path node references and non-numeric ordering', () => {
  const result = normalizeDemo('progress');
  result.data.paths[0].currentNode.nodeCode = 'SIM-NODE-NOT-IN-PATH';
  result.data.paths[0].nodes[0].sortOrder = '1';

  const validation = validateMobileReadModel(result);

  assert.equal(validation.valid, false);
  assert.ok(validation.errors.some((message) => message.includes('currentNode.nodeCode must reference path nodes')));
  assert.ok(validation.errors.some((message) => message.includes('sortOrder must be a number')));
});
