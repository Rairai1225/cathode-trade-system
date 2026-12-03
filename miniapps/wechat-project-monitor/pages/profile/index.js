const { withLanguage, nativeText } = require('../../utils/language');
const mobileDataService = require('../../services/mobileDataService');
const { preserveScrollOnReturn, scrollTabToTop } = require('../../utils/pageScroll');
const { buildProfilePageModel } = require('./profilePageModel');

Page(withLanguage('说明', {
  data: {
    header: {},
    roles: [],
    currentRole: {},
    dataMode: {},
    profileSummaryCards: [],
    permissionItems: [],
    boundaryItems: [],
    nextSteps: [],
    aboutPrototype: null,
    fullBoundary: {},
    showcaseEntry: null,
    showFullBoundary: false,
    permissionNotice: '',
    prototypeNotice: '',
    version: '',
    updatedAt: ''
  },

  onShow() {
    scrollTabToTop(this);
    this.loadData();
  },

  loadData() {
    const profile = mobileDataService.getProfile();
    const currentRole = mobileDataService.getCurrentRole();
    const model = buildProfilePageModel(profile, currentRole.roleCode);

    this.setData(model);
  },

  onRoleTap(event) {
    const roleCode = event.currentTarget.dataset.roleCode;
    const currentRole = mobileDataService.setCurrentRole(roleCode);
    const profile = mobileDataService.getProfile();
    const model = buildProfilePageModel(profile, currentRole.roleCode);

    this.setData(model);

    wx.showToast({
      title: nativeText('已切换演示角色', this.data.lang),
      icon: 'none'
    });
  },

  onDataModeTap(event) {
    const mode = event.currentTarget.dataset.mode;
    const dataMode = mobileDataService.setDataMode(mode);
    this.setData({ demoCopy: !mobileDataService.isApiMode() });

    this.loadData();

    wx.showToast({
      title: nativeText(dataMode === 'api' ? '已切换 API 联调模式' : '已保持模拟数据', this.data.lang),
      icon: 'none'
    });
  },

  onDialogBackdropMove() {},

  onBoundaryToggle() {
    this.setData({
      showFullBoundary: !this.data.showFullBoundary
    });
  },

  onShowcaseTap(event) {
    const route = event.currentTarget.dataset.route;
    if (!route) {
      return;
    }

    wx.navigateTo({
      url: route,
      success: () => preserveScrollOnReturn(this)
    });
  }
}));
