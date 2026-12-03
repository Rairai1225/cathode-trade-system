const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('data state card stays read-only and does not expose diagnostics', () => {
  const root = __dirname;
  const wxml = fs.readFileSync(path.join(root, 'index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
  const visible = `${wxml}\n${js}`;

  assert.match(wxml, /state\.title/);
  assert.match(wxml, /state\.description/);
  assert.doesNotMatch(visible, /missingFields|diagnostics|normalizationWarnings|errorMessage/);
  assert.doesNotMatch(visible, /bindtap|审批|提交|上传|扫码|关闭|完成/);
});
