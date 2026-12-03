const { version } = require("../package.json");

const APP_NAME = "进料加工管理平台";

function buildHealthData({
  serverTime = new Date().toISOString(),
  environment = process.env.NODE_ENV || "development",
  database = "ok",
} = {}) {
  return {
    serverTime,
    appName: APP_NAME,
    version,
    environment,
    database,
  };
}

module.exports = {
  APP_NAME,
  buildHealthData,
};
