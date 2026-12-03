const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { preserveScrollOnReturn, scrollTabToTop } = require('../../utils/pageScroll');
const { buildTodosPageModel } = require('./todosPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('资料', {
  data: {
    header: {},
    summary: {},
    summaryCards: [],
    boundaryNotes: [],
    updatedAt: '',
    dataState: {
      sourceLabel: 'Mock / 演示数据',
      bannerText: '',
      errorMessage: '',
      fallbackToMock: false
    },
    pageState: createLoadingPageState('documents'),
    isLoading: false
  },

  onLoad() {
    this.loadData();
  },

  onShow() {
    scrollTabToTop(this);
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('documents')
    });

    const [documentsSummary, manualBalance, risksData, todosData] = await Promise.all([
      mobileDataService.getDocumentsSummary(),
      mobileDataService.getManualBalance(),
      mobileDataService.getRisks(),
      mobileDataService.getTodos()
    ]);
    const model = buildTodosPageModel({
      documentsSummary,
      manualBalance,
      risksData,
      todosData
    });

    this.setData({
      ...model,
      isLoading: false
    });
  },

  onMaterialDetailTap(event) {
    const route = event.currentTarget.dataset.route;
    if (!route) return;

    wx.navigateTo({
      url: route,
      success: () => preserveScrollOnReturn(this)
    });
  }
}));
