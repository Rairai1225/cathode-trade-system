const assert = require('node:assert/strict');
const test = require('node:test');

const { buildHomeDashboardModel, pickDashboardDataState } = require('./homeDashboardModel');

const apiState = {
  sourceType: 'api',
  sourceLabel: 'API / 主系统数据',
  fallbackToMock: false,
  bannerText: ''
};

const mockState = {
  sourceType: 'mock',
  sourceLabel: 'Mock / 演示数据',
  fallbackToMock: false,
  bannerText: ''
};

const fallbackState = {
  sourceType: 'mock',
  sourceLabel: 'Mock / 演示数据',
  fallbackToMock: true,
  bannerText: 'API 联调失败，当前使用 Mock 兜底',
  errorMessage: '接口暂时不可用，已保留 Mock 模式用于演示。'
};

function collectHomeVisibleText(model) {
  return [
    model.topBar.title,
    model.topBar.productName,
    ...(model.topBar.tags || []),
    model.overallCard.title,
    model.overallCard.statusLabel,
    model.overallCard.exportImpact,
    model.overallCard.summary,
    ...(model.tradePathCards || []).flatMap((item) => [
      item.name,
      item.counterpart,
      item.statusLabel,
      item.currentNode,
      item.riskLevel,
      item.weeklyAction,
      item.exportImpact,
      item.actionLabel
    ]),
    ...(model.todayFocusItems || []).flatMap((item) => [
      item.title,
      item.pathName,
      item.departmentLabel,
      item.severityLabel,
      item.suggestionText
    ])
  ].filter(Boolean).join('\n');
}

test('dashboard data state prefers explicit API fallback over partial API success', () => {
  const state = pickDashboardDataState([
    { dataState: apiState },
    { dataState: fallbackState },
    { dataState: apiState }
  ]);

  assert.equal(state.bannerText, 'API 联调失败，当前使用 Mock 兜底');
  assert.equal(state.fallbackToMock, true);
});

test('dashboard data state displays API source when all visible sources are API', () => {
  const state = pickDashboardDataState([
    { dataState: apiState },
    { dataState: apiState }
  ]);

  assert.equal(state.sourceLabel, 'API / 主系统数据');
  assert.equal(state.fallbackToMock, false);
});

