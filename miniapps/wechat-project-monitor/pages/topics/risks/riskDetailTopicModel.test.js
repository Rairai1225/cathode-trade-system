const assert = require('node:assert/strict');
const test = require('node:test');

const risksData = require('../../../mocks/risks').data;
const { buildRiskDetailTopicModel } = require('./riskDetailTopicModel');

test('builds selected risk detail topic from risk id', () => {
  const model = buildRiskDetailTopicModel({
    risksData,
    selectedRiskId: 'SIM-ALERT-DIRECT-SHIPMENT-RISK'
  });

  assert.equal(model.header.title, '风险详情专题');
  assert.equal(model.selectedRisk.id, 'SIM-ALERT-DIRECT-SHIPMENT-RISK');
  assert.ok(model.detailRows.some((item) => item.label === '风险等级'));
  assert.ok(model.detailRows.some((item) => item.label === '责任部门'));
  assert.ok(model.otherRisks.length >= 1);
});

test('risk detail topic remains read-only without action affordances', () => {
  const model = buildRiskDetailTopicModel({
    risksData,
    selectedRiskId: 'SIM-ALERT-TRANSFER-RETURN-RISK'
  });
  const serialized = JSON.stringify(model);

  assert.ok(model.boundaryNotes.some((note) => note.includes('仅展示风险原因、影响范围和建议关注')));
  assert.equal(serialized.includes('actionButtonText'), false);
  assert.equal(serialized.includes('submitButtonText'), false);
  assert.equal(serialized.includes('approveButtonText'), false);
});

test('risk detail topic falls back to highest priority risk when id is absent', () => {
  const model = buildRiskDetailTopicModel({
    risksData,
    selectedRiskId: ''
  });

  assert.equal(model.selectedRisk.id, 'SIM-ALERT-TRANSFER-RETURN-RISK');
  assert.equal(model.header.statusLabel.includes('P0'), false);
  assert.match(model.header.statusLabel, /立即关注|本周关注|持续跟进/);
});
