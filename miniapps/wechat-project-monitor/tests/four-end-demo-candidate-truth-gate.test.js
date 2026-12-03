const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const mobileDataService = require('../services/mobileDataService');
const { buildProfilePageModel } = require('../pages/profile/profilePageModel');
const { buildShowcasePageModel } = require('../pages/showcase/showcasePageModel');

const ROOT = path.resolve(__dirname, '..');
const ALLOWED_STATUSES = new Set([
  '已实现并可演示',
  '已实现但仅独立端模拟',
  '已有结构基础待联调',
  '仅有方案',
  '正式上线前配置'
]);
const ALLOWED_ROUTES = new Set([
  '/pages/progress/index',
  '/pages/risks/index',
  '/pages/todos/index',
  '/pages/home/index'
]);

function collectVisibleCopy(showcase, profile) {
  const values = [
    showcase.header.title,
    showcase.header.statusLabel,
    showcase.header.summary,
    showcase.dataState.sourceLabel,
    showcase.modeNotice.title,
    showcase.modeNotice.summary,
    ...showcase.modeNotice.tags,
    ...showcase.demoSteps.flatMap((step) => [
      step.platformLabel,
      step.title,
      step.summary,
      step.leaderFocus,
      step.implementationStatus,
      step.truthBoundary,
      step.actionLabel
    ]),
    ...showcase.valueCards.flatMap((card) => [card.title, card.summary]),
    ...showcase.boundaryNotes,
    profile.header.title,
    profile.header.stageLabel,
    profile.header.summary,
    ...profile.profileSummaryCards.flatMap((card) => [card.title, card.summary]),
    profile.showcaseEntry && profile.showcaseEntry.title,
    profile.showcaseEntry && profile.showcaseEntry.summary,
    profile.showcaseEntry && profile.showcaseEntry.actionLabel,
    profile.fullBoundary.title,
    ...profile.fullBoundary.items
  ];

  return values.filter((value) => typeof value === 'string' && value.trim()).join('\n');
}

test('Demo joint demo keeps exactly eight truthful read-only steps', () => {
  const profileData = mobileDataService.getProfile();
  const showcase = buildShowcasePageModel({ profile: profileData });
  const steps = showcase.demoSteps;

  assert.equal(steps.length, 8);
  assert.equal(new Set(steps.map((step) => step.id)).size, 8);
  assert.deepEqual(steps.map((step) => step.stepNo), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(
    steps.map((step) => step.platformLabel),
    ['网页端', '标签端', 'PDA', '网页端', '小程序', '小程序', '小程序', '小程序']
  );

  steps.forEach((step) => {
    assert.ok(step.id.trim());
    assert.ok(step.platformLabel.trim());
    assert.ok(ALLOWED_STATUSES.has(step.implementationStatus));
    assert.ok(step.leaderFocus.trim());
    assert.ok(step.truthBoundary.trim());
    assert.equal(/^https?:\/\//i.test(step.route || ''), false);
  });

  assert.ok(steps.slice(0, 4).every((step) => !step.route && !step.navigationType && !step.actionLabel));
  assert.ok(
    steps.slice(4).every(
      (step) =>
        ALLOWED_ROUTES.has(step.route) &&
        step.navigationType === 'switchTab' &&
        step.actionLabel === '查看'
    )
  );
});

test('Demo visible candidate copy excludes internal values and unsupported claims', () => {
  const profileData = mobileDataService.getProfile();
  const profile = buildProfilePageModel(profileData, mobileDataService.getCurrentRole().roleCode);
  const showcase = buildShowcasePageModel({ profile: profileData });
  const visibleCopy = collectVisibleCopy(showcase, profile);

  [
    'SIM-',
    'scanEventId',
    'labelCode',
    'transport',
    'contract',
    'diagnostics',
    'mobile-read-model',
    'Mock',
    'P0',
    'P1',
    'P2',
    'P3',
    'undefined',
    '[object Object]',
    'NaN'
  ].forEach((term) => {
    assert.equal(visibleCopy.includes(term), false, `visible candidate copy must not expose: ${term}`);
  });

  [
    '四端已经实时同步',
    '已经全面打通',
    'PDA扫码后已自动同步小程序',
    '标签已经正式接入',
    '当前展示生产实时数据',
    '已正式上线',
    '已完成正式微信登录',
    '已完成全部权限控制',
    '已投入正式使用',
    '已完成全链路自动执行'
  ].forEach((claim) => {
    assert.equal(visibleCopy.includes(claim), false, `visible candidate copy must not overstate: ${claim}`);
  });

  assert.doesNotMatch(visibleCopy, /(^|\s)null($|\s)/i);
  assert.ok(profile.showcaseEntry);
  assert.equal(profile.showcaseEntry.route, '/pages/showcase/index');
});

test('Demo showcase navigation has no automatic or write-capable route', () => {
  const source = fs.readFileSync(path.join(ROOT, 'pages/showcase/index.js'), 'utf8');
  const model = buildShowcasePageModel();

  assert.ok(model.demoSteps.filter((step) => step.route).every((step) => step.platformLabel === '小程序'));
  assert.equal(source.includes('wx.redirectTo'), false);
  assert.equal(source.includes('wx.reLaunch'), false);
  assert.equal(source.includes('wx.request'), false);
  assert.equal(source.includes('wx.uploadFile'), false);
  assert.equal(source.includes('wx.scanCode'), false);
});
