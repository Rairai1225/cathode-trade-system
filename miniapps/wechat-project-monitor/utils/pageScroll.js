function scrollToTop() {
  if (typeof wx === 'undefined' || !wx || typeof wx.pageScrollTo !== 'function') {
    return;
  }

  const applyScroll = () => {
    wx.pageScrollTo({
      scrollTop: 0,
      duration: 0
    });
  };

  if (typeof wx.nextTick === 'function') {
    wx.nextTick(applyScroll);
    return;
  }

  setTimeout(applyScroll, 0);
}

function preserveScrollOnReturn(page) {
  if (page) {
    page.__preserveScrollOnReturn = true;
  }
}

function scrollTabToTop(page) {
  if (page && page.__preserveScrollOnReturn) {
    page.__preserveScrollOnReturn = false;
    return false;
  }

  scrollToTop();
  return true;
}

module.exports = {
  preserveScrollOnReturn,
  scrollTabToTop,
  scrollToTop
};
