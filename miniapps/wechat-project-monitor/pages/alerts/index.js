const { alertDetails, openRecord, recordDialogMethods } = require('../../utils/recordDialog');
const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollTabToTop } = require('../../utils/pageScroll');
const { buildAlertsPageModel } = require('./alertsPageModel');
const { createLoadingPageState } = require('../../services/mobile-page-state/index.js');

Page(withLanguage('提醒中心', {
  ...recordDialogMethods,
  data: {
    recordDialog: null,
    recordVisible: false,
    activeRecordId: '',
    lastRecordId: '',
    header: {},
    filters: {
      category: 'all',
      priority: 'all'
    },
    dataState: {},
    summary: {},
    summaryCards: [],
    categoryFilters: [],
    priorityFilters: [],
    visibleAlerts: [],
    boundaryNotes: [],
    emptyText: '当前暂无高优先级提醒。',
    pageState: createLoadingPageState('alerts'),
    isLoading: false
  },

  onLoad() {
    this.sourceData = {};
    this.loadData();
  },

  onShow() {
    scrollTabToTop(this);
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('alerts')
    });

    const [
      overview,
      progress,
      risksData,
      todosData,
      documentsSummary,
      manualBalance,
      weeklySummary
    ] = await Promise.all([
      mobileDataService.getOverview(),
      mobileDataService.getProgress(),
      mobileDataService.getRisks(),
      mobileDataService.getTodos(),
      mobileDataService.getDocumentsSummary(),
      mobileDataService.getManualBalance(),
      mobileDataService.getWeeklySummary()
    ]);

    this.sourceData = {
      overview,
      progress,
      risksData,
      todosData,
      documentsSummary,
      manualBalance,
      weeklySummary
    };

    this.applyFilters(this.data.filters);
  },

  applyFilters(filters) {
    const model = buildAlertsPageModel(this.sourceData, filters);

    this.setData({
      ...model,
      isLoading: false
    });
  },

  onCategoryTap(event) {
    const category = event.currentTarget.dataset.category || 'all';

    this.applyFilters({
      ...this.data.filters,
      category
    });
  },

  onPriorityTap(event) {
    const priority = event.currentTarget.dataset.priority || 'all';

    this.applyFilters({
      ...this.data.filters,
      priority
    });
  },

  onAlertTap(event) {
    const id = event.currentTarget.dataset.id;
    const row = this.data.visibleAlerts.find((item) => item.id === id);
    if (!row) return;
    openRecord(this, id, alertDetails(row));
  }
}));
