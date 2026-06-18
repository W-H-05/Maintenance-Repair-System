const app = getApp();
const { request } = require('../../utils/request');

Page({
  data: {
    form: {
      loginAccount: '',
      password: ''
    },
    submitting: false
  },
  onShow() {
    if (app.globalData.token) {
      wx.switchTab({ url: '/pages/dashboard/index' });
    }
  },
  inputChange(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value });
  },
  async submit() {
    const { loginAccount, password } = this.data.form;
    if (!/^\d{11}$/.test(String(loginAccount || ''))) {
      wx.showToast({ title: '请输入 11 位手机号', icon: 'none' });
      return;
    }
    if (!password) {
      wx.showToast({ title: '请输入密码', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    wx.showLoading({ title: '登录中' });
    try {
      const result = await request('/auth/password-login', 'POST', {
        clientType: 'technician',
        loginAccount,
        password
      });
      app.setSession(result);
      wx.switchTab({ url: '/pages/dashboard/index' });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      this.setData({ submitting: false });
      wx.hideLoading();
    }
  }
});
