const DATA_MODES = {
  mock: 'mock',
  api: 'api'
};

const DEFAULT_DATA_MODE = DATA_MODES.mock;
const DATA_MODE_STORAGE_KEY = 'wechatProjectMonitorDataMode';

function normalizeDataMode(mode) {
  return mode === DATA_MODES.api ? DATA_MODES.api : DATA_MODES.mock;
}

module.exports = {
  DATA_MODES,
  DEFAULT_DATA_MODE,
  DATA_MODE_STORAGE_KEY,
  normalizeDataMode
};
