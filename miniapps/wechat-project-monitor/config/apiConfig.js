const LOCAL_API_BASE_URL = 'http://127.0.0.1:3001';

const API_PATHS = {
  overview: '/api/v1/mobile/overview',
  progress: '/api/v1/mobile/progress',
  risks: '/api/v1/mobile/risks',
  todos: '/api/v1/mobile/todos',
  weeklySummary: '/api/v1/mobile/weekly-summary',
  manualBalance: '/api/v1/mobile/manual-balance',
  documentsSummary: '/api/v1/mobile/documents-summary'
};

const API_TIMEOUT_MS = 8000;
const DEBUG_BEARER_TOKEN_STORAGE_KEY = 'wechatProjectMonitorApiDebugToken';

module.exports = {
  API_BASE_URL: LOCAL_API_BASE_URL,
  API_PATHS,
  API_TIMEOUT_MS,
  DEBUG_BEARER_TOKEN_STORAGE_KEY
};
