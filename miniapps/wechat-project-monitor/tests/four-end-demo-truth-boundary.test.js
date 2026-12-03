const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { buildShowcasePageModel } = require('../pages/showcase/showcasePageModel');

const ROOT = path.resolve(__dirname, '..');
const ALLOWED_STATUSES = new Set([
  '已实现并可演示',
  '已实现但仅独立端模拟',
  '已有结构基础待联调',
  '仅有方案',
  '正式上线前配置'
]);

test('Demo showcase states four-end capability without overstating integration', () => {
  const model = buildShowcasePageModel();
  const serialized = JSON.stringify(model);

  assert.equal(model.demoSteps.length, 8);
  assert.deepEqual(new Set(model.demoSteps.map((step) => step.platformLabel)), new Set(['网页端', '标签端', 'PDA', '小程序']));
  assert.ok(model.demoSteps.every((step) => ALLOWED_STATUSES.has(step.implementationStatus)));
  assert.ok(model.demoSteps.every((step) => step.truthBoundary.trim().length > 0));
  assert.ok(model.demoSteps.filter((step) => step.route).every((step) => step.platformLabel === '小程序'));
  assert.ok(model.demoSteps.filter((step) => step.route).every((step) => step.navigationType === 'switchTab'));

  ['SIM-', '已实时同步', '已全面打通', '已正式上线'].forEach((claim) => {
    assert.equal(serialized.includes(claim), false, `showcase must not expose unsupported claim: ${claim}`);
  });

  ['scanButtonText', 'printButtonText', 'approveButtonText', 'submitButtonText', 'statusChangeButtonText'].forEach((field) => {
    assert.equal(serialized.includes(field), false, `showcase must remain read-only: ${field}`);
  });
});

test('Demo keeps the five leadership tabs unchanged', () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const showcaseConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'pages/showcase/index.json'), 'utf8'));
  assert.deepEqual(appConfig.tabBar.list.map((item) => item.text), ['首页', '交付进度', '提醒', '资料', '说明']);
  assert.equal(showcaseConfig.navigationBarTitleText, '联合演示');
});

test('both public import roots target the same mock miniapp and leave tests out of device packages', () => {
  const local = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8'));
  const parent = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'project.config.json'), 'utf8'));
  assert.equal(path.resolve(ROOT, '..', parent.miniprogramRoot), ROOT);
  for (const project of [local, parent]) {
    assert.equal(project.appid, 'touristappid');
    assert.equal(project.setting.urlCheck, true);
    assert.ok(project.packOptions.ignore.some((entry) => entry.type === 'suffix' && entry.value === '.test.js'));
  }
});
