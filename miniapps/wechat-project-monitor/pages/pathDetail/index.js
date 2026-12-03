const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollToTop } = require('../../utils/pageScroll');
const { buildPathDetailPageModel } = require('./pathDetailPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('交付详情', {
  data: {
    header: {},
    path: {},
    nodes: [],
    emptyState: null,
    boundaryNotes: [],
    pageState: createLoadingPageState('path-detail'),
    isLoading: false
  },

  onLoad(options = {}) {
    this.pathId = options.pathId || '';
    this.loadData();
  },

  onShow() {
    scrollToTop();
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('path-detail')
    });

    const progress = await mobileDataService.getProgress();
    const model = buildPathDetailPageModel(progress, this.pathId);

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
