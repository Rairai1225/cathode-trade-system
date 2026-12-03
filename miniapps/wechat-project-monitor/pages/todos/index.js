const { documentDetails, openRecord, recordDialogMethods } = require('../../utils/recordDialog');
const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollTabToTop } = require('../../utils/pageScroll');
const { buildTodosPageModel } = require('./todosPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('资料', {
  ...recordDialogMethods,
  data: {
    recordDialog: null,
    recordVisible: false,
    activeRecordId: '',
    lastRecordId: '',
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
    this.documentSource = documentsSummary;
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
    const id = event.currentTarget.dataset.id;
    const row = this.data.summaryCards.find((item) => item.id === id);
    if (!row || !row.route) return;
    openRecord(this, id, documentDetails(row, this.documentSource));
  }
}));
