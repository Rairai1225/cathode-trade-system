const {
  API_BASE_URL,
  API_PATHS,
  API_TIMEOUT_MS,
  DEBUG_BEARER_TOKEN_STORAGE_KEY
} = require('../config/apiConfig');

function getDefaultRequest() {
  if (typeof wx !== 'undefined' && wx.request) {
    return wx.request.bind(wx);
  }

  return null;
}

function getDefaultStorage() {
  if (typeof wx !== 'undefined' && wx.getStorageSync) {
    return wx;
  }

  return {
    getStorageSync() {
      return '';
    }
  };
}

function getStoredDebugToken(storage) {
  if (!storage || !storage.getStorageSync) {
    return '';
  }

  const value = storage.getStorageSync(DEBUG_BEARER_TOKEN_STORAGE_KEY);

  return typeof value === 'string' ? value.trim() : '';
}

function buildSafeError(code, message) {
  return {
    success: false,
    data: null,
    meta: null,
    error: {
      code,
      message
    }
  };
}

function buildGeneralApiError(code) {
  return buildSafeError(code, '接口暂时不可用，已保留 Mock 模式用于演示。');
}

function normalizeSuccessResponse(response) {
  const body = response && response.data;

  if (response && response.statusCode === 401) {
    return buildSafeError('unauthorized', '当前为 API 模式，但未配置本地调试 token。');
  }

  if (!body || typeof body !== 'object' || typeof body.success !== 'boolean') {
    return buildGeneralApiError('invalid_response');
  }

  if (!body.success) {
    return buildGeneralApiError('api_error');
  }

  if (!body.data || typeof body.data !== 'object') {
    return buildGeneralApiError('empty_data');
  }

  return {
    success: true,
    data: body.data,
    meta: body.meta || null,
    error: null
  };
}

function createApiAdapter(options = {}) {
  const request = options.request || getDefaultRequest();
  const storage = options.storage || getDefaultStorage();
  const getDebugToken =
    options.getDebugToken ||
    (() => getStoredDebugToken(storage));
  const baseUrl = options.baseUrl || API_BASE_URL;
  const timeout = options.timeout || API_TIMEOUT_MS;

  function requestEndpoint(endpointName) {
    const path = API_PATHS[endpointName];

    if (!path) {
      return Promise.resolve(buildGeneralApiError('unknown_endpoint'));
    }

    if (!request) {
      return Promise.resolve(buildGeneralApiError('request_unavailable'));
    }

    const debugToken = getDebugToken();
    const header = {};

    if (debugToken) {
      header.Authorization = `Bearer ${debugToken}`;
    }

    return new Promise((resolve) => {
      request({
        url: `${baseUrl}${path}`,
        method: 'GET',
        timeout,
        header,
        success(response) {
          resolve(normalizeSuccessResponse(response));
        },
        fail() {
          resolve(buildGeneralApiError('network_error'));
        }
      });
    });
  }

  return {
    getOverview() {
      return requestEndpoint('overview');
    },

    getProgress() {
      return requestEndpoint('progress');
    },

    getRisks() {
      return requestEndpoint('risks');
    },

    getTodos() {
      return requestEndpoint('todos');
    },

    getWeeklySummary() {
      return requestEndpoint('weeklySummary');
    },

    getManualBalance() {
      return requestEndpoint('manualBalance');
    },

    getDocumentsSummary() {
      return requestEndpoint('documentsSummary');
    }
  };
}

module.exports = {
  createApiAdapter,
  getStoredDebugToken,
  normalizeSuccessResponse,
  ...createApiAdapter()
};
