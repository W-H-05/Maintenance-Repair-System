const app = getApp();
const { request } = require('../../utils/request');

Page({
  data: {
    viewer: { account: {} },
    notifications: [],
    identityLabel: '师傅',
    tradeText: '未设置',
    phoneText: '未填写',
    departmentText: '未填写',
    passwordForm: {
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
    }
  },
  onShow() {
    this.loadData();
  },
  async loadData() {
    try {
      const data = await request('/bootstrap');
      const viewer = data.viewer || { account: {} };
      const account = viewer.account || {};
      this.setData({
        viewer,
        notifications: data.notifications || [],
        identityLabel: '师傅',
        tradeText: account.tradeName || '未设置',
        phoneText: account.phone || '未填写',
        departmentText: account.department || '未填写'
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  inputPassword(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`passwordForm.${field}`]: event.detail.value });
  },
  callPhone(event) {
    const phoneNumber = String((event.currentTarget.dataset.phone || '')).trim();
    if (!phoneNumber || phoneNumber === '未填写') {
      wx.showToast({ title: '暂无可拨打号码', icon: 'none' });
      return;
    }
    wx.makePhoneCall({ phoneNumber });
  },
  async submitPasswordChange() {
    const { oldPassword, newPassword, confirmPassword } = this.data.passwordForm;
    if (!oldPassword || String(newPassword || '').length < 6) {
      wx.showToast({ title: '请填写至少 6 位新密码', icon: 'none' });
      return;
    }
    if (newPassword !== confirmPassword) {
      wx.showToast({ title: '两次密码输入不一致', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '提交中' });
    try {
      const result = await request('/auth/change-password', 'POST', { oldPassword, newPassword });
      app.setSession({ token: app.globalData.token, viewer: result.viewer || app.globalData.viewer });
      this.setData({ passwordForm: { oldPassword: '', newPassword: '', confirmPassword: '' } });
      wx.showToast({ title: '密码修改成功', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  logout() {
    app.clearSession();
    wx.reLaunch({ url: '/pages/login/index' });
  }
});
