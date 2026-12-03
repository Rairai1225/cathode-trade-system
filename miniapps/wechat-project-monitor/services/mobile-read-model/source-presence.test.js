const assert = require('node:assert/strict');
const test = require('node:test');

const generatedMocks = require('../../mocks/demo-scenarios/generated-mocks');
const { buildProgressPageModel } = require('../../pages/progress/progressPageModel');
const { buildRisksPageModel } = require('../../pages/risks/risksPageModel');
const { buildTodosPageModel } = require('../../pages/todos/todosPageModel');
const { createMobileDataService } = require('../mobileDataService');
const {
  normalizeMobileResource,
  projectMobileResourceForPages
} = require('./index');
const { SOURCE_MAIN_COLLECTIONS } = require('./source-mappers');
const { createDiagnostics } = require('./contract');
const { auditSourcePresence } = require('./source-presence');
const fixtures = require('./fixtures/source-presence-responses');

function normalizeProgress(rawResponse, options = {}) {
  return normalizeMobileResource({
    resourceKey: 'progress',
    rawResponse,
    sourceMode: options.sourceMode || 'demo',
    transportVersion: options.transportVersion || 'demo-v1',
    isFallback: Boolean(options.isFallback)
  });
}

function attachDataState(normalized) {
  return {
    ...projectMobileResourceForPages(normalized),
    dataState: {
      sourceType: normalized.meta.sourceMode === 'api' ? 'api' : 'mock',
      sourceLabel: normalized.meta.sourceMode === 'api' ? 'API / 主系统数据' : '演示版',
      fallbackToMock: normalized.meta.isFallback,
      errorMessage: '',
      meta: normalized.meta
    }
  };
}

test('defines source main collections for all seven read-model resources', () => {
  assert.deepEqual(Object.keys(SOURCE_MAIN_COLLECTIONS).sort(), [
    'documents-summary',
    'manual-balance',
    'overview',
    'progress',
    'risks',
    'todos',
    'weekly-summary'
  ]);
  assert.deepEqual(SOURCE_MAIN_COLLECTIONS.progress.paths, ['tradePaths']);
  assert.deepEqual(SOURCE_MAIN_COLLECTIONS.risks.items, ['risks']);
  assert.deepEqual(SOURCE_MAIN_COLLECTIONS.todos.items, ['todos']);
});

test('audits explicit source presence for all seven resources before safe defaults', () => {
  const explicitSources = {
    overview: { tradePaths: [], todayFocus: [] },
    progress: { tradePaths: [] },
    risks: { risks: [] },
    todos: { todos: [] },
    'weekly-summary': {
      completedItems: [],
      newRisks: [],
      nextWeekFocus: [],
      coordinationNeeds: []
    },
    'manual-balance': {
      manualId: 'SIM-MANUAL-EMPTY',
      bondedMaterialBalance: {},
      finishedGoodsBalance: {}
    },
    'documents-summary': {
      categorySummary: [],
      missingItems: [],
      totalRequired: 0,
      completed: 0,
      missing: 0
    }
  };

  Object.entries(explicitSources).forEach(([resourceKey, data]) => {
    const diagnostics = createDiagnostics();
    auditSourcePresence({ resourceKey, data, sourceMode: 'demo', diagnostics });
    assert.deepEqual(diagnostics.missingFields, [], resourceKey);
  });
});

test('marks absent main sources for all seven resources instead of accepting default empty values', () => {
  Object.keys(SOURCE_MAIN_COLLECTIONS).forEach((resourceKey) => {
    const diagnostics = createDiagnostics();
    auditSourcePresence({ resourceKey, data: {}, sourceMode: 'demo', diagnostics });
    assert.ok(diagnostics.missingFields.length > 0, resourceKey);
  });
});

test('keeps an explicitly returned empty path array out of missing fields', () => {
  const normalized = normalizeProgress(fixtures.explicitEmptyProgress);

  assert.equal(normalized.success, true);
  assert.deepEqual(normalized.data.paths, []);
  assert.equal(normalized.meta.missingFields.includes('progress.paths'), false);
  assert.equal(normalized.meta.isPartial, false);

  const pageModel = buildProgressPageModel(attachDataState(normalized));
  assert.equal(pageModel.pageState.stateCode, 'empty');
  assert.equal(pageModel.pageState.title, '暂未建立路径进度');
  assert.equal(pageModel.pathSummaries.length, 0);
});

