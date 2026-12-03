const { withLanguage } = require('../../../utils/language');
const mobileDataService = require('../../../services/mobileDataService');
const { scrollToTop } = require('../../../utils/pageScroll');
const { buildManualTopicModel } = require('./manualTopicModel');
const { createLoadingPageState } = require('../../../services/mobile-page-state/index.js');

Page(withLanguage('手册余额专题', {
  data: {
    header: {},
    dataState: {},
    manualNo: '',
    balanceCards: [],
    warningItems: [],
    relatedRisks: [],
    confirmItems: [],
    boundaryNotes: [],
    pageState: createLoadingPageState('manual-topic'),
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
      pageState: createLoadingPageState('manual-topic')
    });

    const [manualBalance, risksData, todosData] = await Promise.all([
      mobileDataService.getManualBalance(),
      mobileDataService.getRisks(),
      mobileDataService.getTodos()
    ]);
    const model = buildManualTopicModel({
      manualBalance,
      risksData,
      todosData
    });

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
