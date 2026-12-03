const assert = require('node:assert/strict');
const test = require('node:test');

const { API_PATHS } = require('../config/apiConfig');
const { createApiAdapter } = require('./apiAdapter');

function createRequestStub(responder) {
  const calls = [];

  function request(options) {
    calls.push(options);
    responder(options);
  }

  return {
    request,
    calls
  };
}

test('requests mobile overview with GET and the configured local development path', async () => {
  const stub = createRequestStub((options) => {
    options.success({
      statusCode: 200,
      data: {
        success: true,
        data: {
          projectStatus: 'normal',
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      }
    });
  });
  const adapter = createApiAdapter({
    request: stub.request,
    getDebugToken: () => ''
  });

  const result = await adapter.getOverview();

  assert.equal(stub.calls.length, 1);
  assert.equal(stub.calls[0].url, `http://127.0.0.1:3001${API_PATHS.overview}`);
  assert.equal(stub.calls[0].method, 'GET');
  assert.equal(stub.calls[0].header.Authorization, undefined);
  assert.equal(result.success, true);
  assert.equal(result.data.projectStatus, 'normal');
  assert.equal(result.meta.source, 'main-system');
});

test('requests second-batch mobile endpoints with GET and configured paths', async () => {
  const requestedPaths = [];
  const stub = createRequestStub((options) => {
    requestedPaths.push(options.url);
    options.success({
      statusCode: 200,
      data: {
        success: true,
        data: {
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      }
    });
  });
  const adapter = createApiAdapter({
    request: stub.request,
    getDebugToken: () => ''
  });

  await adapter.getTodos();
  await adapter.getWeeklySummary();
  await adapter.getManualBalance();
  await adapter.getDocumentsSummary();

  assert.deepEqual(requestedPaths, [
    `http://127.0.0.1:3001${API_PATHS.todos}`,
    `http://127.0.0.1:3001${API_PATHS.weeklySummary}`,
    `http://127.0.0.1:3001${API_PATHS.manualBalance}`,
    `http://127.0.0.1:3001${API_PATHS.documentsSummary}`
  ]);
  assert.equal(stub.calls.every((call) => call.method === 'GET'), true);
});

test('reads bearer credential only from injected local debug token provider', async () => {
  const temporaryCredential = 'local-debug-placeholder';
  const stub = createRequestStub((options) => {
    options.success({
      statusCode: 200,
      data: {
        success: true,
        data: {
          nodes: [],
          updatedAt: '2034-04-27 10:00'
        },
        meta: {
          dataMode: 'api',
          source: 'main-system'
        }
      }
    });
  });
  const adapter = createApiAdapter({
    request: stub.request,
    getDebugToken: () => temporaryCredential
  });

  const result = await adapter.getProgress();

  assert.equal(result.success, true);
  assert.equal(stub.calls[0].url, `http://127.0.0.1:3001${API_PATHS.progress}`);
  assert.equal(stub.calls[0].header.Authorization, `Bearer ${temporaryCredential}`);
});

test('maps 401 responses to a friendly local debug token message', async () => {
  const stub = createRequestStub((options) => {
    options.success({
      statusCode: 401,
      data: {
        success: false,
        message: 'Unauthorized'
      }
    });
  });
  const adapter = createApiAdapter({
    request: stub.request,
    getDebugToken: () => ''
  });

  const result = await adapter.getRisks();

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'unauthorized');
  assert.equal(result.error.message, '当前为 API 模式，但未配置本地调试 token。');
});

test('maps success=false responses to a safe API error', async () => {
  const stub = createRequestStub((options) => {
    options.success({
      statusCode: 200,
      data: {
        success: false,
        message: 'database stack should not be shown'
      }
    });
  });
  const adapter = createApiAdapter({
    request: stub.request,
    getDebugToken: () => ''
  });

  const result = await adapter.getOverview();

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'api_error');
  assert.equal(result.error.message, '接口暂时不可用，已保留 Mock 模式用于演示。');
});

test('maps request failures and malformed responses to safe errors', async () => {
  const failedStub = createRequestStub((options) => {
    options.fail({
      errMsg: 'request:fail timeout'
    });
  });
  const failedAdapter = createApiAdapter({
    request: failedStub.request,
    getDebugToken: () => ''
  });

  const failedResult = await failedAdapter.getOverview();

  assert.equal(failedResult.success, false);
  assert.equal(failedResult.error.code, 'network_error');
  assert.equal(failedResult.error.message, '接口暂时不可用，已保留 Mock 模式用于演示。');

  const malformedStub = createRequestStub((options) => {
    options.success({
      statusCode: 200,
      data: {
        ok: true
      }
    });
  });
  const malformedAdapter = createApiAdapter({
    request: malformedStub.request,
    getDebugToken: () => ''
  });

  const malformedResult = await malformedAdapter.getProgress();

  assert.equal(malformedResult.success, false);
  assert.equal(malformedResult.error.code, 'invalid_response');
  assert.equal(malformedResult.error.message, '接口暂时不可用，已保留 Mock 模式用于演示。');
});
