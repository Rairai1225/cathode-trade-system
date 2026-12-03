const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const overview = require('../mocks/overview').data;
const progress = require('../mocks/progress').data;
const risksData = require('../mocks/risks').data;
const todosData = require('../mocks/todos').data;
const manualBalance = require('../mocks/manual-balance').data;
const documentsSummary = require('../mocks/documents-summary').data;
const weeklySummary = require('../mocks/weekly-summary').data;
const profile = require('../mocks/profile').data;
const { buildAlertsPageModel } = require('./alerts/alertsPageModel');
const { buildHomeDashboardModel } = require('./home/homeDashboardModel');
const { buildManualTopicModel } = require('./topics/manual/manualTopicModel');
const { buildProfilePageModel } = require('./profile/profilePageModel');
const { buildWeeklyTopicModel } = require('./topics/weekly/weeklyTopicModel');

const pagesRoot = __dirname;
const miniappRoot = path.join(__dirname, '..');
const visiblePageFiles = [
  'home/index.wxml',
  'alerts/index.wxml',
  'topics/manual/index.wxml',
  'topics/documents/index.wxml',
  'topics/risks/index.wxml',
  'topics/todos/index.wxml',
  'topics/weekly/index.wxml',
  'showcase/index.wxml',
  'progress/index.wxml',
  'pathDetail/index.wxml',
  'risks/index.wxml',
  'todos/index.wxml',
  'profile/index.wxml'
];

function readPage(filePath) {
  return fs.readFileSync(path.join(pagesRoot, filePath), 'utf8');
}

function readMiniappFile(filePath) {
  return fs.readFileSync(path.join(miniappRoot, filePath), 'utf8');
}

