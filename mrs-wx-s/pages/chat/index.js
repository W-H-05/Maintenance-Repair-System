const app = getApp();
const { request } = require('../../utils/request');
const { chooseImages } = require('../../utils/media');

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

function buildMessages(messages) {
  const source = Array.isArray(messages) ? messages.slice().reverse() : [];
  return source.map((item, index) => {
    const mine = item.senderRole === 'technician';
    const images = Array.isArray(item.images) ? item.images : [];
    return {
      ...item,
      images,
      rowClass: mine ? 'chat-line-mine' : 'chat-line-other',
      bubbleClass: mine ? 'chat-card-mine' : 'chat-card-other',
      avatarClass: mine ? 'chat-avatar-mine' : 'chat-avatar-other',
      avatarText: mine ? '师' : '生',
      senderLabel: mine ? '我' : `报修人 · ${item.senderName || '师生用户'}`,
      timeLabel: formatTime(item.createdAt),
      anchorId: `message-${index}`
    };
  });
}

Page({
  data: {
    conversationId: '',
    orderId: '',
    order: null,
    peerName: '报修人',
    peerSubtitle: '',
    messages: [],
    draftText: '',
    draftImages: [],
    scrollTarget: ''
  },
  onLoad(options) {
    this.setData({
      conversationId: options.id || '',
      orderId: options.orderId || ''
    });
  },
  onShow() {
    this.loadData();
  },
  async loadData() {
    if (!this.data.conversationId) return;
    wx.showLoading({ title: '加载中' });
    try {
      const query = this.data.orderId ? `?orderId=${this.data.orderId}` : '';
      const result = await request(`/messages/${this.data.conversationId}${query}`);
      const messages = buildMessages(result.messages || []);
      const lastMessage = messages.length ? messages[messages.length - 1] : null;
      const order = result.conversation || null;
      this.setData({
        order,
        peerName: order ? order.peerName || '报修人' : '报修人',
        peerSubtitle: order ? order.peerSubtitle || '' : '',
        orderId: order && order.orderId ? order.orderId : this.data.orderId,
        messages,
        scrollTarget: lastMessage ? lastMessage.anchorId : ''
      });
      wx.setNavigationBarTitle({ title: order && order.peerName ? order.peerName : '报修人' });
      await request(`/messages/${this.data.conversationId}/read`, 'POST');
      await app.refreshMessageBadge();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  inputMessage(event) {
    this.setData({ draftText: event.detail.value });
  },
  async chooseMessageImages() {
    try {
      const images = await chooseImages(3);
      this.setData({ draftImages: [...(this.data.draftImages || []), ...images].slice(0, 6) });
    } catch (error) {
      if (error.message !== '图片选择已取消') {
        wx.showToast({ title: error.message, icon: 'none' });
      }
    }
  },
  removeDraftImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const draftImages = (this.data.draftImages || []).slice();
    draftImages.splice(index, 1);
    this.setData({ draftImages });
  },
  previewDraftImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const urls = this.data.draftImages || [];
    if (!urls.length) return;
    wx.previewImage({ current: urls[index], urls });
  },
  previewMessageImage(event) {
    const messageIndex = Number(event.currentTarget.dataset.messageIndex);
    const imageIndex = Number(event.currentTarget.dataset.imageIndex);
    const message = (this.data.messages || [])[messageIndex] || {};
    const urls = Array.isArray(message.images) ? message.images : [];
    if (!urls.length) return;
    wx.previewImage({ current: urls[imageIndex], urls });
  },
  async sendMessage() {
    const draftText = String(this.data.draftText || '').trim();
    if (!draftText && !(this.data.draftImages || []).length) {
      wx.showToast({ title: '请输入消息或上传图片', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '发送中' });
    try {
      await request(`/messages/${this.data.conversationId}`, 'POST', {
        orderId: this.data.orderId,
        text: draftText,
        images: this.data.draftImages
      });
      this.setData({ draftText: '', draftImages: [] });
      await this.loadData();
      wx.showToast({ title: '发送成功', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  }
});