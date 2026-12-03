App({
  globalData: {
    appName: '进料加工项目移动监控端',
    version: '0.2.0-w2',
    dataMode: 'mock',
    currentRoleCode: 'executive'
  },

  onLaunch() {
    const savedRoleCode = wx.getStorageSync('demoRoleCode');

    if (savedRoleCode) {
      this.globalData.currentRoleCode = savedRoleCode;
    }
  }
});
