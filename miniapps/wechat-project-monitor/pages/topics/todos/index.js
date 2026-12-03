const { withLanguage } = require('../../../utils/language');
const mobileDataService = require('../../../services/mobileDataService');
const { scrollToTop } = require('../../../utils/pageScroll');
const { buildTodoDepartmentTopicModel } = require('./todoDepartmentTopicModel');
const { createLoadingPageState } = require('../../../services/mobile-page-state/index.js');

Page(withLanguage('部门待办详情', {
  data: {
    header: {},
    dataState: {},
    summaryCards: [],
    departmentGroups: [],
    selectedDepartment: null,
    sourceSummary: [],
    visibleTodos: [],
    boundaryNotes: [],
    pageState: createLoadingPageState('todo-topic'),
    isLoading: false
  },

  onLoad(options) {
    this.selectedDepartment = options && options.department;
    this.loadData();
  },

  onShow() {
    scrollToTop();
  },

  async loadData() {
    this.setData({
      isLoading: true,
      pageState: createLoadingPageState('todo-topic')
    });

    const todosData = await mobileDataService.getTodos();
    const model = buildTodoDepartmentTopicModel({
      todosData,
      selectedDepartment: this.selectedDepartment
    });

    this.setData({
      ...model,
      isLoading: false
    });
  }
}));
