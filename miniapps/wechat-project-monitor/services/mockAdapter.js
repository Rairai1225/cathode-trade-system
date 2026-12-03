const overview = require('../mocks/overview');
const progress = require('../mocks/progress');
const risks = require('../mocks/risks');
const todos = require('../mocks/todos');
const weeklySummary = require('../mocks/weekly-summary');
const manualBalance = require('../mocks/manual-balance');
const documentsSummary = require('../mocks/documents-summary');
const profile = require('../mocks/profile');

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

module.exports = {
  getOverview() {
    return clone(overview);
  },

  getProgress() {
    return clone(progress);
  },

  getRisks() {
    return clone(risks);
  },

  getTodos() {
    return clone(todos);
  },

  getWeeklySummary() {
    return clone(weeklySummary);
  },

  getManualBalance() {
    return clone(manualBalance);
  },

  getDocumentsSummary() {
    return clone(documentsSummary);
  },

  getProfile() {
    return clone(profile);
  },

  getRoles() {
    return clone(profile.data.roles);
  }
};
