const assert = require('node:assert/strict');
const test = require('node:test');

const { buildShowcasePageModel } = require('./showcasePageModel');

test('showcase page model provides readonly leadership demo path', () => {
  const model = buildShowcasePageModel({
    profile: {
      dataMode: 'api',
      dataModeLabel: 'API',
      dataSource: 'API / 主系统数据',
      updatedAt: '2034-04-27 10:00'
    }
  });

  assert.equal(model.header.title, '四端联合演示');
  assert.equal(model.header.statusLabel, '演示版');
  assert.match(model.modeNotice.summary, /查看示例/);
  assert.match(model.modeNotice.summary, /不会实时出现/);
  assert.match(model.header.summary, /网页、标签、手持机和小程序/);
  assert.equal(model.dataState.sourceLabel, 'API / 主系统数据');
  assert.deepEqual(
    model.demoSteps.map((step) => step.id),
    ['web-overview', 'label-record', 'pda-record', 'web-trace', 'mobile-paths', 'mobile-alerts', 'mobile-documents', 'mobile-summary']
  );
  assert.deepEqual(
    model.demoSteps.map((step) => step.navigationType),
    [null, null, null, null, 'switchTab', 'switchTab', 'switchTab', 'switchTab']
  );
  assert.ok(model.demoSteps.slice(0, 4).every((step) => !step.route && !step.actionLabel));
  assert.equal(model.demoSteps[4].route, '/pages/progress/index');
  assert.equal(model.demoSteps[5].route, '/pages/risks/index');
  assert.equal(model.demoSteps[6].route, '/pages/todos/index');
  assert.equal(model.demoSteps[7].route, '/pages/home/index');
  assert.ok(model.demoSteps.slice(4).every((step) => step.actionLabel === '查看'));
  assert.ok(model.demoSteps.every((step) => step.platformLabel));
  assert.ok(model.demoSteps.every((step) => step.implementationStatus));
  assert.ok(model.demoSteps.every((step) => step.truthBoundary));
  assert.deepEqual(
    model.valueCards.map((item) => item.id),
    ['web', 'label', 'pda', 'mobile']
  );
  assert.ok(model.boundaryNotes.some((note) => note.includes('不代表同一对象已实时联动')));

  const serialized = JSON.stringify(model);
  [
    'actionButtonText',
    'approveButtonText',
    'uploadButtonText',
    'scanButtonText',
    'inventoryButtonText',
    'submitButtonText',
    'closeButtonText',
    'deleteButtonText'
  ].forEach((field) => {
    assert.equal(serialized.includes(field), false, `showcase model should not expose ${field}`);
  });

  assert.equal(serialized.includes(['正式上线', '成功'].join('')), false);
  assert.equal(serialized.includes(['正式登录', '成功'].join('')), false);
  assert.equal(serialized.includes(['已授权', '访问'].join('')), false);
  assert.equal(serialized.includes(['已替代', 'ERP'].join('')), false);
  assert.equal(serialized.includes(['已替代', 'WMS'].join('')), false);
  assert.equal(serialized.includes(['可', '审批'].join('')), false);
  assert.equal(serialized.includes(['可', '扫码'].join('')), false);
  assert.equal(serialized.includes('SIM-'), false);
  assert.equal(serialized.includes('已实时同步'), false);
  assert.equal(serialized.includes('已全面打通'), false);
});
