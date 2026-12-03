const assert = require('node:assert/strict');
const test = require('node:test');

const overview = require('../../mocks/overview').data;
const progress = require('../../mocks/progress').data;
const risksData = require('../../mocks/risks').data;
const todosData = require('../../mocks/todos').data;
const manualBalance = require('../../mocks/manual-balance').data;
const documentsSummary = require('../../mocks/documents-summary').data;
const weeklySummary = require('../../mocks/weekly-summary').data;
const { buildAlertsPageModel } = require('./alertsPageModel');

function buildSource(overrides = {}) {
  return {
    overview,
    progress,
    risksData,
    todosData,
    manualBalance,
    documentsSummary,
    weeklySummary,
    ...overrides
  };
}

test('builds unified alerts from risks, todos, documents, manual, progress and weekly data', () => {
  const model = buildAlertsPageModel(buildSource());

  assert.equal(model.header.title, '提醒中心');
  assert.ok(model.allAlerts.some((item) => item.type === 'risk'));
  assert.ok(model.allAlerts.some((item) => item.type === 'todo'));
  assert.ok(model.allAlerts.some((item) => item.type === 'documents'));
  assert.ok(model.allAlerts.some((item) => item.type === 'manual'));
  assert.ok(model.allAlerts.some((item) => item.type === 'progress'));
  assert.ok(model.allAlerts.some((item) => item.type === 'coordination'));
  assert.equal(model.summary.total, model.allAlerts.length);
  assert.ok(model.summary.highPriority >= 1);
  assert.ok(model.summary.overdue >= 1);
  assert.ok(model.summary.weekFocus >= 1);
  assert.deepEqual(
    model.focusHighlights.map((item) => item.id),
    ['priority', 'overdue', 'key-node']
  );
  assert.match(model.focusHighlights[0].summary, /先看/);
  assert.match(model.focusHighlights[1].summary, /已超期|超期/);
  assert.match(model.focusHighlights[2].summary, /节点|路径/);
  assert.ok(model.allAlerts.some((item) => item.pathName === '直接出口'));
  assert.ok(model.allAlerts.some((item) => item.pathName === '结转交付'));
  const alertIds = model.allAlerts.map((item) => item.alertId);
  assert.equal(model.allAlerts.length, 10);
  assert.ok(alertIds.every(Boolean));
  assert.equal(new Set(alertIds).size, alertIds.length);
});

test('sorts P0 and overdue alerts before lower priority alerts', () => {
  const model = buildAlertsPageModel(buildSource());

  assert.equal(model.visibleAlerts[0].priority, 'P0');
  assert.equal(model.visibleAlerts[0].tone, 'danger');
  assert.ok(model.visibleAlerts.slice(0, 3).some((item) => item.isOverdue));
});

test('filters alerts by category and priority', () => {
  const riskModel = buildAlertsPageModel(buildSource(), {
    category: 'risk',
    priority: 'P0'
  });
  const documentModel = buildAlertsPageModel(buildSource(), {
    category: 'documents',
    priority: 'all'
  });

  assert.ok(riskModel.visibleAlerts.length >= 1);
  assert.ok(riskModel.visibleAlerts.every((item) => item.type === 'risk'));
  assert.ok(riskModel.visibleAlerts.every((item) => item.priority === 'P0'));
  assert.ok(documentModel.visibleAlerts.length >= 1);
  assert.ok(documentModel.visibleAlerts.every((item) => item.type === 'documents'));
});

test('returns safe empty state for filters with no visible alerts', () => {
  const model = buildAlertsPageModel(buildSource(), {
    category: 'documents',
    priority: 'P0'
  });

  assert.equal(model.visibleAlerts.length, 0);
  assert.match(model.emptyText, /当前暂无/);
});

test('uses API mode and fallback wording without claiming formal login', () => {
  const model = buildAlertsPageModel(
    buildSource({
      risksData: {
        ...risksData,
        dataState: {
          sourceType: 'api',
          sourceLabel: 'API / 主系统数据',
          fallbackToMock: false
        }
      },
      todosData: {
        ...todosData,
        dataState: {
          sourceType: 'mock',
          sourceLabel: 'Mock / 演示数据',
          fallbackToMock: true,
          bannerText: 'API 联调失败，当前使用 Mock 兜底'
        }
      }
    })
  );

  assert.equal(model.dataState.fallbackToMock, true);
  assert.equal(model.dataState.bannerText, 'API 联调失败，当前使用 Mock 兜底');
  assert.deepEqual(model.boundaryNotes, []);
});

test('does not generate write actions or formal conclusions', () => {
  const model = buildAlertsPageModel(buildSource());
  const serialized = JSON.stringify(model);
  const forbiddenActionWords = ['处理', '完成', '关闭', '审批', '提交', '上传', '扫码', '入库', '出库', '放行'];

  assert.equal(serialized.includes('actionButtonText'), false);
  assert.equal(serialized.includes('approveButtonText'), false);
  assert.equal(serialized.includes('uploadButtonText'), false);
  assert.equal(serialized.includes('scanButtonText'), false);
  assert.equal(serialized.includes('inventoryButtonText'), false);
  assert.equal(serialized.includes('正式报关结论'), false);
  assert.equal(serialized.includes('正式财务结论'), false);
  assert.equal(serialized.includes('正式税务结论'), false);
  forbiddenActionWords.forEach((word) => {
    assert.equal(serialized.includes(word), false, `alerts model should not include ${word}`);
  });
  assert.ok(model.allAlerts.every((item) => item.boundaryText.includes('只读')));
});

test('manual and document alerts keep sensitive details out', () => {
  const model = buildAlertsPageModel(buildSource());
  const serialized = JSON.stringify(model);
  const manualAlert = model.allAlerts.find((item) => item.type === 'manual');
  const documentAlert = model.allAlerts.find((item) => item.type === 'documents');

  assert.ok(manualAlert.boundaryText.includes('不替代正式报关、报核、财务或税务依据'));
  assert.ok(documentAlert.boundaryText.includes('仅为内部资料完整性提醒'));
  assert.equal(serialized.includes('storagePath'), false);
  assert.equal(serialized.includes('contractSensitiveText'), false);
  assert.equal(serialized.includes('personalIdentity'), false);
});