test('keeps missing, null and invalid path sources pending instead of empty', () => {
  [
    fixtures.missingProgressCollection,
    fixtures.nullProgressCollection,
    fixtures.invalidProgressCollection
  ].forEach((rawResponse) => {
    const normalized = normalizeProgress(rawResponse);
    const pageModel = buildProgressPageModel(attachDataState(normalized));

    assert.equal(normalized.meta.missingFields.includes('progress.paths'), true);
    assert.equal(normalized.meta.isPartial, true);
    assert.equal(pageModel.pageState.stateCode, 'pending-sync');
    assert.notEqual(pageModel.pageState.stateCode, 'empty');
  });
});

test('records an invalid collection type without exposing it as explicit empty', () => {
  const normalized = normalizeProgress(fixtures.invalidProgressCollection);

  assert.ok(normalized.meta.diagnostics.normalizationWarnings.includes('progress.paths.invalid-source-type'));
});

test('keeps transport failure and fallback ahead of empty', () => {
  const failure = normalizeProgress(fixtures.failedProgress);
  assert.equal(failure.success, false);

  const fallback = normalizeProgress(fixtures.explicitEmptyProgress, { isFallback: true });
  const pageModel = buildProgressPageModel(attachDataState(fallback));
  assert.equal(fallback.meta.isFallback, true);
  assert.equal(pageModel.pageState.stateCode, 'fallback');
  assert.notEqual(pageModel.pageState.stateCode, 'empty');
});

test('keeps usable paths partial when a secondary field is missing', () => {
  const rawResponse = JSON.parse(JSON.stringify(generatedMocks.progress));
  rawResponse.data.updatedAt = 'invalid-demo-time';
  const normalized = normalizeProgress(rawResponse);
  const pageModel = buildProgressPageModel(attachDataState(normalized));

  assert.equal(normalized.data.paths.length, 2);
  assert.equal(pageModel.pageState.stateCode, 'partial');
  assert.equal(pageModel.pageState.showContent, true);
});

test('keeps the canonical Personal Demo progress ready and mock-only', async () => {
  let apiCalls = 0;
  const service = createMobileDataService({
    apiAdapter: {
      getProgress() {
        apiCalls += 1;
        return Promise.resolve(fixtures.failedProgress);
      }
    }
  });
  const progress = await service.getProgress();
  const pageModel = buildProgressPageModel(progress);

  assert.equal(apiCalls, 0);
  assert.equal(pageModel.pageState.stateCode, 'ready');
  assert.equal(pageModel.pathSummaries.length, 2);
});

test('does not mix Demo ids into an API response with no path collection', () => {
  const normalized = normalizeProgress(fixtures.missingProgressCollection, {
    sourceMode: 'api',
    transportVersion: 'current-mobile-api'
  });

  assert.equal(JSON.stringify(normalized).includes('SIM-PATH'), false);
  assert.equal(normalized.meta.missingFields.includes('progress.paths'), true);
});

test('documents with failed data never display complete or zero-gap conclusions', () => {
  const documentsSummary = {
    categorySummary: [],
    dataState: {
      errorMessage: 'fixture failure',
      fallbackToMock: false,
      meta: { isFallback: false, isPartial: false, missingFields: [], diagnostics: {} }
    }
  };
  const model = buildTodosPageModel({ documentsSummary });

  assert.equal(model.pageState.stateCode, 'error');
  assert.equal(model.header.statusLabel, '资料状态待确认');
  assert.equal(model.summary.gapTotal, null);
});

test('reminder failure never displays no-reminder success copy', () => {
  const failedResource = {
    dataState: {
      errorMessage: 'fixture failure',
      fallbackToMock: false,
      meta: { isFallback: false, isPartial: false, missingFields: [], diagnostics: {} }
    }
  };
  const model = buildRisksPageModel({
    risksData: failedResource,
    todosData: failedResource,
    progress: failedResource
  });

  assert.equal(model.pageState.stateCode, 'error');
  assert.equal(model.pageState.title, '暂时无法读取提醒');
  assert.equal(model.topReminders.length, 0);
  assert.equal(model.detailEntry.canNavigate, false);
});
