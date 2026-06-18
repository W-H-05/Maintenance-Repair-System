const { request } = require('../../utils/request');

const TAB_OPTIONS = [
  { key: 'all', label: '全部' },
  { key: 'open', label: '未完成' },
  { key: 'done', label: '已完成' }
];

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (['待报价', '待支付', '待线下确认'].includes(status)) return 'status-wait';
  if (status === '待评价' || status === '维修中' || status === '待接单' || status === '已接单') return 'status-run';
  if (status === '已取消') return 'status-muted';
  return 'status-run';
}

function buildUrgencyClass(urgency) {
  if (urgency === '特急') return 'critical';
  if (urgency === '紧急') return 'urgent';
  return 'normal';
}

function mapOrders(list) {
  return (list || []).map((item) => ({
    ...item,
    statusClass: buildStatusClass(item.status),
    urgencyClass: buildUrgencyClass(item.urgency),
    locationText: [item.regionName, item.locationCode].filter(Boolean).join(' '),
    feeText: `费用 ¥${Number(item.fee || 0).toFixed(2)}`,
    transferFromName: item.transferFromName || '',
    isTransfer: Boolean(item.transferFromName)
  }));
}

function buildTabs(activeTab) {
  return TAB_OPTIONS.map((item) => ({
    ...item,
    active: item.key === activeTab,
    className: item.key === activeTab ? 'segment-item segment-item-active' : 'segment-item'
  }));
}

Page({
  data: {
    tab: 'all',
    tabs: buildTabs('all'),
    orders: [],
    filteredOrders: []
  },
  onShow() {
    this.loadData();
  },
  applyFilter(tab = this.data.tab, orders = this.data.orders) {
    let filteredOrders = orders;
    if (tab === 'open') {
      filteredOrders = orders.filter((item) => !['待评价', '已完成', '已取消'].includes(item.status));
    } else if (tab === 'done') {
      filteredOrders = orders.filter((item) => ['待评价', '已完成', '已取消'].includes(item.status));
    }
    this.setData({ filteredOrders, tab, tabs: buildTabs(tab) });
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      const result = await request('/work-orders?scope=mine&page=1&pageSize=50');
      const orders = mapOrders(result.items || []);
      this.setData({ orders });
      this.applyFilter(this.data.tab, orders);
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  switchTab(event) {
    this.applyFilter(event.currentTarget.dataset.tab, this.data.orders);
  },
  openDetail(event) {
    wx.navigateTo({ url: `/pages/job-detail/index?id=${event.currentTarget.dataset.id}` });
  },
  async quickTransfer(event) {
    const id = event.currentTarget.dataset.id;
    const order = (this.data.orders || []).find(o => o.id === id);
    if (!order) {
      wx.showToast({ title: '未找到工单', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/job-detail/index?id=' + id + '&transfer=1' });
  },
});