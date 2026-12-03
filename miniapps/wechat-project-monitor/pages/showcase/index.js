const { withLanguage } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { scrollToTop } = require('../../utils/pageScroll');
const { buildShowcasePageModel } = require('./showcasePageModel');

Page(withLanguage('联合演示', {
  data: {
    header: {},
    modeNotice: {},
    dataState: {},
    demoSteps: [],
    valueCards: [],
    boundaryNotes: [],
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
      isLoading: true
    });

    const profile = await mobileDataService.getProfile();
    const model = buildShowcasePageModel({ profile });

    this.setData({
      ...model,
      isLoading: false
    });
  },

  onStepTap(event) {
    const route = event.currentTarget.dataset.route;
    const navigationType = event.currentTarget.dataset.navigationType;

    if (!route) {
      return;
    }

    if (navigationType === 'switchTab') {
      wx.switchTab({
        url: route
      });
      return;
    }

    wx.navigateTo({
      url: route
    });
  }
}));
