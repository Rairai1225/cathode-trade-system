const scenario = require('./demo-trade-paths');
const { buildCompatibilityMocks } = require('./scenario-builders');

module.exports = buildCompatibilityMocks(scenario);
