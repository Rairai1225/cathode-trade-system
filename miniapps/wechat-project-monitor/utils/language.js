const locales = ['zh', 'en', 'ja'];
const languageNames = ['简体中文', 'English', '日本語'];
const key = 'cathode.monitor.displayLanguage';
const tabs = ['首页', '交付进度', '提醒', '资料', '说明'];
const nativeCopy = {
  '首页': ['Home', 'ホーム'], '交付进度': ['Deliveries', '納品状況'], '交付详情': ['Delivery details', '納品の詳細'],
  '提醒': ['Alerts', '通知'], '资料': ['Records', '資料'], '说明': ['About', '説明'],
  '提醒中心': ['Alert center', '通知センター'], '联合演示': ['System walkthrough', '連携デモ'],
  '手册余额专题': ['Handbook balance', '手冊残高'], '资料准备情况': ['Document checklist', '書類の準備状況'],
  '风险详情专题': ['Risk details', 'リスク詳細'], '部门待办详情': ['Department actions', '部門別対応'],
  '本周总结专题': ['Weekly summary', '週間サマリー'], '已切换演示角色': ['Demo role changed', 'デモの役割を変更しました'],
  '已切换 API 联调模式': ['API test mode selected', 'API連携テストに切り替えました'],
  '已保持模拟数据': ['Demo data in use', 'デモデータを使用中です']
};
function nativeText(text, lang) {
  const index = locales.indexOf(lang);
  return index > 0 && nativeCopy[text] ? nativeCopy[text][index - 1] : text;
}
function getLanguage() {
  const saved = typeof wx !== 'undefined' && wx.getStorageSync ? wx.getStorageSync(key) : '';
  return locales.includes(saved) ? saved : 'zh';
}
function renderLanguage(page, title, lang) {
  page.setData({ lang, languageIndex: locales.indexOf(lang) });
  if (typeof wx === 'undefined') return;
  if (wx.setNavigationBarTitle) wx.setNavigationBarTitle({ title: nativeText(title, lang) });
  if (wx.setTabBarItem && tabs.includes(title)) {
    tabs.forEach((label, index) => wx.setTabBarItem({ index, text: nativeText(label, lang) }));
  }
}
function withLanguage(title, definition) {
  return {
    ...definition,
    data: { ...definition.data, lang: 'zh', languageNames, languageIndex: 0, demoCopy: false },
    onShow() {
      this.setData({ demoCopy: !require('../services/mobileDataService').isApiMode() });
      renderLanguage(this, title, getLanguage());
      return definition.onShow?.call(this);
    },
    onLanguageChange(event) {
      const lang = locales[Number(event.detail.value)];
      if (!lang) return;
      wx.setStorageSync(key, lang);
      renderLanguage(this, title, lang);
    }
  };
}
module.exports = { withLanguage, nativeText, getLanguage };
