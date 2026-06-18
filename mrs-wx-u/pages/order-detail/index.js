const app = getApp();
const { request } = require('../../utils/request');

const CRITERIA_DEFS = [
  { key: 'serviceAttitude', label: '服务态度' },
  { key: 'repairQuality', label: '维修质量' },
  { key: 'timeliness', label: '到场时效' },
  { key: 'communication', label: '沟通体验' }
];

const TAG_OPTIONS = ['维修及时', '沟通清晰', '处理专业', '收费合理', '现场整洁'];
const STAR_OPTIONS = [1, 2, 3, 4, 5];

function buildStatusClass(status) {
  if (status === '已完成') return 'status-done';
  if (status === '待支付' || status === '待线下确认') return 'status-wait';
  if (status === '待评价' || status === '维修中' || status === '待报价' || status === '已接单') return 'status-run';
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

function normalizeScore(value) {
  const next = Number(value || 0);
  if (!Number.isFinite(next)) return 0;
  return Math.min(5, Math.max(0, next));
}

function buildCriteriaState(criteria) {
  const source = criteria || {};
  return CRITERIA_DEFS.map((item) => {
    const value = normalizeScore(source[item.key]);
    return {
      ...item,
      value,
      stars: STAR_OPTIONS.map((star) => ({
        value: star,
        className: star <= value ? 'star-chip star-chip-active' : 'star-chip'
      }))
    };
  });
}

function buildTags(tags) {
  const selected = Array.isArray(tags) ? tags : [];
  return TAG_OPTIONS.map((item) => ({
    label: item,
    className: selected.includes(item) ? 'tag-select tag-select-active' : 'tag-select'
  }));
}

function buildStaticTags(tags) {
  return (Array.isArray(tags) ? tags : []).map((item) => ({
    label: item,
    className: 'tag-select tag-select-static'
  }));
}

function mapEvaluation(evaluation) {
  if (!evaluation) return null;
  const average = Number(evaluation.averageRating || evaluation.rating || 0);
  return {
    ...evaluation,
    averageText: average ? average.toFixed(1) : '0.0',
    createdAtText: formatTime(evaluation.createdAt || evaluation.submittedAt),
    criteriaView: buildCriteriaState(evaluation.criteria),
    tagItems: buildStaticTags(evaluation.tags)
  };
}

function mapOrder(order) {
  const images = Array.isArray(order && order.images) ? order.images : [];
  const completionPhotos = Array.isArray(order && order.completionPhotos) ? order.completionPhotos : [];
  const logs = Array.isArray(order && order.logs) ? order.logs.slice().reverse().slice(0, 8) : [];
  const status = order && order.status ? order.status : '';
  const canCancel = ['待派单', '待接单'].includes(status) && !order.acceptedAt;
  const evaluation = mapEvaluation(order && order.evaluation);
  const paymentRecord = order && order.paymentRecord;
  const refundRequest = paymentRecord && paymentRecord.refundRequest;
  const canRequestRefund = paymentRecord
    && paymentRecord.state === '已支付'
    && paymentRecord.transactionId
    && (!refundRequest || refundRequest.status === '已驳回')
    && paymentRecord.refundStatus !== 'success'
    && paymentRecord.refundStatus !== 'processing';
  const refundRequestLabel = refundRequest
    ? (refundRequest.status === '待审核' ? '退款审核中' : refundRequest.status === '已通过' ? '退款已通过' : '退款已驳回')
    : '';
  return {
    ...order,
    images,
    completionPhotos,
    logs: logs.map((item) => ({
      ...item,
      createdAtText: formatTime(item.createdAt)
    })),
    evaluation,
    statusClass: buildStatusClass(status),
    assigneeLabel: order.assigneeName || '待派单',
    materialFeeText: formatCurrency(order.materialFee),
    laborFeeText: formatCurrency(order.laborFee),
    feeText: formatCurrency(order.fee),
    locationText: [order.regionName, order.locationKind, order.locationCode].filter(Boolean).join(' '),
    repairSummaryText: order.repairSummary || '师傅尚未提交完工说明。',
    canCancel,
    canChat: Boolean(order.conversationId),
    hasImages: images.length > 0,
    hasCompletionPhotos: completionPhotos.length > 0,
    showPaymentCard: ['待支付', '待线下确认'].includes(status),
    showOnlinePay: status === '待支付',
    showOfflinePay: status === '待支付',
    offlinePending: status === '待线下确认',
    showEvaluationCard: status === '待评价' && !evaluation,
    showEvaluationResult: Boolean(evaluation),
    showActionRow: canCancel || Boolean(order.conversationId),
    reviewDeadlineText: formatTime(order.reviewDeadlineAt),
    completedAtText: formatTime(order.completedAt),
    createdAtText: formatTime(order.createdAt),
    paymentDeadlineText: formatTime(order.paymentDeadlineAt),
    canRequestRefund,
    refundRequestLabel,
    showRefundCard: Boolean(refundRequest) || canRequestRefund
  };
}

Page({
  data: {
    orderId: '',
    order: null,
    paymentConfig: {
      merchantName: '校园后勤维修服务',
      servicePhone: '',
      note: '支付完成后工单会自动进入维修中。'
    },
    criteriaItems: buildCriteriaState(),
    selectedTags: [],
    tagItems: buildTags(),
    comment: ''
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
      const evaluation = order.evaluation || null;
      this.setData({
        order,
        paymentConfig: boot.paymentConfig || this.data.paymentConfig,
        criteriaItems: buildCriteriaState(evaluation ? evaluation.criteria : null),
        selectedTags: evaluation ? (evaluation.tagItems || []).map((item) => item.label) : [],
        tagItems: buildTags(evaluation ? (evaluation.tagItems || []).map((item) => item.label) : []),
        comment: evaluation ? evaluation.comment || '' : ''
      });
      await app.refreshMessageBadge();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  previewOrderImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const urls = (this.data.order && this.data.order.images) || [];
    if (!urls.length) return;
    wx.previewImage({ current: urls[index], urls });
  },
  previewCompletionImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const urls = (this.data.order && this.data.order.completionPhotos) || [];
    if (!urls.length) return;
    wx.previewImage({ current: urls[index], urls });
  },
  callPhone(event) {
    const phoneNumber = String((event.currentTarget.dataset.phone || '')).trim();
    if (!phoneNumber) {
      wx.showToast({ title: '暂无可拨打号码', icon: 'none' });
      return;
    }
    wx.makePhoneCall({ phoneNumber });
  },
  openChat() {
    if (!this.data.order || !this.data.order.canChat) {
      wx.showToast({ title: '派单后才能联系师傅', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/chat/index?id=${this.data.order.conversationId}&orderId=${this.data.orderId}` });
  },
  async cancelOrder() {
    if (!this.data.order || !this.data.order.canCancel) {
      wx.showToast({ title: '当前工单不能取消', icon: 'none' });
      return;
    }
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: '取消工单',
        content: '接单前可以直接取消工单，确认继续吗？',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
    if (!confirmed) return;
    wx.showLoading({ title: '提交中' });
    try {
      await request(`/work-orders/${this.data.orderId}/cancel`, 'POST', {
        note: '报修人已在师傅接单前取消工单'
      });
      wx.showToast({ title: '工单已取消', icon: 'success' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async submitPayment() {
    wx.showLoading({ title: '拉起支付' });
    try {
      const prepayResult = await request(`/wechatpay/prepay`, 'POST', {
        orderId: this.data.orderId
      });
      const jsapiParams = prepayResult.jsapiParams;
      if (!jsapiParams) {
        throw new Error('获取支付参数失败');
      }
      wx.hideLoading();
      wx.requestPayment({
        timeStamp: jsapiParams.timeStamp,
        nonceStr: jsapiParams.nonceStr,
        package: jsapiParams.package,
        signType: jsapiParams.signType || 'RSA',
        paySign: jsapiParams.paySign,
        success: async () => {
          wx.showToast({ title: '支付成功', icon: 'success' });
          await this.loadData();
        },
        fail: async (err) => {
          if (err.errMsg && err.errMsg.includes('cancel')) {
            wx.showToast({ title: '已取消支付', icon: 'none' });
          } else {
            wx.showToast({ title: '支付失败，请重试', icon: 'none' });
          }
        }
      });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: error.message || '支付失败', icon: 'none' });
    }
  },
  async submitOfflinePayment() {
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: '线下支付',
        content: '确认选择线下支付吗？提交后需要等待后台确认到账，确认前工单不会进入维修中。',
        confirmText: '确认线下',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
    if (!confirmed) return;
    wx.showLoading({ title: '提交中' });
    try {
      await request(`/work-orders/${this.data.orderId}/payment`, 'POST', {
        action: 'offline'
      });
      wx.showToast({ title: '已提交线下支付', icon: 'success' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  selectStar(event) {
    const key = event.currentTarget.dataset.key;
    const value = Number(event.currentTarget.dataset.value);
    const criteriaItems = (this.data.criteriaItems || []).map((item) => {
      if (item.key !== key) return item;
      return {
        ...item,
        value,
        stars: STAR_OPTIONS.map((star) => ({
          value: star,
          className: star <= value ? 'star-chip star-chip-active' : 'star-chip'
        }))
      };
    });
    this.setData({ criteriaItems });
  },
  toggleTag(event) {
    const label = event.currentTarget.dataset.label;
    const selectedTags = (this.data.selectedTags || []).slice();
    const index = selectedTags.indexOf(label);
    if (index >= 0) {
      selectedTags.splice(index, 1);
    } else {
      selectedTags.push(label);
    }
    this.setData({
      selectedTags,
      tagItems: buildTags(selectedTags)
    });
  },
  inputComment(event) {
    this.setData({ comment: event.detail.value });
  },
  async submitEvaluation() {
    const criteria = {};
    (this.data.criteriaItems || []).forEach((item) => {
      criteria[item.key] = item.value || 0;
    });
    const missing = Object.values(criteria).some((value) => !value);
    if (missing) {
      wx.showToast({ title: '请先完成四项评分', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '提交中' });
    try {
      await request(`/work-orders/${this.data.orderId}/evaluate`, 'POST', {
        criteria,
        tags: this.data.selectedTags || [],
        comment: String(this.data.comment || '').trim()
      });
      wx.showToast({ title: '评价成功', icon: 'success' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  async requestRefund() {
    const order = this.data.order;
    if (!order || !order.canRequestRefund) return;
    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: '申请退款',
        content: `确认申请退款 ${order.feeText} 吗？提交后需等待管理员审核。`,
        confirmText: '确认申请',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
    if (!confirmed) return;
    wx.showLoading({ title: '提交中' });
    try {
      await request(`/work-orders/${this.data.orderId}/refund-request`, 'POST', {
        reason: '用户申请退款'
      });
      wx.showToast({ title: '退款申请已提交', icon: 'success' });
      await this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  }
});
