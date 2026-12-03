const assert = require('node:assert/strict');
const test = require('node:test');
const { withLanguage, getLanguage } = require('../utils/language');
const { normalizeMobileResource, projectMobileResourceForPages } = require('../services/mobile-read-model');
const currentApi = require('../services/mobile-read-model/fixtures/current-api-responses');
const { buildRiskDetailTopicModel } = require('../pages/topics/risks/riskDetailTopicModel');
const copy = require('../utils/strings.wxs');

test('preserves API-authored text when its spelling matches a translated status', () => {
  const response = structuredClone(currentApi.risks);
  Object.assign(response.data.risks[0], { title: '待确认', summary: '入库后待确认', owner: '待确认' });
  const view = projectMobileResourceForPages(normalizeMobileResource({ resourceKey: 'risks', sourceMode: 'api', rawResponse: response }));
  const model = buildRiskDetailTopicModel({ risksData: { ...view, dataState: { sourceType: 'api' } } });
  for (const [language, status] of [['en', 'Awaiting confirmation'], ['ja', '確認待ち']]) {
    assert.equal(copy.record(model.selectedRisk.title, language, false), '待确认');
    assert.equal(copy.record(model.selectedRisk.summary, language, false), '入库后待确认');
    assert(copy.field('责任人：{0}', language, model.selectedRisk.owner, false).endsWith('待确认'));
    assert.equal(copy.t('待确认', language), status);
  }
});

test('changing language persists the preference and preserves the record and read-only navigation', () => {
  const store = new Map();
  const tabs = [], titles = [];
  const previous = global.wx;
  global.wx = {
    getStorageSync: key => store.get(key),
    setStorageSync: (key, value) => store.set(key, value),
    setNavigationBarTitle: ({ title }) => titles.push(title),
    setTabBarItem: ({ text }) => tabs.push(text)
  };
  try {
    const makePage = title => {
      const page = withLanguage(title, { data: { id: 'DEMO-42', quantity: '13.25', unit: 'kg' } });
      page.setData = patch => Object.assign(page.data, patch);
      return page;
    };
    for (const [index, language, title] of [[1, 'en', 'Home'], [2, 'ja', 'ホーム'], [0, 'zh', '首页']]) {
      const home = makePage('首页');
      home.onLanguageChange({ detail: { value: index } });
      assert.equal(titles.at(-1), title);
      assert.equal(tabs.at(-5), title);
      assert.equal(tabs.at(-4), { zh: '交付进度', en: 'Deliveries', ja: '納品状況' }[language]);
      assert.equal(getLanguage(), language);
      const detail = makePage('交付详情');
      const before = tabs.length;
      detail.onShow();
      assert.equal(detail.data.lang, language);
      assert.equal(titles.at(-1), { zh: '交付详情', en: 'Delivery details', ja: '納品の詳細' }[language]);
      assert.deepEqual([detail.data.id, detail.data.quantity, detail.data.unit], ['DEMO-42', '13.25', 'kg']);
      assert.equal(tabs.length, before);
    }
    assert.deepEqual([...store.keys()], ['cathode.monitor.displayLanguage']);
  } finally {
    global.wx = previous;
  }
});
