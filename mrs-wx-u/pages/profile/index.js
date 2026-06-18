const app = getApp();
const { request } = require('../../utils/request');

Page({
  data: {
    viewer: { account: {} },
    notifications: [],
    identityLabel: '学生',
    phoneText: '',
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
        identityLabel: account.userType === 'teacher' ? '教师' : '学生',
        phoneText: account.phone || '',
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
  inputPhone(event) {
    this.setData({ phoneText: event.detail.value });
  },
  async savePhone() {
    const phone = String(this.data.phoneText || '').trim();
    if (!phone) {
      wx.showToast({ title: '请输入手机号', icon: 'none' });
      return;
    }
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的 11 位手机号', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '保存中' });
    try {
      const result = await request('/auth/update-profile', 'POST', { phone });
      app.setSession({ token: app.globalData.token, viewer: result.viewer || app.globalData.viewer });
      wx.showToast({ title: '手机号已更新', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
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
