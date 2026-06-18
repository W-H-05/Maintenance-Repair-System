const app = getApp();
const { request } = require('../../utils/request');

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (status === '待支付' || status === '待线下确认' || status === '待报价') return 'status-wait';
  if (status === '待评价' || status === '维修中' || status === '已接单') return 'status-run';
  if (status === '已取消') return 'status-muted';
  return 'status-run';
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

function mapItems(list) {
  return (list || []).map((item) => ({
    ...item,
    statusClass: buildStatusClass(item.status),
    unreadText: item.unreadCount > 99 ? '99+' : String(item.unreadCount || 0),
    timeText: formatTime(item.lastMessageAt),
    feeText: `费用 ¥${Number(item.fee || 0).toFixed(2)}`
  }));
}

Page({
  data: {
    items: []
  },
  onShow() {
    app.clearMessageBadge();
    this.loadData();
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      await request('/messages/read-all', 'POST');
      const result = await request('/messages');
      const items = (result.items || []).map((item) => ({ ...item, unreadCount: 0 }));
      this.setData({ items: mapItems(items) });
      app.clearMessageBadge();
      await app.refreshMessageBadge();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  openConversation(event) {
    const id = event.currentTarget.dataset.id;
    const orderId = event.currentTarget.dataset.orderId || '';
    const suffix = orderId ? `&orderId=${orderId}` : '';
    wx.navigateTo({ url: `/pages/chat/index?id=${id}${suffix}` });
  }
});