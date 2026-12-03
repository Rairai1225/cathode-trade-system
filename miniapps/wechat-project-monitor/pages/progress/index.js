const { deliveryDetails, openRecord, recordDialogMethods } = require('../../utils/recordDialog');
const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollTabToTop } = require('../../utils/pageScroll');
const { buildProgressPageModel } = require('./progressPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

const DEFAULT_DATA_STATE = {
  sourceLabel: 'Mock / 演示数据',
  bannerText: '',
  errorMessage: '',
  fallbackToMock: false
};

Page(withLanguage('交付进度', {
  ...recordDialogMethods,
  data: {
    recordDialog: null,
    recordVisible: false,
    activeRecordId: '',
    lastRecordId: '',
    header: {},
    productName: '',
    pathSummaries: [],
    defaultFocusPath: {},
    boundaryNotes: [],
    updatedAt: '',
    dataState: DEFAULT_DATA_STATE,
    pageState: createLoadingPageState('progress'),
    isLoading: false
  },

  onLoad(options = {}) {
    this.selectedPathId = options.pathId || '';
    this.loadData();
  },

  onShow() {
    scrollTabToTop(this);
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('progress')
    });

    const progress = await mobileDataService.getProgress();
    this.progressSource = progress;
    const model = buildProgressPageModel(progress, {
      selectedPathId: this.selectedPathId
    });

    this.setData({
      ...model,
      dataState: progress.dataState || DEFAULT_DATA_STATE,
      isLoading: false
    });
  },

  onPathDetailTap(event) {
    const id = event.currentTarget.dataset.id;
    const row = this.data.pathSummaries.find((item) => item.id === id);
    if (!row || !row.route) return;
    openRecord(this, id, deliveryDetails(row, this.progressSource));
  }
}));
