const assert = require('node:assert/strict');
const test = require('node:test');

const personalDemo = require('./personalDemo');

test('personal demo config locks the miniapp to mock-only safety mode', () => {
  assert.equal(personalDemo.PERSONAL_DEMO_ENABLED, true);
  assert.equal(personalDemo.PERSONAL_DEMO_DATA_MODE, 'mock');
  assert.equal(personalDemo.PERSONAL_DEMO_DATA_SOURCE_LABEL, '演示版');
  assert.equal(personalDemo.PERSONAL_DEMO_BANNER.title, '演示版');
  assert.match(personalDemo.PERSONAL_DEMO_BANNER.summary, /非正式系统/);
  assert.ok(personalDemo.PERSONAL_DEMO_ABOUT.notes.some((note) => note.includes('数据均为模拟数据')));
  assert.ok(
    personalDemo.PERSONAL_DEMO_ABOUT.notes.some((note) =>
      note.includes('不代表公司正式系统或正式上线')
    )
  );
  assert.ok(
    personalDemo.PERSONAL_DEMO_ABOUT.notes.some((note) =>
      note.includes('正式使用需由公司统一评估数据安全、权限、部署和归属')
    )
  );
  assert.ok(personalDemo.PERSONAL_DEMO_ABOUT.notes.some((note) => note.includes('本样例使用虚构项目和只读数据')));

  const serialized = JSON.stringify(personalDemo);

  [
    ['App', 'Secret'].join(''),
    ['to', 'ken'].join(''),
    ['open', 'id'].join(''),
    ['union', 'id'].join(''),
    ['生产', '域名'].join(''),
    ['真实', '客户'].join(''),
    ['真实', '合同'].join(''),
    ['真实', '手册号'].join('')
  ].forEach((phrase) => {
    assert.equal(serialized.includes(phrase), false, `personal demo config should not include ${phrase}`);
  });
});
