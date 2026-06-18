const app = getApp();
const { request } = require('../../utils/request');

const SEEN_BROADCAST_KEY = 'mrs_technician_seen_broadcast_id';
const QUOTE_PHASE = ['已接单', '待报价', '待支付', '待线下确认'];
const CLOSED_PHASE = ['待评价', '已完成'];

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (QUOTE_PHASE.includes(status)) return 'status-wait';
  if (status === '待评价' || status === '维修中' || status === '已接单') return 'status-run';
  if (status === '已取消') return 'status-muted';
  return 'status-run';
}

function mapOrders(list) {
  return (list || []).slice(0, 4).map((item) => ({
    ...item,
    statusClass: buildStatusClass(item.status),
    locationText: [item.regionName, item.locationCode].filter(Boolean).join(' '),
    feeText: `费用 ¥${Number(item.fee || 0).toFixed(2)}`,
    transferFromName: item.transferFromName || '',
    isTransfer: Boolean(item.transferFromName)
  }));
}

function countStatuses(list, statuses) {
  return (list || []).filter((item) => statuses.includes(item.status)).length;
}

Page({
  data: {
    viewer: { account: {} },
    technician: {},
    latestBroadcast: null,
    recentOrders: [],
    notifications: [],
    displayName: '维修师傅',
    tradeText: '-',
    loginAccountText: '-',
    availableOrderCount: 0,
    pendingQuoteCount: 0,
    inProgressCount: 0,
    finishedCount: 0,
    avgResponseMinutes: 0,
    avgRepairMinutes: 0,
    averageScoreText: '暂无评分',
    completedCount: 0
  },
  onShow() {
    this.loadData();
  },
  showBroadcastModal(broadcasts) {
    const latestBroadcast = Array.isArray(broadcasts) && broadcasts.length ? broadcasts[0] : null;
    if (!latestBroadcast) return;
    const seenId = wx.getStorageSync(SEEN_BROADCAST_KEY);
    if (seenId === latestBroadcast.id) return;
    wx.setStorageSync(SEEN_BROADCAST_KEY, latestBroadcast.id);
    wx.showModal({
      title: latestBroadcast.title,
      content: latestBroadcast.content,
      showCancel: false,
      confirmText: '收到'
    });
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      const data = await request('/bootstrap');
      const viewer = data.viewer || { account: {} };
      const account = viewer.account || {};
      const technician = data.technician || {};
      const myOrders = data.myOrders || [];
      const metrics = ((data.dashboard || {}).technicianMetrics) || {};
      const broadcasts = data.broadcasts || [];
      this.setData({
        viewer,
        technician,
        latestBroadcast: broadcasts[0] || null,
        recentOrders: mapOrders(myOrders),
        notifications: (data.notifications || []).slice(0, 4),
        displayName: technician.name || account.name || '维修师傅',
        tradeText: technician.tradeName || account.tradeName || '-',
        loginAccountText: account.loginAccount || '-',
        availableOrderCount: (data.availableOrders || []).length,
        pendingQuoteCount: countStatuses(myOrders, QUOTE_PHASE),
        inProgressCount: countStatuses(myOrders, ['维修中']),
        finishedCount: countStatuses(myOrders, CLOSED_PHASE),
        avgResponseMinutes: Number(metrics.avgResponseMinutes || 0),
        avgRepairMinutes: Number(metrics.avgRepairMinutes || 0),
        averageScoreText: Number(metrics.ratingCount || 0)
          ? `${Number(metrics.averageScore || 0).toFixed(1)} / ${Number(metrics.ratingCount || 0)}条`
          : '暂无评分',
        completedCount: Number(metrics.completedCount || 0)
      });
      this.showBroadcastModal(broadcasts);
      await app.refreshMessageBadge();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  openDetail(event) {
    wx.navigateTo({ url: `/pages/job-detail/index?id=${event.currentTarget.dataset.id}` });
  }
})