function extractVisibleText(wxml) {
  return wxml
    .replace(/<[^>]+>/g, '\n')
    .replace(/\{\{([\s\S]*?)\}\}/g, (_, expression) => {
      const source = expression.match(/^ui\.t\((['"])(.*?)\1,\s*lang/);
      return source ? source[2].replace(/\{\d+\}/g, '') : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function listProductionPageJavaScript(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listProductionPageJavaScript(entryPath);
    if (!entry.name.endsWith('.js') || entry.name.endsWith('.test.js')) return [];
    return [entryPath];
  });
}

const profileDialogCloseButton = `<button class="profile-dialog__close" bindtap="onBoundaryToggle">{{ui.t('关闭', lang)}}</button>`;

test('the profile boundary button opens and closes only its own read-only dialog', () => {
  const template = readPage('profile/index.wxml');
  assert.ok(template.includes(profileDialogCloseButton));
  assert.match(template, /aria-expanded="{{showFullBoundary}}"[^>]*bindtap="onBoundaryToggle"/);
  assert.match(template, /wx:if="{{showFullBoundary}}" class="profile-dialog-backdrop"/);

  const profilePath = path.join(pagesRoot, 'profile/index.js');
  let page;
  require('node:vm').runInNewContext(readPage('profile/index.js'), {
    require: require('node:module').createRequire(profilePath),
    Page(definition) { page = definition; }
  }, { filename: profilePath });

  const state = { ...page.data };
  const updates = [];
  const context = {
    data: state,
    setData(change) {
      updates.push(change);
      Object.assign(state, change);
    }
  };
  assert.equal(state.showFullBoundary, false);
  page.onBoundaryToggle.call(context);
  page.onDialogBackdropMove.call(context);
  assert.equal(state.showFullBoundary, true);
  page.onBoundaryToggle.call(context);
  assert.equal(state.showFullBoundary, false);
  assert.deepEqual(updates.map((change) => ({ ...change })), [
    { showFullBoundary: true }, { showFullBoundary: false }
  ]);
});

test('visible showcase copy avoids misleading write-action entry wording', () => {
  const visibleCopy = visiblePageFiles.map((filePath) => {
    const source = readPage(filePath);
    return extractVisibleText(filePath === 'profile/index.wxml'
      ? source.replace(profileDialogCloseButton, '')
      : source);
  }).join('\n');

  [
    ['处理', '入口'].join(''),
    ['可', '审批'].join(''),
    ['可', '处理'].join(''),
    ['可', '关闭'].join(''),
    ['可', '完成'].join(''),
    ['可', '上传'].join(''),
    ['可', '扫码'].join(''),
    ['可', '提交海关'].join(''),
    ['已授权', '访问'].join(''),
    ['正式登录', '成功'].join(''),
    ['正式上线', '成功'].join(''),
    '处理',
    '完成',
    '关闭',
    '审批',
    '提交',
    '上传',
    '扫码',
    '入库',
    '出库',
    '放行'
  ].forEach((phrase) => {
    assert.equal(visibleCopy.includes(phrase), false, `visible copy should not include ${phrase}`);
  });
});

test('home and progress visible pages use the Demo two-path leadership structure', () => {
  const homeCopy = readPage('home/index.wxml');
  const progressCopy = readPage('progress/index.wxml');
  const appConfig = JSON.parse(readMiniappFile('app.json'));

  assert.match(homeCopy, /topBar.productName/);
  assert.match(homeCopy, /tradePathCards/);
  assert.match(homeCopy, /todayFocusItems/);
  assert.equal(homeCopy.includes('建议关注：{{item.suggestedAction}}'), false);
  assert.equal(homeCopy.includes('leadershipShowcase'), false);
  assert.equal(homeCopy.includes('systemValueCards'), false);
  assert.equal(homeCopy.includes('keyMetrics'), false);
  assert.equal(homeCopy.includes('manualDigest'), false);
  assert.equal(homeCopy.includes('weeklyDigest'), false);

  assert.match(progressCopy, /pathSummaries/);
  assert.match(progressCopy, /onPathDetailTap/);
  assert.equal(progressCopy.includes('pathNodes'), false);
  assert.equal(progressCopy.includes('selectedPath'), false);
  assert.equal(progressCopy.includes('progress-chain'), false);
  assert.equal(progressCopy.includes('7 个固定节点'), false);

  assert.deepEqual(
    appConfig.tabBar.list.map((item) => item.text),
    ['首页', '交付进度', '提醒', '资料', '说明']
  );
  assert.ok(appConfig.pages.includes('pages/pathDetail/index'));
});

test('Demo visible pages use leader-friendly copy without priority codes', () => {
  const visibleCopy = visiblePageFiles.map((filePath) => extractVisibleText(readPage(filePath))).join('\n');
  const appConfig = JSON.parse(readMiniappFile('app.json'));
  const homeCopy = readPage('home/index.wxml');

  assert.deepEqual(
    appConfig.tabBar.list.map((item) => item.text),
    ['首页', '交付进度', '提醒', '资料', '说明']
  );

  ['P0', 'P1', 'P2', 'P3', 'P0/P1', 'warning', 'overdue'].forEach((phrase) => {
    assert.equal(visibleCopy.includes(phrase), false, `visible pages should not include ${phrase}`);
  });

  ['Mock', 'Personal Demo / 模拟数据', '成果演示'].forEach((phrase) => {
    assert.equal(homeCopy.includes(phrase), false, `home page should not include ${phrase}`);
  });
});

test('Demo tab pages reset on tab display while detail pages reset on entry', () => {
  const scrollUtil = readMiniappFile('utils/pageScroll.js');
  assert.match(scrollUtil, /pageScrollTo/);
  assert.match(scrollUtil, /typeof wx/);
  assert.match(scrollUtil, /wx\.nextTick\(applyScroll\)/);

  [
    'pages/home/index.js',
    'pages/progress/index.js',
    'pages/risks/index.js',
    'pages/todos/index.js',
    'pages/profile/index.js'
  ].forEach((filePath) => {
    const content = readMiniappFile(filePath);
    assert.match(content, /onShow\(\)[\s\S]*?scrollTabToTop\(this\)/, `${filePath} should reset on tab display`);
    if (filePath.includes('risks/') || filePath.includes('profile/')) {
      assert.match(content, /preserveScrollOnReturn\(this\)/);
    } else {
      assert.match(content, /\.\.\.recordDialogMethods/);
    }
  });

  assert.match(readMiniappFile('pages/alerts/index.js'), /scrollTabToTop\(this\)/);

  [
    'pages/pathDetail/index.js',
    'pages/showcase/index.js',
    'pages/topics/manual/index.js',
    'pages/topics/documents/index.js',
    'pages/topics/risks/index.js',
    'pages/topics/todos/index.js',
    'pages/topics/weekly/index.js'
  ].forEach((filePath) => {
    const content = readMiniappFile(filePath);
    assert.match(content, /onShow\(\)[\s\S]*?scrollToTop\(\)/, `${filePath} should scroll in onShow`);
    assert.equal(
      (content.match(/scrollToTop\(\);/g) || []).length,
      1,
      `${filePath} should call scrollToTop once`
    );
  });
});

test('Demo core pages keep a lightweight demo boundary without duplicate home or profile banners', () => {
  const home = readPage('home/index.wxml');
  const profile = readPage('profile/index.wxml');
  const compactBoundaryPages = visiblePageFiles.filter((filePath) => !['home/index.wxml', 'profile/index.wxml'].includes(filePath));

  assert.equal(home.includes('<demo-banner'), false);
  assert.match(home, /topBar.tags/);
  assert.equal(profile.includes('<demo-banner'), false);
  assert.match(profile, /profileSummaryCards/);
  assert.match(profile, /fullBoundary/);

  compactBoundaryPages.forEach((filePath) => {
    assert.match(readPage(filePath), /<demo-banner compact="\{\{true\}\}"/, `${filePath} should use compact demo boundary`);
  });
});

test('Demo narrow-screen rules only collapse the 320px home path cards', () => {
  const appStyles = readMiniappFile('app.wxss');
  const homeStyles = readPage('home/index.wxss');
  const progressStyles = readPage('progress/index.wxss');
  const profileStyles = readPage('profile/index.wxss');

  assert.match(appStyles, /calc\(52rpx \+ constant\(safe-area-inset-bottom\)\)/);
  assert.match(appStyles, /calc\(52rpx \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(homeStyles, /@media \(max-width: 340px\)/);
  assert.match(homeStyles, /\.path-card-grid\s*\{\s*grid-template-columns: 1fr;/);
  assert.match(progressStyles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(profileStyles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test('Demo detail pages remove repeated source and boundary blocks', () => {
  const topicPages = [
    'topics/manual/index.wxml',
    'topics/documents/index.wxml',
    'topics/risks/index.wxml',
    'topics/todos/index.wxml',
    'topics/weekly/index.wxml'
  ];

  assert.equal(readPage('pathDetail/index.wxml').includes('path-detail-boundary'), false);
  assert.equal(readPage('progress/index.wxml').includes('item.suggestionText'), false);
  topicPages.forEach((filePath) => {
    const content = readPage(filePath);
    assert.equal(content.includes('数据来源：'), false, `${filePath} should not repeat data source`);
    assert.equal(content.includes('title="只读边界"'), false, `${filePath} should not repeat boundary card`);
  });
});

test('Demo pages share safe data states without exposing technical diagnostics', () => {
  const statePages = [
    'home/index.wxml',
    'progress/index.wxml',
    'risks/index.wxml',
    'todos/index.wxml',
    'pathDetail/index.wxml',
    'alerts/index.wxml',
    'topics/manual/index.wxml',
    'topics/documents/index.wxml',
    'topics/risks/index.wxml',
    'topics/todos/index.wxml',
    'topics/weekly/index.wxml'
  ];

  statePages.forEach((filePath) => {
    const content = readPage(filePath);
    assert.match(content, /<data-state-card/);
    assert.match(content, /pageState\.showContent/);
    assert.doesNotMatch(content, /missingFields|diagnostics|normalizationWarnings|errorMessage/);
  });

});

test('mock demo payload avoids real-business-looking identifiers and sensitive markers', () => {
  const serialized = JSON.stringify({
    overview,
    progress,
    risksData,
    todosData,
    manualBalance,
    documentsSummary,
    weeklySummary
  });

  [
    ['真实', '客户'].join(''),
    ['真实', '订单'].join(''),
    ['真实', '价格'].join(''),
    ['真实', '合同金额'].join(''),
    ['真实', '手册号'].join(''),
    ['真实', '批次号'].join(''),
    ['真实', '报关资料'].join(''),
    'H2026-MOCK',
    'BATCH-MOCK',
    'B-001',
    ['App', 'Secret'].join(''),
    ['to', 'ken'].join(''),
    ['open', 'id'].join(''),
    ['union', 'id'].join('')
  ].forEach((phrase) => {
    assert.equal(serialized.includes(phrase), false, `mock payload should not include ${phrase}`);
  });

  assert.match(serialized, /SIM-MANUAL-001/);
  assert.match(serialized, /SIM-RETURN-001/);
});

test('home removes default showcase and alert shortcuts while alert center remains read-only', () => {
  const homeModel = buildHomeDashboardModel({
    overview,
    progress,
    weeklySummary,
    manualBalance,
    documentsSummary,
    profile
  });
  const alertModel = buildAlertsPageModel({
    overview,
    progress,
    risksData,
    todosData,
    manualBalance,
    documentsSummary,
    weeklySummary
  });
  const serialized = JSON.stringify({ homeModel, alertModel });

  assert.equal(Object.prototype.hasOwnProperty.call(homeModel, 'alertCenter'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(homeModel, 'showcaseEntry'), false);
  assert.equal(homeModel.tradePathCards.length, 2);
  assert.equal(homeModel.todayFocusItems.length <= 3, true);

  [
    'actionButtonText',
    'approveButtonText',
    'uploadButtonText',
    'scanButtonText',
    'inventoryButtonText',
    'submitButtonText',
    'closeButtonText',
    'deleteButtonText'
  ].forEach((field) => {
    assert.equal(serialized.includes(field), false, `showcase model should not expose ${field}`);
  });
});

test('manual and weekly showcase copy stays internal and non-formal', () => {
  const manualModel = buildManualTopicModel({
    manualBalance,
    risksData,
    todosData
  });
  const weeklyModel = buildWeeklyTopicModel({
    weeklySummary,
    todosData,
    risksData,
    documentsSummary
  });
  const serialized = JSON.stringify({ manualModel, weeklyModel });

  assert.ok(manualModel.boundaryNotes.some((note) => note.includes('内部管理摘要')));
  assert.ok(weeklyModel.boundaryNotes.some((note) => note.includes('不替代正式项目报告')));
  assert.match(weeklyModel.reportDraft, /内部管理参考/);
  assert.equal(serialized.includes(['正式报关', '结论'].join('')), false);
  assert.equal(serialized.includes(['正式财务', '结论'].join('')), false);
  assert.equal(serialized.includes(['正式税务', '结论'].join('')), false);
  assert.equal(serialized.includes(['正式项目报告', '已生成'].join('')), false);
});

test('profile showcase keeps API mode separate from real login and permissions', () => {
  const model = buildProfilePageModel(
    {
      ...profile,
      dataMode: 'api',
      dataModeLabel: 'API',
      dataSource: 'API / 主系统数据'
    },
    'executive'
  );
  const serialized = JSON.stringify(model);

  assert.ok(model.dataMode.usageNotes.some((note) => note.includes('不接微信登录')));
  assert.ok(model.dataMode.usageNotes.some((note) => note.includes('演示角色不代表真实权限')));
  assert.equal(serialized.includes(['已授权', '访问'].join('')), false);
  assert.equal(serialized.includes(['正式登录', '成功'].join('')), false);
  assert.equal(serialized.includes('真实权限已生效'), false);
});

test('production page code does not bypass mobileDataService for Demo source mapping', () => {
  const forbiddenImports = [
    'demo-scenarios',
    'generated-mocks',
    'mockAdapter',
    'apiAdapter',
    'mobile-read-model/source-mappers'
  ];

  listProductionPageJavaScript(pagesRoot).forEach((filePath) => {
    const content = fs.readFileSync(filePath, 'utf8');
    forbiddenImports.forEach((moduleName) => {
      assert.equal(content.includes(moduleName), false, `${filePath} should not import ${moduleName}`);
    });
  });
});
