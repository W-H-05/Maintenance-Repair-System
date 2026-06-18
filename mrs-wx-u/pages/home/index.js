const app = getApp();
const { request } = require('../../utils/request');

const SEEN_BROADCAST_KEY = 'mrs_user_seen_broadcast_id';

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (['待报价', '待支付', '待线下确认'].includes(status)) return 'status-wait';
  if (status === '待评价' || status === '维修中' || status === '待接单' || status === '已接单') return 'status-run';
  if (status === '已取消') return 'status-muted';
  return 'status-run';
}

function mapOrders(list) {
  return (list || []).map((item) => ({
    ...item,
    statusClass: buildStatusClass(item.status),
    locationText: [item.regionName, item.locationCode].filter(Boolean).join(' · '),
    feeText: `费用 ¥${Number(item.fee || 0).toFixed(2)}`
  }));
}

Page({
  data: {
    viewer: { account: {} },
    user: {},
    dashboard: { openOrders: 0, waitingPayment: 0, completed: 0 },
    orders: [],
    recentOrders: [],
    notifications: [],
    latestBroadcast: null,
    displayName: '我的服务面板',
    loginAccountText: '-'
  },
  onShow() {
    this.loadData();
  },
  showBroadcastModal(broadcast) {
    if (!broadcast || !broadcast.id) return;
    const seenId = wx.getStorageSync(SEEN_BROADCAST_KEY);
    if (seenId === broadcast.id) return;
    wx.setStorageSync(SEEN_BROADCAST_KEY, broadcast.id);
    wx.showModal({
      title: broadcast.title,
      content: broadcast.content,
      showCancel: false,
      confirmText: '我知道了'
    });
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      const data = await request('/bootstrap');
      const viewer = data.viewer || { account: {} };
      const user = data.user || {};
      const latestBroadcast = (data.broadcasts || [])[0] || null;
      const mappedOrders = mapOrders(data.orders || []);
      const recentOrders = mappedOrders.filter((item) => !['已完成', '已取消'].includes(item.status)).slice(0, 5);
      this.setData({
        viewer,
        user,
        dashboard: data.dashboard || { openOrders: 0, waitingPayment: 0, completed: 0 },
        orders: mappedOrders,
        recentOrders,
        notifications: (data.notifications || []).slice(0, 4),
        latestBroadcast,
        displayName: viewer.account && viewer.account.name ? viewer.account.name : (user.name || '我的服务面板'),
        loginAccountText: viewer.account && viewer.account.loginAccount ? viewer.account.loginAccount : '-'
      });
      this.showBroadcastModal(latestBroadcast);
      await app.refreshMessageBadge();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  openCreate() {
    wx.switchTab({ url: '/pages/create/index' });
  },
  openOrders() {
    wx.switchTab({ url: '/pages/orders/index' });
  },
  openDetail(event) {
    const { id } = event.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/order-detail/index?id=${id}` });
  }
});