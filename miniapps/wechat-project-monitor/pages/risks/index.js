const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { preserveScrollOnReturn, scrollTabToTop } = require('../../utils/pageScroll');
const { buildRisksPageModel } = require('./risksPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

const DEFAULT_DATA_STATE = {
  sourceLabel: 'Mock / 演示数据',
  bannerText: '',
  errorMessage: '',
  fallbackToMock: false
};

function pickPageDataState(items) {
  const states = items.map((item) => item && item.dataState).filter(Boolean);
  const fallbackState = states.find((state) => state.fallbackToMock);

  if (fallbackState) {
    return fallbackState;
  }

  return states.find((state) => state.sourceType === 'api') || states[0] || DEFAULT_DATA_STATE;
}

Page(withLanguage('提醒', {
  data: {
    header: {},
    summary: {},
    summaryCards: [],
    topReminders: [],
    pathReminderSummaries: [],
    detailEntry: {},
    boundaryNotes: [],
    updatedAt: '',
    dataState: DEFAULT_DATA_STATE,
    pageState: createLoadingPageState('risks'),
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
      pageState: createLoadingPageState('risks')
    });

    const [overview, progress, risksData, todosData, manualBalance, documentsSummary, weeklySummary] = await Promise.all([
      mobileDataService.getOverview(),
      mobileDataService.getProgress(),
      mobileDataService.getRisks(),
      mobileDataService.getTodos(),
      mobileDataService.getManualBalance(),
      mobileDataService.getDocumentsSummary(),
      mobileDataService.getWeeklySummary()
    ]);
    const model = buildRisksPageModel({
      overview,
      progress,
      risksData,
      todosData,
      manualBalance,
      documentsSummary,
      weeklySummary
    });

    this.setData({
      ...model,
      dataState: pickPageDataState([overview, progress, risksData, todosData, manualBalance, documentsSummary, weeklySummary]),
      isLoading: false
    });
  },

  onReminderDetailTap(event) {
    const route = event.currentTarget.dataset.route;
    if (!route) return;

    wx.navigateTo({
      url: route,
      success: () => preserveScrollOnReturn(this)
    });
  }
}));
