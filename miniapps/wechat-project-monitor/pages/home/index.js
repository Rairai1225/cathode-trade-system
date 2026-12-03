const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { preserveScrollOnReturn, scrollTabToTop } = require('../../utils/pageScroll');
const { buildHomeDashboardModel } = require('./homeDashboardModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('首页', {
  data: {
    topBar: {},
    overallCard: {},
    tradePathCards: [],
    todayFocusItems: [],
    pageState: createLoadingPageState('home'),
    isLoading: false
  },

  onShow() {
    scrollTabToTop(this);
    this.loadData();
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('home')
    });

    const [
      overview,
      progress,
      weeklySummary,
      manualBalance,
      documentsSummary,
      profile
    ] = await Promise.all([
      mobileDataService.getOverview(),
      mobileDataService.getProgress(),
      mobileDataService.getWeeklySummary(),
      mobileDataService.getManualBalance(),
      mobileDataService.getDocumentsSummary(),
      mobileDataService.getProfile()
    ]);
    const dashboard = buildHomeDashboardModel({
      overview,
      progress,
      weeklySummary,
      manualBalance,
      documentsSummary,
      profile
    });

    this.setData({
      ...dashboard,
      isLoading: false
    });
  },

  onTopicTap(event) {
    const route = event.currentTarget.dataset.route;

    if (!route) {
      return;
    }

    wx.navigateTo({
      url: route,
      success: () => preserveScrollOnReturn(this)
    });
  }
}));
