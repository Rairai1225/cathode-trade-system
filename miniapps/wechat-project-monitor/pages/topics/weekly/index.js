const { withLanguage } = require('../../../utils/language');
const mobileDataService = require('../../../services/mobileDataService');
const { scrollToTop } = require('../../../utils/pageScroll');
const { buildWeeklyTopicModel } = require('./weeklyTopicModel');
const { createLoadingPageState } = require('../../../services/mobile-page-state/index.js');

Page(withLanguage('本周总结专题', {
  data: {
    header: {},
    dataState: {},
    completedItems: [],
    inProgressItems: [],
    newRisks: [],
    documentArchiveSummary: '',
    overdueItems: [],
    nextWeekFocus: [],
    coordinationNeeds: [],
    reportDraft: '',
    boundaryNotes: [],
    pageState: createLoadingPageState('weekly-topic'),
    isLoading: false
  },

  onLoad() {
    this.loadData();
  },

  onShow() {
    scrollToTop();
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('weekly-topic')
    });

    const [weeklySummary, todosData, risksData, documentsSummary] = await Promise.all([
      mobileDataService.getWeeklySummary(),
      mobileDataService.getTodos(),
      mobileDataService.getRisks(),
      mobileDataService.getDocumentsSummary()
    ]);
    const model = buildWeeklyTopicModel({
      weeklySummary,
      todosData,
      risksData,
      documentsSummary
    });

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
