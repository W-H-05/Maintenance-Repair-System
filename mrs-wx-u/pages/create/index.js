const app = getApp();
const { request } = require('../../utils/request');
const { chooseImages } = require('../../utils/media');

function getFaultOptions(faultCatalog, trade) {
  if (!trade || !faultCatalog) return [];
  return faultCatalog[trade.name] || [];
}

function buildLocationOptions(catalog = {}) {
  return [
    ...(catalog.dorms || []),
    ...(catalog.classrooms || []),
    ...(catalog.offices || []),
    ...(catalog.publicAreas || [])
  ];
}

function estimateUrgency(title, description, faultTypeLabel, faultTypeKey, tradeName) {
  const text = [title, description, faultTypeLabel, faultTypeKey, tradeName].filter(Boolean).join(' ');
  const criticalKeywords = ['漏电', '短路', '起火', '爆裂', '大面积淹水', '化粪池', '污水外溢', '消防', '火警', '全楼', '全层'];
  const urgentKeywords = ['漏水', '渗水', '停水', '没水', '堵塞', '热水', '门锁', '刷卡', '不出水', '报警', '跳闸', '没电', '断电', '烟感', '喷淋', '门禁', '空调'];
  if (criticalKeywords.some((keyword) => text.includes(keyword))) return '特急';
  if (urgentKeywords.some((keyword) => text.includes(keyword))) return '紧急';
  return '一般';
}

Page({
  data: {
    trades: [],
    regions: [],
    locationCatalog: {},
    faultCatalog: {},
    faultOptions: [],
    tradeIndex: 0,
    regionIndex: 0,
    faultIndex: 0,
    guides: [],
    selfCheckGuide: [],
    estimatedUrgency: '系统自动判断',
    selectedTradeName: '请选择工种',
    selectedFaultName: '请选择故障类型',
    selectedRegionName: '请选择区域',
    hasFaultOptions: false,
    form: {
      title: '',
      description: '',
      contact: '',
      locationCode: '',
      images: []
    }
  },
  onShow() {
    this.loadMeta();
  },
  syncDisplayLabels() {
    const trade = this.data.trades[this.data.tradeIndex] || null;
    const fault = this.data.faultOptions[this.data.faultIndex] || null;
    const region = this.data.regions[this.data.regionIndex] || null;
    this.setData({
      selectedTradeName: trade ? trade.name : '请选择工种',
      selectedFaultName: fault ? fault.label : (this.data.hasFaultOptions ? '请选择故障类型' : '当前工种暂无细分类型'),
      selectedRegionName: region ? region.name : '请选择区域'
    });
  },
  updateLocationOptions(catalog) {
    // 改为手动输入，不再使用下拉框
  },
  updateFaultOptions() {
    const trade = this.data.trades[this.data.tradeIndex];
    const faultOptions = getFaultOptions(this.data.faultCatalog, trade);
    this.setData({
      faultOptions,
      faultIndex: 0,
      hasFaultOptions: faultOptions.length > 0
    }, () => this.syncDisplayLabels());
  },
  async loadMeta() {
    wx.showLoading({ title: '加载中' });
    try {
      const data = await request('/bootstrap');
      const currentUser = app.getCurrentUser();
      const trades = data.trades || [];
      const faultCatalog = data.faultCatalog || {};
      const firstTrade = trades[0] || null;
      const faultOptions = getFaultOptions(faultCatalog, firstTrade);
      this.setData({
        trades,
        regions: data.regions || [],
        locationCatalog: data.locationCatalog || {},
        faultCatalog,
        faultOptions,
        hasFaultOptions: faultOptions.length > 0,
        'form.contact': currentUser.phone || ''
      }, () => {
        this.updateLocationOptions(data.locationCatalog || {});
        this.syncDisplayLabels();
        this.loadGuides();
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  inputChange(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: event.detail.value }, () => {
      if (field === 'description') {
        this.loadGuides();
      }
      this.updateEstimatedUrgency();
    });
  },
  updateEstimatedUrgency() {
    const trade = this.data.trades[this.data.tradeIndex];
    const fault = this.data.faultOptions[this.data.faultIndex];
    const urgency = estimateUrgency(
      this.data.form.title,
      this.data.form.description,
      fault ? fault.label : '',
      fault ? fault.value : '',
      trade ? trade.name : ''
    );
    this.setData({ estimatedUrgency: urgency });
  },
  changeTrade(event) {
    this.setData({ tradeIndex: Number(event.detail.value) }, () => {
      this.updateFaultOptions();
      this.loadGuides();
      this.updateEstimatedUrgency();
    });
  },
  changeFault(event) {
    this.setData({ faultIndex: Number(event.detail.value) }, () => {
      this.syncDisplayLabels();
      this.loadGuides();
      this.updateEstimatedUrgency();
    });
  },
  changeRegion(event) {
    this.setData({ regionIndex: Number(event.detail.value) }, () => this.syncDisplayLabels());
  },
  async chooseImage() {
    try {
      const images = await chooseImages(3);
      this.setData({ 'form.images': images });
    } catch (error) {
      if (error.message !== '图片选择已取消') {
        wx.showToast({ title: error.message, icon: 'none' });
      }
    }
  },
  async loadGuides() {
    const trade = this.data.trades[this.data.tradeIndex];
    const description = String(this.data.form.description || '').trim();
    const fault = this.data.faultOptions[this.data.faultIndex];
    if (!trade || (!description && !fault)) {
      return;
    }
    try {
      const query = `/guides?tradeId=${trade.id}&description=${encodeURIComponent(description)}&faultType=${encodeURIComponent(fault ? fault.value : '')}`;
      const result = await request(query);
      this.setData({
        guides: result.items || [],
        selfCheckGuide: (result.selfCheckGuide || []).map((section) => ({
          ...section,
          items: (section.items || []).map((item) => ({ ...item, expanded: false }))
        }))
      });
    } catch (error) {
    }
  },
  toggleGuideDetail(event) {
    const cat = Number(event.currentTarget.dataset.cat);
    const idx = Number(event.currentTarget.dataset.idx);
    const key = `selfCheckGuide[${cat}].items[${idx}].expanded`;
    this.setData({ [key]: !this.data.selfCheckGuide[cat].items[idx].expanded });
  },
  async submit() {
    const trade = this.data.trades[this.data.tradeIndex];
    const region = this.data.regions[this.data.regionIndex];
    const locationCode = (this.data.form.locationCode || "").trim();
    const fault = this.data.faultOptions[this.data.faultIndex] || null;
    const form = this.data.form;
    if (!trade || !region || !locationCode || !form.title || !form.description || !form.contact) {
      wx.showToast({ title: '请完整填写报修信息', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '提交中' });
    try {
      const result = await request('/work-orders', 'POST', {
        title: form.title,
        tradeId: trade.id,
        regionId: region.id,
        locationCode,
        description: form.description,
        contact: form.contact,
        faultTypeKey: fault ? fault.value : '',
        faultTypeLabel: fault ? fault.label : '',
        images: form.images
      });
      wx.hideLoading();
      wx.showModal({
        title: '报修成功',
        content: '工单已提交成功，请耐心等待师傅处理。',
        showCancel: false,
        success: () => {
          this.setData({
            guides: [],
            selfCheckGuide: [],
            faultIndex: 0,
            form: { title: '', description: '', contact: form.contact, images: [] }
          }, () => {
            this.syncDisplayLabels();
          });
          wx.switchTab({ url: '/pages/orders/index' });
        }
      });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: error.message, icon: 'none' });
    }
  }
});
