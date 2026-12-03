const { withLanguage } = require('../../../utils/language');
const mobileDataService = require('../../../services/mobileDataService');
const { scrollToTop } = require('../../../utils/pageScroll');
const { buildRiskDetailTopicModel } = require('./riskDetailTopicModel');
const { createLoadingPageState } = require('../../../services/mobile-page-state/index.js');

Page(withLanguage('风险详情专题', {
  data: {
    header: {},
    dataState: {},
    selectedRisk: {},
    detailRows: [],
    otherRisks: [],
    boundaryNotes: [],
    pageState: createLoadingPageState('risk-topic'),
    isLoading: false
  },

  onLoad(options) {
    this.selectedRiskId = options && options.id;
    this.loadData();
  },

  onShow() {
    scrollToTop();
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('risk-topic')
    });

    const risksData = await mobileDataService.getRisks();
    const model = buildRiskDetailTopicModel({
      risksData,
      selectedRiskId: this.selectedRiskId
    });

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
