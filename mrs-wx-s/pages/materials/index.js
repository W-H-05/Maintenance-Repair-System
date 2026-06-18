const { request } = require('../../utils/request');

function mapMaterials(list) {
  return (list || []).map((item) => ({
    ...item,
    alertStatusClass: item.alertStatus === '正常' ? 'status-done' : 'status-wait',
    stockText: `当前库存 ${item.stock} ${item.unit}`,
    priceText: `单价 ¥${Number(item.price || 0).toFixed(2)}`
  }));
}

Page({
  data: {
    materials: [],
    materialRequests: []
  },
  onShow() {
    this.loadData();
  },
  async loadData() {
    wx.showLoading({ title: '加载中' });
    try {
      const data = await request('/bootstrap');
      this.setData({
        materials: mapMaterials(data.materials || []),
        materialRequests: data.materialRequests || []
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  }
});