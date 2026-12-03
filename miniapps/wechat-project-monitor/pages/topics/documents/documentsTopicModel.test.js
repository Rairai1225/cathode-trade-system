const assert = require('node:assert/strict');
const test = require('node:test');

const documentsSummary = require('../../../mocks/documents-summary').data;
const { buildDocumentsTopicModel } = require('./documentsTopicModel');

test('builds documents topic with categories and status groups', () => {
  const model = buildDocumentsTopicModel(documentsSummary);

  assert.equal(model.header.title, '资料准备情况');
  assert.equal(model.summaryCards.length, 3);
  assert.deepEqual(
    model.categoryCards.map((item) => item.title),
    ['出口资料', '手册资料', '质检资料', '归档资料']
  );
  assert.ok(model.statusGroups.some((item) => item.title === '待盖章资料'));
  assert.ok(model.statusGroups.some((item) => item.title === '已归档资料'));
});

test('documents topic keeps attachment and sensitive content out of the model', () => {
  const model = buildDocumentsTopicModel(documentsSummary);
  const serialized = JSON.stringify(model);

  assert.equal(serialized.includes('storagePath'), false);
  assert.equal(serialized.includes('contractSensitiveText'), false);
  assert.equal(serialized.includes('personalIdentity'), false);
  assert.ok(model.boundaryNotes.some((note) => note.includes('不展示附件原文')));
  assert.ok(model.boundaryNotes.some((note) => note.includes('合同敏感条款')));
});

test('documents topic handles empty API data safely', () => {
  const model = buildDocumentsTopicModel({
    totalRequired: 0,
    completed: 0,
    missing: 0,
    dataState: {
      sourceType: 'api',
      sourceLabel: 'API / 主系统数据',
      fallbackToMock: false
    }
  });

  assert.equal(model.dataState.sourceLabel, 'API / 主系统数据');
  assert.equal(model.statusGroups.length, 0);
  assert.equal(model.categoryCards.length, 0);
  assert.equal(model.pageState.stateCode, 'empty');
  assert.equal(model.pageState.showContent, false);
  assert.equal(JSON.stringify(model).includes('暂无缺口'), false);
  assert.ok(model.boundaryNotes.some((note) => note.includes('仅供查看')));
  assert.equal(JSON.stringify(model.boundaryNotes).includes('正式微信登录'), false);
});

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ui = require('../../../utils/strings.wxs');
const { normalizeMobileResource, projectMobileResourceForPages } = require('../../../services/mobile-read-model');
const currentApi = require('../../../services/mobile-read-model/fixtures/current-api-responses');

function readApiCounts(totalRequired, completed, missing) {
  const rawResponse = structuredClone(currentApi['documents-summary']);
  Object.assign(rawResponse.data, { totalRequired, completed, missing });
  const result = normalizeMobileResource({ resourceKey: 'documents-summary', sourceMode: 'api', rawResponse });
  assert.equal(result.success, true);
  const document = projectMobileResourceForPages(result);
  return buildDocumentsTopicModel({ ...document, dataState: { sourceType: 'api' } });
}

test('document summary formats actual API counts in all three languages, including zero', () => {
  const template = readFileSync(join(__dirname, 'index.wxml'), 'utf8');
  assert.ok(template.includes('ui.t(header.summary, lang, header.required, header.ready, header.missing)'));
  for (const [total, ready, missing] of [[1234, 1231, 3], [1, 1, 0], [0, 0, 0]]) {
    const { header, summaryCards } = readApiCounts(String(total), ready, missing);
    assert.deepEqual(summaryCards.map((card) => card.value), [total, ready, missing]);
    const render = (language) => ui.t(header.summary, language, header.required, header.ready, header.missing);
    assert.equal(render('zh'), `共需 ${total} 份资料，已备 ${ready} 份，还缺 ${missing} 份。`);
    assert.equal(render('en'), `Documents required: ${total}. Ready: ${ready}. Missing: ${missing}.`);
    assert.equal(render('ja'), `必要な書類は${total}件です。準備済みは${ready}件、不足は${missing}件です。`);
  }
});

test('invalid and missing API counts remain unknown and retain known figures', () => {
  for (const missing of [null, undefined, '', -1, 1.5, 'invalid']) {
    const { header, summaryCards, statusGroups } = readApiCounts(9, 4, missing);
    assert.equal(header.missing, null);
    assert.deepEqual(summaryCards.map((card) => card.value), [9, 4]);
    assert.equal(ui.t(header.summary, 'zh'), '资料数量尚未确认。');
    assert.equal(ui.t(header.summary, 'en'), 'Document counts are not available yet.');
    assert.equal(ui.t(header.summary, 'ja'), '書類の件数はまだ確認できていません。');
    assert.ok(!statusGroups.some((group) => group.id === 'missing' && group.count === 0));
  }
  const model = buildDocumentsTopicModel({ totalRequired: 18, completed: 6, missing: 12 });
  assert.equal(model.pageState.showContent, true);
});
