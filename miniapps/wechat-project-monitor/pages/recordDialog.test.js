const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const ui = require('../utils/strings.wxs');

function loadPage(name) {
  const filename = join(__dirname, name, 'index.js');
  let page;
  runInNewContext(readFileSync(filename, 'utf8'), {
    require: createRequire(filename),
    Page(definition) { page = definition; }
  }, { filename });
  page.setData = (patch) => Object.assign(page.data, patch);
  return page;
}

const delivery = (id) => ({
  id, stableId: id, route: '/pages/progress/index', name: '供货批次 ' + id,
  counterpart: '待确认', currentNode: '进口申报', nextNode: '备料',
  nodes: [{ id: 'node-' + id, nodeName: '备料 ' + id }]
});
const document = (id) => ({
  id, route: '/pages/topics/documents/index', title: id + '资料', statusLabel: '待确认',
  gapCount: 0, departmentLabel: '关务', suggestionText: '请核对资料'
});
const alert = (id) => ({
  id, route: '/pages/topics/documents/index', title: '待确认', priorityLabel: '重点提醒',
  summary: '需核对 ' + id, navigationType: 'navigateTo'
});
const cases = [
  ['home', 'tradePathCards', 'onTopicTap', delivery],
  ['progress', 'pathSummaries', 'onPathDetailTap', delivery],
  ['todos', 'summaryCards', 'onMaterialDetailTap', document],
  ['alerts', 'visibleAlerts', 'onAlertTap', alert]
];
const tap = (id) => ({ currentTarget: { dataset: { id } } });

for (const [name, list, handler, row] of cases) {
  test(name + ' opens the selected record and returns to the same row on close or Back', () => {
    const page = loadPage(name);
    const records = [row('A'), row('B')];
    page.data[list] = records;
    page.progressSource = { tradePaths: records };
    page.documentSource = { categorySummary: [{ id: 'A', totalCount: 5 }, { id: 'B', totalCount: 17 }] };
    const filters = page.data.filters = { category: 'documents', priority: 'high' };
    const template = readFileSync(join(__dirname, name, 'index.wxml'), 'utf8');
    assert.ok(template.includes('data-id="{{item.id}}"'));
    assert.ok(template.includes('bindtap="' + handler + '"'));
    assert.ok(template.includes('lastRecordId === item.id'));
    assert.ok(template.includes('is="recordDialogPanel"'));

    page[handler](tap('unknown'));
    assert.equal(page.data.recordDialog, null);
    page[handler](tap('B'));
    assert.equal(page.data.activeRecordId, 'B');
    assert.equal(page.data.recordVisible, true);
    const detail = page.data.recordDialog;
    if (name === 'alerts') {
      assert.equal(detail.rows.find((field) => field.label === '事项说明').value, '需核对 B');
      assert.equal(ui.record(detail.title, 'en', !detail.authoredTitle), '待确认');
    } else if (name === 'todos') {
      assert.equal(detail.rows.find((field) => field.label === '所需资料数').value, 17);
      assert.equal(detail.rows.find((field) => field.label === '待补资料数').value, 0);
    } else {
      assert.equal(detail.steps[0].nodeName, '备料 B');
      const company = detail.rows.find((field) => field.label === '往来单位');
      assert.equal(ui.record(company.value, 'ja', !company.authored), '待确认');
    }
    page[handler](tap('A'));
    assert.equal(page.data.activeRecordId, 'B');
    page.closeRecord();
    page.onRecordClosed();
    assert.equal(page.data.lastRecordId, 'B');
    assert.equal(page.data.recordDialog, null);
    assert.equal(page.data[list], records);
    assert.equal(page.data.filters, filters);
    page[handler](tap('A'));
    page.onRecordClosed();
    assert.equal(page.data.lastRecordId, 'A');
    assert.equal(page.data.recordVisible, false);
  });
}

test('opening a related topic is a separate action after closing the record', () => {
  const page = loadPage('alerts');
  page.data.visibleAlerts = [alert('A')];
  const original = global.wx;
  const visits = [];
  global.wx = {
    navigateTo({ url, success }) { visits.push(url); success(); },
    switchTab({ url }) { visits.push(url); }
  };
  try {
    page.onAlertTap(tap('A'));
    page.openRelatedTopic();
    assert.deepEqual(visits, []);
    page.onRecordClosed();
    assert.deepEqual(visits, ['/pages/topics/documents/index']);
    assert.equal(page.__preserveScrollOnReturn, true);
    page.data.visibleAlerts = [{ ...alert('A'), route: '' }];
    page.onAlertTap(tap('A'));
    assert.equal(page.data.recordVisible, true);
    page.closeRecord();
    page.onRecordClosed();
    assert.equal(visits.length, 1);
  } finally {
    global.wx = original;
  }
});

test('the native sheet handles the close button, background and system Back in place', () => {
  const template = readFileSync(join(__dirname, '../components/record-dialog.wxml'), 'utf8');
  for (const binding of ['<page-container', 'bind:afterleave="onRecordClosed"', 'bind:clickoverlay="closeRecord"', 'bindtap="closeRecord"']) {
    assert.ok(template.includes(binding));
  }
});
