const { withLanguage } = require('../../../utils/language');
const mobileDataService = require('../../../services/mobileDataService');
const { scrollToTop } = require('../../../utils/pageScroll');
const { buildDocumentsTopicModel } = require('./documentsTopicModel');
const { createLoadingPageState } = require('../../../services/mobile-page-state/index.js');

Page(withLanguage('资料完整性专题', {
  data: {
    header: {},
    dataState: {},
    summaryCards: [],
    categoryCards: [],
    statusGroups: [],
    missingItems: [],
    boundaryNotes: [],
    pageState: createLoadingPageState('documents-topic'),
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
      pageState: createLoadingPageState('documents-topic')
    });

    const documentsSummary = await mobileDataService.getDocumentsSummary();
    const model = buildDocumentsTopicModel(documentsSummary);

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
