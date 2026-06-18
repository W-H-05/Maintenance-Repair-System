const { request } = require('../../utils/request');

function buildUrgencyClass(urgency) {
  if (urgency === '特急') return 'critical';
  if (urgency === '紧急') return 'urgent';
  return 'normal';
}

function mapOrders(list) {
  return (list || []).map((item) => ({
    ...item,
    statusClass: ['待接单', '待派单'].includes(item.status) ? 'status-wait' : 'status-run',
    urgencyClass: buildUrgencyClass(item.urgency),
    locationText: [item.regionName, item.locationCode].filter(Boolean).join(' '),
    reporterText: `报修人 ${item.reporterName}`,
    feeText: `费用 ¥${Number(item.fee || 0).toFixed(2)}`
  }));
}

Page({
  data: {
    orders: []
  },
  onShow() {
    this.loadData();
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      const result = await request('/work-orders?scope=available&page=1&pageSize=50');
      this.setData({ orders: mapOrders(result.items || []) });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  openDetail(event) {
    wx.navigateTo({ url: `/pages/job-detail/index?id=${event.currentTarget.dataset.id}` });
  }
});