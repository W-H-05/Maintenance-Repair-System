const { request } = require('../../utils/request');
const { chooseImages } = require('../../utils/media');

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (status === '待支付' || status === '待线下确认' || status === '待报价') return 'status-wait';
  if (status === '待评价' || status === '已接单') return 'status-run';
  if (status === '已取消') return 'status-muted';
  return 'status-run';
}

function formatCurrency(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

function getSuggestedPrice(material, quantity) {
  if (!material) return 0;
  const safeQuantity = Math.max(1, Number(quantity) || 1);
  return Number((safeQuantity * Number(material.price || 0)).toFixed(2));
}

function buildMaterialSummary(material, quantity) {
  if (!material) {
    return {
      materialName: '请选择物料',
      stockText: '--',
      unitPriceText: '¥0.00',
      requestAmountText: '¥0.00'
    };
  }
  return {
    materialName: material.name,
    stockText: `${Number(material.stock || 0)} ${material.unit || '个'}`,
    unitPriceText: formatCurrency(material.price),
    requestAmountText: formatCurrency(getSuggestedPrice(material, quantity))
  };
}

function mapOrder(order) {
  const images = Array.isArray(order && order.images) ? order.images : [];
  const completionPhotos = Array.isArray(order && order.completionPhotos) ? order.completionPhotos : [];
  const status = order && order.status ? order.status : '';
  const canAccept = ['待派单', '待接单'].includes(status);
  const isSelfOrder = order && order.reporterRole === 'technician';
  const showQuoteStage = ['待报价', '待支付', '待线下确认'].includes(status) || (isSelfOrder && (status === '已接单' || status === '维修中'));
  const showMaterialStage = ['待报价', '待支付', '待线下确认'].includes(status) || (isSelfOrder && (status === '已接单' || status === '维修中'));
  return {
    ...order,
    images,
    completionPhotos,
    statusClass: buildStatusClass(status),
    feeText: formatCurrency(order.fee),
    materialFeeText: formatCurrency(order.materialFee),
    laborFeeText: formatCurrency(order.laborFee),
    totalFeeText: formatCurrency(order.totalFee || order.fee),
    materialsFree: Boolean(order.materialsFree || order.materialFree),
    locationText: [order.regionName, order.locationCode].filter(Boolean).join(' '),
    hasImages: images.length > 0,
    hasCompletionPhotos: completionPhotos.length > 0,
    canAccept,
    canChat: Boolean(order.conversationId),
    canCall: Boolean(order.contact),
    editable: !['待评价', '已完成', '已取消'].includes(status),
    showPrimaryActions: canAccept || Boolean(order.conversationId),
    showQuoteStage,
    showMaterialStage,
    showPaymentStage: ['待支付', '待线下确认'].includes(status),
    showCompleteStage: status === '维修中',
    showTransferButton: status === '维修中',
    transferFromName: order.transferFromName || '',
    paymentDeadlineText: formatTime(order.paymentDeadlineAt),
    repairSummaryText: order.repairSummary || '尚未提交完工说明。',
    paymentHint: status === '待线下确认'
      ? '报修人已选择线下支付，等待后台确认到账。'
      : status === '待支付'
        ? '等待师生完成支付，支付后工单会自动进入维修中。'
        : ''
  };
}

Page({
  data: {
    orderId: '',
    order: null,
    materials: [],
    materialIndex: 0,
    materialName: '请选择物料',
    requestQuantity: 1,
    requestReason: '',
    materialStockText: '--',
    materialUnitPriceText: '¥0.00',
    requestAmountText: '¥0.00',
    laborFeeValue: 0,
    materialsFreeValue: false,
    materialsFreeText: '否',
    quoteMaterialFeeText: '¥0.00',
    quoteTotalText: '¥0.00',
    priceAutoFilled: true,
    priceButtonText: '保存价格',
    requestButtonText: '提交领料申请',
    completeNote: '',
    completionImages: [],
    showTransferModal: false,
    techList: [],
    selectedTechId: ''
  },
  onLoad(options) {
    this.setData({ orderId: options.id || '' });
  },
  onShow() {
    this.loadData();
  },
  async loadData() {
    if (!this.data.orderId) return;
    wx.showLoading({ title: '加载中' });
    try {
      const [orderResult, boot] = await Promise.all([
        request(`/work-orders/${this.data.orderId}`),
        request('/bootstrap')
      ]);
      const order = mapOrder(orderResult.order || {});
      const materials = Array.isArray(boot.materials) ? boot.materials : [];
      const materialIndex = materials.length ? Math.min(this.data.materialIndex, materials.length - 1) : 0;
      const material = materials[materialIndex] || null;
      const materialSummary = buildMaterialSummary(material, this.data.requestQuantity);
      const orderFee = Number(order.fee || 0);
      const materialsFreeValue = Boolean(order.materialsFree || order.materialFree);
      const laborFeeValue = Number(order.laborFee || Math.max(0, orderFee - Number(order.materialFee || 0)));
      const quoteMaterialFee = materialsFreeValue ? 0 : Number(order.materialFee || 0);
      this.setData({
        order,
        materials,
        materialIndex,
        materialName: materialSummary.materialName,
        materialStockText: materialSummary.stockText,
        materialUnitPriceText: materialSummary.unitPriceText,
        requestAmountText: materialSummary.requestAmountText,
        laborFeeValue,
        materialsFreeValue,
        materialsFreeText: materialsFreeValue ? '是' : '否',
        quoteMaterialFeeText: formatCurrency(quoteMaterialFee),
        quoteTotalText: formatCurrency(quoteMaterialFee + laborFeeValue),
        priceAutoFilled: orderFee <= 0,
        priceButtonText: ['待支付', '待线下确认', '维修中'].includes(order.status) ? '再次修改价格' : '保存价格',
        requestButtonText: (Array.isArray(order.materialRequestIds) && order.materialRequestIds.length) ? '再次提交' : '提交领料申请'
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  getCurrentMaterial() {
    return (this.data.materials || [])[this.data.materialIndex] || null;
  },
  refreshMaterialSummary(nextQuantity) {
    const material = this.getCurrentMaterial();
    const quantity = nextQuantity === undefined ? this.data.requestQuantity : nextQuantity;
    const materialSummary = buildMaterialSummary(material, quantity);
    const nextState = {
      materialName: materialSummary.materialName,
      materialStockText: materialSummary.stockText,
      materialUnitPriceText: materialSummary.unitPriceText,
      requestAmountText: materialSummary.requestAmountText
    };
    if ((this.data.priceAutoFilled || !Number(this.data.laborFeeValue || 0)) && !material) {
      nextState.laborFeeValue = 0;
    }
    this.setData(nextState);
  },
  previewOrderImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const urls = (this.data.order && this.data.order.images) || [];
    if (!urls.length) return;
    wx.previewImage({ current: urls[index], urls });
  },
  previewCompletionImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const urls = (this.data.completionImages || []).length ? this.data.completionImages : ((this.data.order && this.data.order.completionPhotos) || []);
    if (!urls.length) return;
    wx.previewImage({ current: urls[index], urls });
  },
  openChat() {
    if (!this.data.order || !this.data.order.canChat) {
      wx.showToast({ title: '暂无可联系的报修人', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/chat/index?id=${this.data.order.conversationId}&orderId=${this.data.orderId}` });
  },
  callPhone(event) {
    const phoneNumber = String((event.currentTarget.dataset.phone || '')).trim();
    if (!phoneNumber) {
      wx.showToast({ title: '暂无可拨打号码', icon: 'none' });
      return;
    }
    wx.makePhoneCall({ phoneNumber });
  },
  changeMaterial(event) {
    const materialIndex = Number(event.detail.value);
    this.setData({ materialIndex }, () => this.refreshMaterialSummary());
  },
  inputField(event) {
    const field = event.currentTarget.dataset.field;
    const value = event.detail.value;
    const nextState = { [field]: value };
    if (field === 'laborFeeValue') {
      nextState.priceButtonText = '保存价格';
      const materialFee = this.data.materialsFreeValue ? 0 : Number((this.data.order && this.data.order.materialFee) || 0);
      nextState.quoteMaterialFeeText = formatCurrency(materialFee);
      nextState.quoteTotalText = formatCurrency(materialFee + (Number(value) || 0));
    }
    this.setData(nextState, () => {
      if (field === 'requestQuantity') {
        this.refreshMaterialSummary(value);
      }
    });
  },
  toggleMaterialsFree(event) {
    const materialsFreeValue = Boolean(event.detail.value);
    const materialFee = materialsFreeValue ? 0 : Number((this.data.order && this.data.order.materialFee) || 0);
    const laborFee = Number(this.data.laborFeeValue) || 0;
    this.setData({
      materialsFreeValue,
      materialsFreeText: materialsFreeValue ? '是' : '否',
      quoteMaterialFeeText: formatCurrency(materialFee),
      quoteTotalText: formatCurrency(materialFee + laborFee),
      priceButtonText: '保存价格'
    });
  },
  async acceptOrder() {
    wx.showLoading({ title: '接单中' });
    try {
      const result = await request(`/work-orders/${this.data.orderId}/accept`, 'POST', {
        note: '师傅已确认接单'
      });
      wx.showToast({ title: result.order && result.order.status === '待报价' ? '已接单，进入报价阶段' : '已接单', icon: 'success' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async updatePrice() {
    wx.showLoading({ title: '保存中' });
    try {
      const materialFee = this.data.materialsFreeValue ? 0 : Number((this.data.order && this.data.order.materialFee) || 0);
      const laborFee = Number(this.data.laborFeeValue) || 0;
      const result = await request(`/work-orders/${this.data.orderId}/price`, 'POST', {
        materialFee,
        laborFee,
        materialsFree: this.data.materialsFreeValue,
        fee: Number((materialFee + laborFee).toFixed(2)),
        note: `师傅调整工单报价：材料费 ${materialFee} 元，人工费 ${laborFee} 元，总费用 ${Number((materialFee + laborFee).toFixed(2))} 元`
      });
      const nextStatus = result.order ? result.order.status : '';
      if (nextStatus === '维修中') {
        wx.showToast({ title: '价格已保存，已进入维修中', icon: 'success' });
      } else if (nextStatus === '待支付' || nextStatus === '待线下确认') {
        wx.showToast({ title: '价格已保存，等待支付', icon: 'success' });
      } else {
        wx.showToast({ title: '价格已保存', icon: 'success' });
      }
      this.setData({ priceButtonText: '再次修改价格' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async submitRequest() {
    const material = this.getCurrentMaterial();
    if (!material) {
      wx.showToast({ title: '当前暂无可选物料', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '提交中' });
    try {
      const result = await request('/material-requests', 'POST', {
        orderId: this.data.orderId,
        reason: this.data.requestReason || `申请 ${material.name}`,
        lines: [{
          materialId: material.id,
          quantity: Number(this.data.requestQuantity) || 1
        }]
      });
      const nextStatus = result.order ? result.order.status : '';
      if (nextStatus === '维修中') {
        wx.showToast({ title: '已提交，工单进入维修中', icon: 'success' });
      } else if (nextStatus === '待报价') {
        wx.showToast({ title: '已提交，进入报价阶段', icon: 'success' });
      } else {
        wx.showToast({ title: '已提交，等待支付', icon: 'success' });
      }
      this.setData({ requestReason: '', requestQuantity: 1, requestButtonText: '再次提交' });
      this.refreshMaterialSummary(1);
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async chooseCompletionImages() {
    try {
      const images = await chooseImages(3);
      this.setData({ completionImages: images });
    } catch (error) {
      if (error.message !== '图片选择已取消') {
        wx.showToast({ title: error.message, icon: 'none' });
      }
    }
  },
  async completeJob() {
    wx.showLoading({ title: '提交中' });
    try {
      await request(`/work-orders/${this.data.orderId}/complete`, 'POST', {
        note: this.data.completeNote || '已完成维修并上传现场结果。',
        images: this.data.completionImages
      });
      wx.showToast({ title: '完工已提交', icon: 'success' });
      this.setData({ completionImages: [], completeNote: '' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async openTransferModal() {
    wx.showLoading({ title: '加载师傅列表' });
    try {
      const result = await request('/technicians');
      this.setData({
        showTransferModal: true,
        techList: result.list || [],
        selectedTechId: ''
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  closeTransferModal() {
    this.setData({ showTransferModal: false, selectedTechId: '' });
  },
  selectTech(event) {
    const id = event.currentTarget.dataset.id;
    this.setData({ selectedTechId: id });
  },
  async confirmTransfer() {
    if (!this.data.selectedTechId) {
      wx.showToast({ title: '请选择目标师傅', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '转单中' });
    try {
      const reason = '师傅主动转单';
      await request('/work-orders/' + this.data.orderId + '/transfer', 'POST', {
        targetTechnicianId: this.data.selectedTechId,
        reason
      });
      wx.showToast({ title: '转单成功', icon: 'success' });
      this.setData({ showTransferModal: false, selectedTechId: '' });
      setTimeout(() => {
        wx.navigateBack();
      }, 1000);
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  noop() {}
});
