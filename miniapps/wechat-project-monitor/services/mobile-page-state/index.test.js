const assert = require('node:assert/strict');
const test = require('node:test');

const fixtures = require('./fixtures/page-state-fixtures');
const {
  PAGE_STATE_CODES,
  PAGE_STATE_PRIORITY,
  resolveMobilePageDataState,
  safeDepartmentLabel,
  safeDisplayText,
  safeStatusLabel,
  toneForUnknown
} = require('./index');

function resolveProgress(resource, context = {}) {
  return resolveMobilePageDataState({
    pageKey: 'progress',
    resources: { progress: resource },
    context
  });
}

test('defines the seven page states and fixed priority', () => {
  assert.deepEqual(PAGE_STATE_CODES, ['loading', 'ready', 'partial', 'empty', 'pending-sync', 'error', 'fallback']);
  assert.deepEqual(PAGE_STATE_PRIORITY, ['loading', 'error', 'fallback', 'partial', 'pending-sync', 'empty', 'ready']);
});

test('resolves loading, ready, partial, empty, pending-sync, error and fallback', () => {
  assert.equal(resolveMobilePageDataState({ pageKey: 'progress', isLoading: true }).stateCode, 'loading');
  assert.equal(resolveProgress(fixtures.ready, { hasUsableContent: true }).stateCode, 'ready');
  assert.equal(resolveProgress(fixtures.partial, { hasUsableContent: true }).stateCode, 'partial');
  assert.equal(resolveProgress(fixtures.empty, { explicitEmpty: true }).stateCode, 'empty');
  assert.equal(resolveProgress(fixtures.pendingSync, { pendingSync: true }).stateCode, 'pending-sync');
  assert.equal(resolveProgress(fixtures.error).stateCode, 'error');
  assert.equal(resolveProgress(fixtures.fallback, { hasUsableContent: true }).stateCode, 'fallback');
});

test('does not confuse error, pending sync or fallback with empty and ready', () => {
  assert.notEqual(resolveProgress(fixtures.error, { explicitEmpty: true }).stateCode, 'empty');
  assert.notEqual(resolveProgress(fixtures.pendingSync, { explicitEmpty: true }).stateCode, 'ready');
  assert.notEqual(resolveProgress(fixtures.fallback, { hasUsableContent: true }).stateCode, 'ready');
});

test('keeps partial content visible and hides unsafe empty-state content', () => {
  const partial = resolveProgress(fixtures.partial, { hasUsableContent: true });
  const pending = resolveProgress(fixtures.pendingSync, { pendingSync: true });
  assert.equal(partial.showContent, true);
  assert.equal(partial.showNotice, true);
  assert.equal(pending.showContent, false);
  assert.equal(pending.showEmptyState, true);
});

test('uses generic safe failure for unknown page keys', () => {
  const state = resolveMobilePageDataState({ pageKey: 'not-supported', resources: {} });
  assert.equal(state.stateCode, 'error');
  assert.equal(state.showContent, false);
});

test('keeps the confirmed demo-v1 demo diagnostics non-blocking only for demo-v1', () => {
  const demoProgress = {
    tradePaths: [{ id: 'SIM-PATH-DIRECT' }],
    dataState: {
      ...fixtures.partial.dataState,
      sourceType: 'mock',
      sourceLabel: '演示版',
      meta: {
        ...fixtures.partial.dataState.meta,
        sourceSystem: 'personal-demo',
        transportVersion: 'demo-v1',
        missingFields: [],
        diagnostics: {
          unknownStatusFields: ['progress.paths[0].exportImpact'],
          normalizationWarnings: []
        }
      }
    }
  };
  const apiProgress = {
    ...demoProgress,
    dataState: {
      ...demoProgress.dataState,
      sourceType: 'api',
      meta: { ...demoProgress.dataState.meta, sourceSystem: 'mobile-api', transportVersion: 'current-mobile-api' }
    }
  };

  assert.equal(resolveProgress(demoProgress, { hasUsableContent: true }).stateCode, 'ready');
  assert.equal(resolveProgress(apiProgress, { hasUsableContent: true }).stateCode, 'partial');
});

test('keeps an explicit partial marker when the source omits diagnostic paths', () => {
  const resource = {
    tradePaths: [{ id: 'API-PATH-001' }],
    dataState: {
      ...fixtures.ready.dataState,
      meta: {
        ...fixtures.ready.dataState.meta,
        isPartial: true
      }
    }
  };

  assert.equal(resolveProgress(resource, { hasUsableContent: true }).stateCode, 'partial');
});

test('safe field copy never exposes technical or unknown values as success', () => {
  assert.equal(safeStatusLabel('path', 'unknown'), '路径状态待确认');
  assert.equal(safeStatusLabel('exportImpact', 'pending-judgment'), '影响待判断');
  assert.equal(safeStatusLabel('path', 'in-progress'), '推进中');
  assert.equal(safeStatusLabel('document', 'missing'), '待补齐');
  assert.equal(safeStatusLabel('alert', 'this-week'), '本周关注');
  assert.equal(safeStatusLabel('document', 'warning'), '需关注');
  assert.equal(safeDepartmentLabel(''), '待明确');
  assert.equal(toneForUnknown('unknown', 'normal'), 'neutral');
  assert.equal(safeDisplayText('[object Object]', '待确认'), '待确认');
  assert.equal(safeDisplayText('https://internal.example/path', ''), '');
  assert.equal(safeDisplayText('Error at internalCall(file.js:1)', ''), '');
});