test('home dashboard model is a compact two-path leadership board', () => {
  const model = buildHomeDashboardModel({
    overview: {
      projectStatus: 'warning',
      projectStatusLabel: '需关注',
      projectSummary: '主系统摘要。',
      productName: 'NCM-D01',
      pathCount: 2,
      exportImpact: '需关注',
      tradePaths: [
        {
          id: 'direct-export',
          name: '直接出口',
          product: 'NCM-D01',
          statusLabel: '需关注',
          status: 'warning',
          currentNode: '出口资料待补',
          riskLevel: '中',
          weeklyAction: '补齐资料后交关务复核',
          exportImpact: '需关注'
        },
        {
          id: 'transfer-delivery',
          name: '结转交付',
          product: 'NCM-D01',
          statusLabel: '高风险',
          status: 'danger',
          currentNode: '返还前驱体',
          riskLevel: '高',
          weeklyAction: '确认返还节奏',
          exportImpact: '可能影响'
        }
      ],
      todayFocus: [
        { id: 'focus-1', title: '直接出口路径资料待补', pathName: '直接出口', suggestedAction: '销售补齐资料' },
        { id: 'focus-2', title: '结转交付路径返还节奏待确认', pathName: '结转交付', suggestedAction: '生产确认节奏' },
        { id: 'focus-3', title: '出口资料复核', pathName: '直接出口', suggestedAction: '关务复核资料' },
        { id: 'focus-4', title: '不应展示的第四条', pathName: '结转交付', suggestedAction: '不展示' }
      ],
      riskSummary: { total: 1, p0: 0, p1: 1, summary: '风险摘要。' },
      todoSummary: { overdue: 0, summary: '待办摘要。' },
      todayAlerts: [],
      coordinationItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    progress: {
      summary: '主链路摘要。',
      nodes: [],
      updatedAt: '2034-04-27 10:00'
    },
    weeklySummary: {
      completedItems: [],
      newRisks: [],
      nextWeekFocus: [{ id: 'focus-1', title: '下周关注资料', summary: '内部管理摘要。', updatedAt: '2034-04-27 10:00' }],
      coordinationNeeds: [],
      updatedAt: '2034-04-27 10:00'
    },
    manualBalance: {
      manualNo: 'SIM-MANUAL-001',
      status: 'warning',
      statusLabel: '需关注',
      bondedMaterialBalance: { quantity: 2, unit: '项', summary: '内部管理摘要。' },
      finishedGoodsBalance: { quantity: 1, unit: '项', summary: '内部管理摘要。' },
      warningItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    documentsSummary: {
      totalRequired: 5,
      completed: 3,
      missing: 2,
      missingItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    profile: {
      dataMode: 'api',
      prototypeNotice: 'API 模式仅用于内部联调。'
    }
  });

  assert.equal(model.topBar.title, '进料加工项目看板');
  assert.equal(model.topBar.productName, 'NCM-D01');
  assert.deepEqual(model.topBar.tags, ['演示版', '只读', '非正式']);
  assert.equal(model.overallCard.pathCount, 2);
  assert.equal(model.overallCard.exportImpact, '需关注');
  assert.equal(model.tradePathCards.length, 2);
  assert.deepEqual(
    model.tradePathCards.map((item) => item.name),
    ['直接出口', '结转交付']
  );
  assert.equal(model.todayFocusItems.length, 3);
  assert.ok(model.todayFocusItems.every((item) => item.suggestionText));
  assert.ok(model.todayFocusItems.every((item) => !item.suggestionText.includes('建议关注：建议关注')));
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'showcaseEntry'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'alertCenter'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(model, 'dataState'), false);

  const visibleText = collectHomeVisibleText(model);
  assert.equal(visibleText.includes('Mock'), false);
  assert.equal(visibleText.includes('Personal Demo'), false);
  assert.equal(visibleText.includes('成果演示'), false);
  assert.equal(visibleText.includes('P0'), false);
  assert.equal(visibleText.includes('P1'), false);
  assert.equal(visibleText.includes('P2'), false);
  assert.equal(visibleText.includes('P3'), false);
  assert.equal(visibleText.includes('warning'), false);
  assert.equal(visibleText.includes('[object Object]'), false);
  assert.equal(visibleText.includes('建议关注：建议关注'), false);

  const serialized = JSON.stringify(model);
  assert.equal(serialized.includes('leadershipShowcase'), false);
  assert.equal(serialized.includes('systemValueCards'), false);
  assert.equal(serialized.includes('keyMetrics'), false);
  assert.equal(serialized.includes('manualDigest'), false);
  assert.equal(serialized.includes('weeklyDigest'), false);
  assert.equal(serialized.includes('coordinationItems'), false);
  assert.equal(serialized.includes('不代表公司正式上线'), false);
  assert.equal(serialized.includes('正式使用需公司统一评估'), false);
  assert.equal(serialized.includes('不替代正式海关'), false);
});

test('home dashboard model falls back to derived path summary safely', () => {
  const model = buildHomeDashboardModel({
    overview: {
      projectStatus: 'warning',
      projectStatusLabel: '需关注',
      projectSummary: '主系统摘要。',
      riskSummary: { total: 1, p0: 0, p1: 1, summary: '风险摘要。' },
      todoSummary: { overdue: 0, summary: '待办摘要。' },
      todayAlerts: [],
      coordinationItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    progress: {
      summary: '主链路摘要。',
      tradePaths: [
        {
          id: 'direct-export',
          name: '直接出口',
          product: 'NCM-D01',
          statusLabel: '需关注',
          status: 'warning',
          currentNode: '资料待补',
          riskLevel: '中',
          weeklyAction: '补齐资料',
          exportImpact: '需关注'
        },
        {
          id: 'transfer-delivery',
          name: '结转交付',
          product: 'NCM-D01',
          statusLabel: '推进中',
          status: 'processing',
          currentNode: '正极生产',
          riskLevel: '低',
          weeklyAction: '跟踪生产节奏',
          exportImpact: '否'
        }
      ],
      nodes: [],
      updatedAt: '2034-04-27 10:00'
    },
    weeklySummary: {
      completedItems: [],
      newRisks: [],
      nextWeekFocus: [],
      coordinationNeeds: [],
      updatedAt: '2034-04-27 10:00'
    },
    manualBalance: {
      manualNo: 'SIM-MANUAL-001',
      status: 'warning',
      statusLabel: '需关注',
      bondedMaterialBalance: { quantity: 2, unit: '项', summary: '内部管理摘要。' },
      finishedGoodsBalance: { quantity: 1, unit: '项', summary: '内部管理摘要。' },
      warningItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    documentsSummary: {
      totalRequired: 5,
      completed: 3,
      missing: 2,
      missingItems: [],
      updatedAt: '2034-04-27 10:00'
    },
    profile: {
      dataMode: 'api',
      prototypeNotice: 'API 模式仅用于内部联调。'
    }
  });

  assert.equal(model.topBar.productName, 'NCM-D01');
  assert.equal(model.tradePathCards.length, 2);
  assert.equal(model.todayFocusItems.length <= 3, true);
  assert.ok(model.todayFocusItems.every((item) => item.suggestionText));
  assert.deepEqual(
    model.tradePathCards.map((item) => item.name),
    ['直接出口', '结转交付']
  );

  const serialized = JSON.stringify(model);
  assert.equal(serialized.includes('正式海关结论'), false);
  assert.equal(serialized.includes('正式财务结论'), false);
  assert.equal(serialized.includes('申报依据'), false);
  assert.equal(serialized.includes('可审批'), false);
  assert.equal(serialized.includes(['正式上线', '成功'].join('')), false);
  assert.equal(serialized.includes(['正式登录', '成功'].join('')), false);
  assert.equal(serialized.includes(['已授权', '访问'].join('')), false);
  assert.equal(serialized.includes(['已替代', 'ERP'].join('')), false);
  assert.equal(serialized.includes(['已替代', 'WMS'].join('')), false);
});
