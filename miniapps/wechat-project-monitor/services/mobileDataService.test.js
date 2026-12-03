const assert = require('node:assert/strict');
const test = require('node:test');

const mockAdapter = require('./mockAdapter');
const { createMobileDataService } = require('./mobileDataService');
const { buildAlertsPageModel } = require('../pages/alerts/alertsPageModel');

function createMemoryStorage(initialValues = {}) {
  const values = { ...initialValues };

  return {
    getStorageSync(key) {
      return values[key] || '';
    },
    setStorageSync(key, value) {
      values[key] = value;
    }
  };
}

test('uses mock mode by default and returns mock overview data', async () => {
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter: {},
    storage: createMemoryStorage()
  });

  const overview = await service.getOverview();

  assert.equal(service.getDataMode(), 'mock');
  assert.equal(overview.projectStatus, 'warning');
  assert.equal(overview.dataState.sourceLabel, '演示版');
  assert.equal(overview.dataState.fallbackToMock, false);
});

test('personal demo mode ignores API selection and never calls API adapter', async () => {
  const calls = [];
  const apiAdapter = {
    getOverview() {
      calls.push('overview');
      return Promise.resolve({
        success: true,
        data: {
          projectStatus: 'normal',
          projectStatusLabel: '正常',
          projectSummary: '主系统摘要。',
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getProgress() {
      calls.push('progress');
      return Promise.resolve({
        success: true,
        data: {
          nodes: [],
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getRisks() {
      calls.push('risks');
      return Promise.resolve({
        success: true,
        data: {
          risks: [],
          riskSummary: {},
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getTodos() {
      calls.push('todos');
      return Promise.resolve({
        success: true,
        data: {
          todos: [],
          todoSummary: {},
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getWeeklySummary() {
      calls.push('weeklySummary');
      return Promise.resolve({
        success: true,
        data: {
          completedItems: [],
          newRisks: [],
          nextWeekFocus: [],
          coordinationNeeds: [],
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getManualBalance() {
      calls.push('manualBalance');
      return Promise.resolve({
        success: true,
        data: {
          manualNo: 'SIM-MANUAL-API',
          status: 'normal',
          statusLabel: '正常',
          bondedMaterialBalance: {},
          finishedGoodsBalance: {},
          warningItems: [],
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    },
    getDocumentsSummary() {
      calls.push('documentsSummary');
      return Promise.resolve({
        success: true,
        data: {
          totalRequired: 1,
          completed: 1,
          missing: 0,
          missingItems: [],
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      });
    }
  };
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter,
    storage: createMemoryStorage()
  });

  assert.equal(service.setDataMode('api'), 'mock');
  assert.equal(service.getDataMode(), 'mock');
  assert.equal(service.isApiMode(), false);

  const overview = await service.getOverview();
  const progress = await service.getProgress();
  const risks = await service.getRisks();
  const todos = await service.getTodos();
  const weeklySummary = await service.getWeeklySummary();
  const manualBalance = await service.getManualBalance();
  const documentsSummary = await service.getDocumentsSummary();

  assert.deepEqual(calls, []);
  assert.equal(overview.dataState.sourceLabel, '演示版');
  assert.equal(progress.dataState.sourceLabel, '演示版');
  assert.equal(risks.dataState.sourceLabel, '演示版');
  assert.equal(todos.dataState.sourceLabel, '演示版');
  assert.equal(weeklySummary.dataState.sourceLabel, '演示版');
  assert.equal(manualBalance.dataState.sourceLabel, '演示版');
  assert.equal(documentsSummary.dataState.sourceLabel, '演示版');
});

test('personal demo mode does not enter API fallback state when API adapter would fail', async () => {
  let apiCalled = false;
  const apiAdapter = {
    getRisks() {
      apiCalled = true;
      return Promise.resolve({
        success: false,
        error: {
          code: 'unauthorized',
          message: '当前为 API 模式，但未配置本地调试 token。'
        }
      });
    }
  };
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter,
    storage: createMemoryStorage()
  });

  service.setDataMode('api');
  const risks = await service.getRisks();

  assert.equal(apiCalled, false);
  assert.equal(risks.risks.length, 2);
  assert.equal(risks.dataState.sourceLabel, '演示版');
  assert.equal(risks.dataState.fallbackToMock, false);
  assert.equal(risks.dataState.bannerText, '');
  assert.equal(risks.dataState.errorMessage, '');
});

test('personal demo profile always reports mock-only demo state', async () => {
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter: {
      getTodos() {
        return Promise.resolve({
          success: false,
          error: {
            code: 'network_error',
            message: '接口暂时不可用，已保留 Mock 模式用于演示。'
          }
        });
      }
    },
    storage: createMemoryStorage()
  });

  service.setDataMode('api');
  const todos = await service.getTodos();
  const profile = await service.getProfile();

  assert.equal(todos.todos.length, 3);
  assert.equal(todos.dataState.sourceLabel, '演示版');
  assert.equal(todos.dataState.fallbackToMock, false);
  assert.equal(profile.dataMode, 'mock');
  assert.equal(profile.dataModeLabel, 'Personal Demo');
  assert.match(profile.dataModeNotice, /只使用模拟数据/);
  assert.equal(profile.personalDemo.enabled, true);
});

test('personal demo rejects all non-mock data modes', () => {
  const storage = createMemoryStorage();
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter: {},
    storage
  });

  assert.equal(service.setDataMode('api'), 'mock');
  assert.equal(service.getDataMode(), 'mock');
  assert.equal(service.isApiMode(), false);
  assert.equal(service.setDataMode('invalid'), 'mock');
  assert.equal(service.getDataMode(), 'mock');
});

test('API mode uses the standard read model entry before returning page data', async () => {
  const storage = createMemoryStorage();
  const service = createMobileDataService({
    mockAdapter,
    personalDemoEnabled: false,
    storage,
    apiAdapter: {
      getOverview() {
        return Promise.resolve({
          success: true,
          data: {
            projectStatus: 'warning',
            projectStatusLabel: '需关注',
            projectSummary: '接口只读摘要。',
            todayAlerts: [],
            rawTransportMarker: 'must-not-reach-page',
            updatedAt: '2034-04-27T10:00:00.000Z'
          },
          meta: {
            dataMode: 'api',
            source: 'main-system',
            version: 'mobile-api-v1',
            generatedAt: '2034-04-27T10:00:00.000Z'
          }
        });
      }
    }
  });

  service.setDataMode('api');
  const overview = await service.getOverview();

  assert.equal(service.isApiMode(), true);
  assert.equal(overview.projectStatus, 'warning');
  assert.equal(overview.projectSummary, '接口只读摘要。');
  assert.equal(Object.prototype.hasOwnProperty.call(overview, 'rawTransportMarker'), false);
  assert.equal(overview.dataState.sourceType, 'api');
  assert.equal(overview.dataState.meta.readModelVersion, 'mobile-read-model-v1');
  assert.equal(overview.dataState.meta.transportVersion, 'current-mobile-api');
  assert.equal(overview.dataState.meta.isPartial, true);
  assert.equal(JSON.stringify(overview).includes('SIM-PATH'), false);
});

test('API failure still falls back through the demo read model', async () => {
  const service = createMobileDataService({
    mockAdapter,
    personalDemoEnabled: false,
    storage: createMemoryStorage(),
    apiAdapter: {
      getProgress() {
        return Promise.resolve({
          success: false,
          error: {
            code: 'network_error',
            message: '接口暂时不可用。'
          }
        });
      }
    }
  });

  service.setDataMode('api');
  const progress = await service.getProgress();

  assert.equal(progress.tradePaths.length, 2);
  assert.equal(progress.dataState.fallbackToMock, true);
  assert.equal(progress.dataState.meta.readModelVersion, 'mobile-read-model-v1');
  assert.equal(progress.dataState.meta.sourceMode, 'demo');
  assert.equal(progress.dataState.meta.isFallback, true);
});

test('projected service resources preserve the unified alert identities used by page models', async () => {
  const service = createMobileDataService({
    mockAdapter,
    apiAdapter: {},
    storage: createMemoryStorage()
  });
  const [overview, progress, risksData, todosData, weeklySummary, manualBalance, documentsSummary] = await Promise.all([
    service.getOverview(),
    service.getProgress(),
    service.getRisks(),
    service.getTodos(),
    service.getWeeklySummary(),
    service.getManualBalance(),
    service.getDocumentsSummary()
  ]);
  const model = buildAlertsPageModel({
    overview,
    progress,
    risksData,
    todosData,
    weeklySummary,
    manualBalance,
    documentsSummary
  });

  assert.equal(model.allAlerts.length, 10);
  assert.equal(new Set(model.allAlerts.map((item) => item.alertId)).size, 10);
  assert.deepEqual(
    [...new Set(model.allAlerts.map((item) => item.primaryType))].sort(),
    ['coordination', 'documents', 'manual', 'progress', 'risk', 'todo']
  );
  assert.ok(documentsSummary.missingItems.every((item) => item.alertId && item.sourceId));
  assert.ok(progress.tradePaths.every((item) => item.alertId && item.sourceType && item.sourceId));
});
