const assert = require('node:assert/strict');
const test = require('node:test');

const profile = require('../../mocks/profile').data;
const { buildProfilePageModel } = require('./profilePageModel');

test('builds profile page model for prototype status and mock data mode', () => {
  const model = buildProfilePageModel(profile, profile.currentRole.roleCode);

  assert.equal(model.header.title, '演示状态');
  assert.equal(model.header.appName, '进料加工项目移动监控端');
  assert.equal(model.header.stageLabel, '原型 / 内部演示');
  assert.equal(model.dataMode.modeLabel, 'Mock');
  assert.equal(model.roles.length, 7);
  assert.equal(model.currentRole.roleCode, 'executive');
  assert.equal(model.updatedAt, '2034-04-26 09:30');
});

test('marks selected role and exposes role view boundaries', () => {
  const model = buildProfilePageModel(profile, 'sales');

  assert.equal(model.currentRole.roleCode, 'sales');
  assert.ok(model.currentRole.focusAreas.includes('客户交付'));
  assert.ok(model.currentRole.visibleHighlights.includes('出口发运'));
  assert.ok(model.currentRole.hiddenOrSensitiveInfo.includes('财务敏感信息'));
  assert.equal(model.roles.filter((role) => role.isCurrent).length, 1);
  assert.equal(model.roles.find((role) => role.roleCode === 'sales').isCurrent, true);
});

test('keeps profile page read-only and future login directions explicit', () => {
  const model = buildProfilePageModel(profile, 'quality');

  assert.ok(model.permissionItems.includes('当前为演示角色，不是真实用户。'));
  assert.ok(model.boundaryItems.includes('不执行库存入库/出库。'));
  assert.ok(model.boundaryItems.includes('不完成待办。'));
  assert.ok(model.nextSteps.includes('微信登录'));
  assert.ok(model.nextSteps.includes('系统用户绑定'));
  assert.ok(model.nextSteps.includes('只读 API 接入'));
  assert.ok(model.roles.every((role) => !role.actionButtonText));
});

test('describes API mode as seven read-only endpoints without login or binding', () => {
  const model = buildProfilePageModel(
    {
      ...profile,
      dataMode: 'api',
      dataModeLabel: 'API',
      dataSource: 'API / 主系统数据',
      prototypeNotice: '当前为 API 联调模式：已接入 7 个移动端只读接口。',
      dataModeNotice: '当前 API 模式可读取 7 个移动端只读接口；我的页仍为本地演示状态。'
    },
    'executive'
  );

  assert.equal(model.dataMode.mode, 'api');
  assert.match(model.dataMode.notice, /7 个移动端只读接口/);
  assert.match(model.dataMode.options.find((item) => item.mode === 'api').summary, /连接失败时会提示当前显示示例数据/);
  assert.ok(model.dataMode.usageNotes.some((note) => note.includes('不接微信登录')));
  assert.ok(model.dataMode.usageNotes.some((note) => note.includes('不绑定系统用户')));
  assert.ok(model.dataMode.usageNotes.some((note) => note.includes('演示角色不代表真实权限')));
});

test('personal demo profile explains prototype ownership and mock-only boundary', () => {
  const model = buildProfilePageModel(
    {
      ...profile,
      dataMode: 'mock',
      dataModeLabel: 'Personal Demo',
      dataSource: 'Personal Demo / 模拟数据',
      dataModeNotice: 'Personal Demo 只使用模拟数据，不请求真实后端。',
      personalDemo: {
        enabled: true,
        about: {
          title: '关于原型',
          notes: [
            '本原型仅用于展示进料加工移动端管理思路。',
            '数据均为模拟数据。',
            '正式使用需由公司统一评估数据安全、权限、部署和归属。',
            '本样例使用虚构项目和只读数据。'
          ]
        }
      }
    },
    'executive'
  );

  assert.equal(model.dataMode.mode, 'mock');
  assert.equal(model.header.title, '说明');
  assert.equal(model.dataMode.modeLabel, '演示版');
  assert.equal(model.dataMode.options.length, 1);
  assert.equal(model.dataMode.options[0].mode, 'mock');
  assert.equal(model.aboutPrototype.title, '关于原型');
  assert.match(model.aboutPrototype.summary, /模拟数据/);
  assert.equal(model.aboutPrototype.cards.length, 4);
  assert.ok(model.profileSummaryCards.length <= 5);
  assert.deepEqual(
    model.profileSummaryCards.map((item) => item.title),
    ['演示版', '模拟数据', '只读查看', '非正式系统', '原型设计']
  );
  assert.ok(model.profileSummaryCards.find((item) => item.summary.includes('演示设计者')));
  assert.equal(model.fullBoundary.title, '查看完整边界说明');
  assert.ok(model.fullBoundary.items.some((item) => item.includes('非正式系统')));
  assert.ok(model.fullBoundary.items.some((item) => item.includes('公司统一评估')));
  assert.ok(model.aboutPrototype.notes.some((note) => note.includes('数据均为模拟数据')));
  assert.ok(model.aboutPrototype.notes.some((note) => note.includes('本样例使用虚构项目和只读数据')));
  assert.equal(model.showcaseEntry.title, '查看四端联合演示');
  assert.match(model.header.summary, /四端协同目标流程/);
  assert.ok(model.fullBoundary.items.some((item) => item.includes('统一演示数据')));
  assert.ok(model.fullBoundary.items.some((item) => item.includes('同一个批号查到完整记录')));
  assert.ok(model.fullBoundary.items.some((item) => item.includes('只读')));
  assert.equal(JSON.stringify(model).includes('API / 主系统数据'), false);
  assert.equal(JSON.stringify(model).includes('Mock / 演示数据'), false);
  assert.equal(JSON.stringify(model).includes('我的'), false);
});
