const mockAdapter = require('./mockAdapter');
const apiAdapter = require('./apiAdapter');
const {
  DATA_MODES,
  DEFAULT_DATA_MODE,
  DATA_MODE_STORAGE_KEY,
  normalizeDataMode
} = require('../config/dataMode');
const {
  PERSONAL_DEMO_ENABLED,
  PERSONAL_DEMO_DATA_MODE,
  PERSONAL_DEMO_DATA_SOURCE_LABEL,
  PERSONAL_DEMO_BANNER,
  PERSONAL_DEMO_ABOUT
} = require('../config/personalDemo');
const {
  normalizeMobileResource,
  projectMobileResourceForPages
} = require('./mobile-read-model/index.js');

const STORAGE_ROLE_KEY = 'demoRoleCode';
const RESOURCE_KEYS_BY_GETTER = {
  getOverview: 'overview',
  getProgress: 'progress',
  getRisks: 'risks',
  getTodos: 'todos',
  getWeeklySummary: 'weekly-summary',
  getManualBalance: 'manual-balance',
  getDocumentsSummary: 'documents-summary'
};

function getDefaultStorage() {
  if (typeof wx !== 'undefined' && wx.getStorageSync) {
    return wx;
  }

  return {
    getStorageSync() {
      return '';
    },
    setStorageSync() {}
  };
}

