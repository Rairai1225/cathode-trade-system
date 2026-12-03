const PERSONAL_DEMO_ENABLED = true;
const PERSONAL_DEMO_DATA_MODE = 'mock';
const PERSONAL_DEMO_DATA_SOURCE_LABEL = '演示版';

const PERSONAL_DEMO_BANNER = {
  title: '演示版',
  summary: '只读查看，非正式系统。',
  tags: ['非正式']
};

const PERSONAL_DEMO_ABOUT = {
  title: '关于原型',
  notes: [
    '本原型仅用于展示进料加工移动端管理思路。',
    '数据均为模拟数据。',
    '当前不代表公司正式系统或正式上线。',
    '正式使用需由公司统一评估数据安全、权限、部署和归属。',
    '本样例使用虚构项目和只读数据。'
  ]
};

module.exports = {
  PERSONAL_DEMO_ENABLED,
  PERSONAL_DEMO_DATA_MODE,
  PERSONAL_DEMO_DATA_SOURCE_LABEL,
  PERSONAL_DEMO_BANNER,
  PERSONAL_DEMO_ABOUT
};
