const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_RUNTIME_DIGEST = 'be3f46cb9b60c29f49af4d2d73e5d816f733691ecf5455926186f55306256bb9';
const RUNTIME_EXTENSIONS = new Set(['.js', '.json', '.wxml', '.wxss', '.wxs']);
const EXCLUDED_NAMES = new Set([
  'README.md',
  'project.config.json',
  'project.private.config.json'
]);

function isRuntimeFile(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  const basename = path.basename(normalized);

  if (EXCLUDED_NAMES.has(basename)) return false;
  if (normalized.startsWith('docs/') || normalized.startsWith('tests/')) return false;
  if (normalized.includes('/fixtures/')) return false;
  if (basename.endsWith('.test.js')) return false;
  return RUNTIME_EXTENSIONS.has(path.extname(basename));
}

function listRuntimeFiles(directory = ROOT) {
  const files = [];

  fs.readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.relative(ROOT, absolutePath);

    if (entry.isDirectory()) {
      listRuntimeFiles(absolutePath).forEach((file) => files.push(file));
      return;
    }

    if (entry.isFile() && isRuntimeFile(relativePath)) {
      files.push(relativePath.split(path.sep).join('/'));
    }
  });

  return files.sort();
}

function buildRuntimeDigest() {
  const hash = crypto.createHash('sha256');
  const files = listRuntimeFiles();

  files.forEach((relativePath) => {
    hash.update(relativePath);
    hash.update('\0');
    hash.update(fs.readFileSync(path.join(ROOT, relativePath)));
    hash.update('\0');
  });

  return {
    digest: hash.digest('hex'),
    files
  };
}

test('Demo freezes the candidate production runtime snapshot', () => {
  const snapshot = buildRuntimeDigest();

  assert.ok(snapshot.files.includes('app.json'));
  assert.ok(snapshot.files.includes('pages/showcase/showcasePageModel.js'));
  assert.ok(snapshot.files.includes('pages/profile/profilePageModel.js'));
  assert.ok(snapshot.files.includes('mocks/demo-scenarios/demo-trade-paths.js'));
  assert.ok(snapshot.files.includes('services/mobile-read-model/constants.js'));
  assert.ok(snapshot.files.includes('services/mobile-page-state/constants.js'));
  assert.ok(snapshot.files.includes('services/mobileDataService.js'));
  assert.ok(snapshot.files.includes('services/apiAdapter.js'));
  assert.equal(snapshot.digest, EXPECTED_RUNTIME_DIGEST, 'candidate runtime changed; rerun Demo freeze validation');
});

test('Demo keeps candidate versions, tabs and Personal Demo lock unchanged', () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const scenarioSource = fs.readFileSync(path.join(ROOT, 'mocks/demo-scenarios/demo-trade-paths.js'), 'utf8');
  const readModelSource = fs.readFileSync(path.join(ROOT, 'services/mobile-read-model/constants.js'), 'utf8');
  const pageStateSource = fs.readFileSync(path.join(ROOT, 'services/mobile-page-state/constants.js'), 'utf8');
  const personalDemoSource = fs.readFileSync(path.join(ROOT, 'config/personalDemo.js'), 'utf8');
  const mobileServiceSource = fs.readFileSync(path.join(ROOT, 'services/mobileDataService.js'), 'utf8');

  assert.deepEqual(appConfig.tabBar.list.map((item) => item.text), ['首页', '交付进度', '提醒', '资料', '说明']);
  assert.match(scenarioSource, /scenarioVersion:\s*'demo-v1'/);
  assert.match(readModelSource, /mobile-read-model-v1/);
  ['loading', 'ready', 'partial', 'empty', 'pending-sync', 'error', 'fallback'].forEach((stateCode) => {
    assert.match(pageStateSource, new RegExp(`['"]${stateCode}['"]`));
  });
  assert.match(personalDemoSource, /PERSONAL_DEMO_ENABLED\s*=\s*true/);
  assert.match(personalDemoSource, /PERSONAL_DEMO_DATA_MODE\s*=\s*'mock'/);
  assert.match(mobileServiceSource, /require\('\.\/mobile-read-model\/index\.js'\)/);
});

module.exports = {
  buildRuntimeDigest,
  listRuntimeFiles
};