function createMobileDataService(options = {}) {
  const mock = options.mockAdapter || mockAdapter;
  const api = options.apiAdapter || apiAdapter;
  const storage = options.storage || getDefaultStorage();
  const appProvider = options.appProvider || (typeof getApp === 'function' ? getApp : null);
  const personalDemoEnabled = options.personalDemoEnabled === undefined
    ? PERSONAL_DEMO_ENABLED
    : Boolean(options.personalDemoEnabled);
  const normalizeResource = options.normalizeResource || normalizeMobileResource;
  const projectResource = options.projectResource || projectMobileResourceForPages;

  function getStoredRoleCode() {
    return storage.getStorageSync(STORAGE_ROLE_KEY) || '';
  }

  function setStoredRoleCode(roleCode) {
    if (storage.setStorageSync) {
      storage.setStorageSync(STORAGE_ROLE_KEY, roleCode);
    }
  }

  function getDataMode() {
    if (personalDemoEnabled) {
      return PERSONAL_DEMO_DATA_MODE;
    }

    return normalizeDataMode(storage.getStorageSync(DATA_MODE_STORAGE_KEY) || DEFAULT_DATA_MODE);
  }

  function syncAppData(partialData) {
    if (!appProvider) {
      return;
    }

    const app = appProvider();

    if (app && app.globalData) {
      Object.assign(app.globalData, partialData);
    }
  }

  function setDataMode(mode) {
    if (personalDemoEnabled) {
      if (storage.setStorageSync) {
        storage.setStorageSync(DATA_MODE_STORAGE_KEY, PERSONAL_DEMO_DATA_MODE);
      }

      syncAppData({
        dataMode: PERSONAL_DEMO_DATA_MODE
      });

      return PERSONAL_DEMO_DATA_MODE;
    }

    const normalizedMode = normalizeDataMode(mode);

    if (storage.setStorageSync) {
      storage.setStorageSync(DATA_MODE_STORAGE_KEY, normalizedMode);
    }

    syncAppData({
      dataMode: normalizedMode
    });

    return normalizedMode;
  }

  function isApiMode() {
    if (personalDemoEnabled) {
      return false;
    }

    return getDataMode() === DATA_MODES.api;
  }

  function buildDataState(sourceType, options = {}) {
    const fallbackToMock = Boolean(options.fallbackToMock);

    return {
      requestedMode: options.requestedMode || getDataMode(),
      sourceType,
      sourceLabel: personalDemoEnabled
        ? PERSONAL_DEMO_DATA_SOURCE_LABEL
        : sourceType === DATA_MODES.api
          ? 'API / 主系统数据'
          : 'Mock / 演示数据',
      fallbackToMock,
      bannerText: fallbackToMock ? 'API 联调失败，当前使用 Mock 兜底' : '',
      errorMessage: options.errorMessage || '',
      meta: options.meta || null
    };
  }

  function attachDataState(data, dataState) {
    return {
      ...(data || {}),
      dataState
    };
  }

  function unwrapData(response) {
    return response.data;
  }

  function normalizeAndProject(getterName, rawResponse, sourceMode, options = {}) {
    const normalized = normalizeResource({
      resourceKey: RESOURCE_KEYS_BY_GETTER[getterName],
      rawResponse,
      sourceMode,
      transportVersion: sourceMode === 'demo' ? 'demo-v1' : 'current-mobile-api',
      isFallback: options.fallbackToMock
    });

    if (!normalized.success) {
      return {
        success: false,
        error: normalized.error,
        meta: normalized.meta
      };
    }

    return {
      success: true,
      data: projectResource(normalized),
      meta: normalized.meta
    };
  }

  function getMockData(getterName, options = {}) {
    const projected = normalizeAndProject(getterName, mock[getterName](), 'demo', options);
    return attachDataState(
      projected.success ? projected.data : {},
      buildDataState(DATA_MODES.mock, {
        ...options,
        errorMessage: options.errorMessage || (projected.error && projected.error.message) || '',
        meta: projected.meta
      })
    );
  }

  async function getApiOrMock(getterName) {
    if (personalDemoEnabled) {
      return getMockData(getterName);
    }

    if (!isApiMode() || !api[getterName]) {
      return getMockData(getterName);
    }

    const apiResponse = await api[getterName]();

    if (apiResponse && apiResponse.success) {
      const projected = normalizeAndProject(getterName, apiResponse, 'api');
      if (projected.success) {
        return attachDataState(
          projected.data,
          buildDataState(DATA_MODES.api, {
            requestedMode: DATA_MODES.api,
            meta: projected.meta
          })
        );
      }
    }

    const failedNormalization = normalizeAndProject(getterName, apiResponse, 'api');
    return getMockData(getterName, {
      requestedMode: DATA_MODES.api,
      fallbackToMock: true,
      errorMessage:
        (apiResponse && apiResponse.error && apiResponse.error.message) ||
        (failedNormalization.error && failedNormalization.error.message) ||
        '接口暂时不可用，已保留 Mock 模式用于演示。',
      meta: failedNormalization.meta
    });
  }

  function getOverview() {
    return getApiOrMock('getOverview');
  }

  function getProgress() {
    return getApiOrMock('getProgress');
  }

  function getRisks() {
    return getApiOrMock('getRisks');
  }

  function getTodos() {
    return getApiOrMock('getTodos');
  }

  function getWeeklySummary() {
    return getApiOrMock('getWeeklySummary');
  }

  function getManualBalance() {
    return getApiOrMock('getManualBalance');
  }

  function getDocumentsSummary() {
    return getApiOrMock('getDocumentsSummary');
  }

  function getProfile() {
    const profile = unwrapData(mock.getProfile());
    const dataMode = getDataMode();

    if (personalDemoEnabled) {
      return attachDataState(
        {
          ...profile,
          dataMode: PERSONAL_DEMO_DATA_MODE,
          dataModeLabel: 'Personal Demo',
          dataSource: PERSONAL_DEMO_DATA_SOURCE_LABEL,
          prototypeNotice:
            'Personal Demo 仅展示进料加工移动端管理思路，所有页面只使用模拟数据。',
          dataModeNotice: 'Personal Demo 只使用模拟数据，不请求真实后端。',
          personalDemo: {
            enabled: true,
            banner: PERSONAL_DEMO_BANNER,
            about: PERSONAL_DEMO_ABOUT
          }
        },
        buildDataState(DATA_MODES.mock)
      );
    }

    return attachDataState(
      {
        ...profile,
        dataMode,
        dataModeLabel: dataMode === DATA_MODES.api ? 'API' : 'Mock',
        dataSource:
          dataMode === DATA_MODES.api
            ? 'API / 主系统数据（7 个移动端只读接口）；我的页为本地演示状态'
            : 'Mock / 演示数据',
        prototypeNotice:
          dataMode === DATA_MODES.api
            ? '当前为 API 联调模式：首页、进度、风险、待办及摘要模块尝试读取主系统只读接口；我的页仍使用 Mock 和本地状态。'
            : profile.prototypeNotice,
        dataModeNotice:
          dataMode === DATA_MODES.api
            ? '当前 API 模式可读取 7 个移动端只读接口；我的页仍为本地演示状态。'
            : '当前使用本地 Mock 数据，不请求真实后端。'
      },
      buildDataState(dataMode === DATA_MODES.api ? DATA_MODES.api : DATA_MODES.mock)
    );
  }

  function getRoles() {
    return mock.getRoles();
  }

  function findRole(roleCode) {
    const profile = getProfile();
    const targetCode = roleCode || profile.currentRole.roleCode;

    return profile.roles.find((role) => role.roleCode === targetCode) || profile.roles[0];
  }

  function getCurrentRole() {
    const storedRoleCode = getStoredRoleCode();
    return findRole(storedRoleCode);
  }

  function setCurrentRole(roleCode) {
    const role = findRole(roleCode);

    setStoredRoleCode(role.roleCode);
    syncAppData({
      currentRoleCode: role.roleCode
    });

    return role;
  }

  return {
    getOverview,
    getProgress,
    getRisks,
    getTodos,
    getWeeklySummary,
    getManualBalance,
    getDocumentsSummary,
    getProfile,
    getRoles,
    getCurrentRole,
    setCurrentRole,
    getDataMode,
    setDataMode,
    isApiMode
  };
}

module.exports = {
  createMobileDataService,
  ...createMobileDataService()
};
