const { deliveryDetails, openRecord, recordDialogMethods } = require('../../utils/recordDialog');
const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollTabToTop } = require('../../utils/pageScroll');
const { buildHomeDashboardModel } = require('./homeDashboardModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('首页', {
  ...recordDialogMethods,
  data: {
    recordDialog: null,
    recordVisible: false,
    activeRecordId: '',
    lastRecordId: '',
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
    this.progressSource = progress;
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
    const id = event.currentTarget.dataset.id;
    const row = this.data.tradePathCards.find((item) => item.id === id);
    if (!row || !row.route) return;
    openRecord(this, id, deliveryDetails(row, this.progressSource));
  }
}));
