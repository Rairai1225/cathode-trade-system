const assert = require('node:assert/strict');
const test = require('node:test');

const mockAdapter = require('./mockAdapter');

test('keeps the existing mock adapter public methods', () => {
  [
    'getOverview',
    'getProgress',
    'getRisks',
    'getTodos',
    'getWeeklySummary',
    'getManualBalance',
    'getDocumentsSummary',
    'getProfile',
    'getRoles'
  ].forEach((method) => assert.equal(typeof mockAdapter[method], 'function', method));
});

test('returns defensive clones from generated compatibility mocks', () => {
  const first = mockAdapter.getOverview();
  first.data.tradePaths[0].name = 'changed';

  const second = mockAdapter.getOverview();

  assert.equal(second.data.tradePaths[0].name, '直接出口');
  assert.equal(second.data.tradePaths[0].id, 'SIM-PATH-DIRECT');
});
