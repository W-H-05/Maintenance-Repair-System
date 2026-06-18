App({
  globalData: {
    baseUrl: "http://127.0.0.1:3007/api",
    clientType: "technician",
    tokenKey: "mrs_technician_token",
    viewerKey: "mrs_technician_viewer",
    token: "",
    viewer: null,
    messageTabIndex: 2
  },
  onLaunch() {
    this.restoreSession();
  },
  onShow() {
    this.refreshMessageBadge();
  },
  restoreSession() {
    this.globalData.token = wx.getStorageSync(this.globalData.tokenKey) || "";
    this.globalData.viewer = wx.getStorageSync(this.globalData.viewerKey) || null;
  },
  setSession(payload) {
    this.globalData.token = payload.token || "";
    this.globalData.viewer = payload.viewer || null;
    wx.setStorageSync(this.globalData.tokenKey, this.globalData.token);
    wx.setStorageSync(this.globalData.viewerKey, this.globalData.viewer);
    this.refreshMessageBadge();
  },
  clearMessageBadge() {
    wx.removeTabBarBadge({ index: this.globalData.messageTabIndex, fail: () => {} });
    wx.hideTabBarRedDot({ index: this.globalData.messageTabIndex, fail: () => {} });
  },
  refreshMessageBadge() {
    return new Promise((resolve) => {
      if (!this.globalData.token) {
        this.clearMessageBadge();
        resolve(null);
        return;
      }
      wx.request({
        url: `${this.globalData.baseUrl}/messages`,
        method: 'GET',
        header: {
          'content-type': 'application/json',
          Authorization: `Bearer ${this.globalData.token}`
        },
        success: (res) => {
          const count = Number((((res.data || {}).summary) || {}).unreadCount || 0);
          if (count > 0) {
            wx.setTabBarBadge({
              index: this.globalData.messageTabIndex,
              text: count > 99 ? '99+' : String(count),
              fail: () => {
                wx.showTabBarRedDot({ index: this.globalData.messageTabIndex, fail: () => {} });
              }
            });
          } else {
            this.clearMessageBadge();
          }
          resolve(res.data || null);
        },
        fail: () => resolve(null)
      });
    });
  },
  clearSession() {
    this.globalData.token = "";
    this.globalData.viewer = null;
    wx.removeStorageSync(this.globalData.tokenKey);
    wx.removeStorageSync(this.globalData.viewerKey);
    this.clearMessageBadge();
  },
  getCurrentTechnician() {
    return this.globalData.viewer && this.globalData.viewer.technician ? this.globalData.viewer.technician : {};
  }
});
