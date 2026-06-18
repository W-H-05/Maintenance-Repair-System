const crypto = require("crypto");
const { writeDb } = require("../src/lib/store");
const materialSeed = require("../data/materials.seed.json");
const tradeRuleSeed = require("../data/trade-rules.seed.json");

const seedNow = new Date();

function sha256(text) {
  return crypto.createHash("sha256").update(String(text || "")).digest("hex");
}

function iso(offsetMinutes = 0) {
  return new Date(seedNow.getTime() + offsetMinutes * 60000).toISOString();
}

function makeId(prefix, value) {
  return `${prefix}-${value}`;
}

function buildConversationId(reporterAccountId, technicianAccountId) {
  if (!reporterAccountId || !technicianAccountId) return "";
  return `conv_${reporterAccountId}__${technicianAccountId}`;
}

function dataUriSvg(text) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280" viewBox="0 0 280 280"><rect width="280" height="280" rx="32" fill="#ffffff"/><rect x="18" y="18" width="244" height="244" rx="28" fill="#0f172a"/><rect x="42" y="42" width="196" height="196" rx="20" fill="#ffffff"/><text x="140" y="122" text-anchor="middle" font-size="26" fill="#0f172a" font-family="Arial">维修现场图</text><text x="140" y="164" text-anchor="middle" font-size="18" fill="#334155" font-family="Arial">${text}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function log(type, actor, message, offsetMinutes) {
  return { id: makeId("log", `${type}-${Math.abs(offsetMinutes)}`), type, actor, message, createdAt: iso(offsetMinutes) };
}

function makeMessage(senderRole, senderName, senderAccountId, text, images, offsetMinutes, orderId, conversationId) {
  return {
    id: makeId("msg", `${senderRole}-${Math.abs(offsetMinutes)}-${Math.random().toString(36).slice(2, 6)}`),
    senderRole,
    senderName,
    senderAccountId,
    text,
    images: images || [],
    createdAt: iso(offsetMinutes),
    orderId: orderId || "",
    conversationId: conversationId || ""
  };
}

const trades = tradeRuleSeed.trades.map((item, index) => ({
  ...item,
  createdAt: iso(-5000 + index),
  updatedAt: iso(-5000 + index)
}));
const tradeMap = Object.fromEntries(trades.map((item) => [item.name, item]));

const regions = [
  "全校", "水陆斋", "春华斋", "秋实斋", "图书馆", "美术馆", "八佾楼", "咏归楼", "希言楼", "明德楼", "图书馆配电房",
  "春半斋", "更新斋", "寒烟斋", "得一堂", "临湖轩", "大学生创业中心", "大师楼", "如薰斋", "蒹葭斋", "新禾斋", "老圃斋",
  "后勤楼", "国际交流中心", "大学生活动中心", "校医务室", "陶艺馆", "和光楼", "九思楼", "忘荃楼", "鹤鸣楼", "泵房", "污水站", "垃圾处理站"
].map((name, index) => ({
  id: name === "全校" ? "region-all" : makeId("region", index + 1),
  name,
  campus: "主校区",
  enabled: true,
  sort: index + 1,
  createdAt: iso(-4900 + index),
  updatedAt: iso(-4900 + index)
}));
const regionMap = Object.fromEntries(regions.map((item) => [item.name, item.id]));

const techSpecs = [
  { name: "方文君", phone: "13212779056", tradeName: "水电维修", rating: 4.8, areas: ["水陆斋", "春华斋", "秋实斋", "图书馆", "美术馆", "八佾楼", "咏归楼", "希言楼", "明德楼", "图书馆配电房"] },
  { name: "陈洪山", phone: "15071276205", tradeName: "水电维修", rating: 4.7, areas: ["春半斋", "更新斋", "寒烟斋", "得一堂", "临湖轩", "大学生创业中心", "大师楼"] },
  { name: "邓慧聪", phone: "18062691021", tradeName: "水电维修", rating: 4.9, areas: ["如薰斋", "蒹葭斋", "新禾斋", "老圃斋", "后勤楼", "国际交流中心", "大学生活动中心", "校医务室", "陶艺馆", "和光楼", "九思楼", "忘荃楼", "鹤鸣楼", "泵房", "污水站", "垃圾处理站"] },
  { name: "曹中意", phone: "13377862938", tradeName: "木工维修", rating: 4.7, areas: ["如薰斋", "蒹葭斋", "秋实斋", "更新斋", "寒烟斋", "后勤楼", "明德楼", "希言楼", "咏归楼", "八佾楼", "鹤鸣楼", "和光楼", "忘荃楼", "九思楼", "大学生活动中心"] },
  { name: "黄传德", phone: "18007182688", tradeName: "木工维修", rating: 4.8, areas: ["水陆斋", "春半斋", "新禾斋", "老圃斋", "春华斋", "国际交流中心", "临湖轩", "得一堂", "大学生创业中心", "大师楼", "图书馆", "美术馆"] },
  { name: "梅师傅", phone: "18163515773", tradeName: "热水维修", rating: 4.9, areas: ["全校"] },
  { name: "张师傅", phone: "13797370088", tradeName: "直饮水维修", rating: 4.8, areas: ["全校"] },
  { name: "刘锐", phone: "13900001122", tradeName: "门禁维修", rating: 4.7, areas: ["全校"] },
  { name: "周林", phone: "13900002233", tradeName: "绿化", rating: 4.8, areas: ["全校"] },
  { name: "吴凯", phone: "13900003344", tradeName: "消防维修", rating: 4.9, areas: ["全校"] }
];

const technicians = techSpecs.map((item, index) => ({
  id: makeId("tech", index + 1),
  name: item.name,
  phone: item.phone,
  tradeId: tradeMap[item.tradeName].id,
  tradeName: item.tradeName,
  rating: item.rating,
  officialOpenId: "",
  status: "在岗"
}));
const technicianMap = Object.fromEntries(technicians.map((item) => [item.name, item]));

const users = [
  { id: "user-001", name: "王老师", role: "teacher", phone: "15500008822", department: "后勤保障部", studentNo: "202600001" },
  { id: "user-002", name: "李同学", role: "student", phone: "15500007711", department: "计算机学院", studentNo: "202600002" },
  { id: "user-003", name: "周老师", role: "teacher", phone: "15500006633", department: "图书馆", studentNo: "202600003" },
  { id: "user-004", name: "赵同学", role: "student", phone: "15500005544", department: "文学院", studentNo: "202600004" }
];
const userMap = Object.fromEntries(users.map((item) => [item.name, item]));

const accounts = [
  ...users.map((user, index) => ({
    id: makeId("acct", index + 1),
    name: user.name,
    studentNo: user.studentNo,
    phone: user.phone,
    passwordHash: sha256(user.studentNo.slice(-6)),
    department: user.department,
    appRole: "reporter",
    userType: user.role,
    userId: user.id,
    technicianId: "",
    enabled: true,
    note: "",
    status: "在岗",
    rating: 0,
    tradeId: "",
    tradeName: "",
    officialOpenId: "",
    createdAt: iso(-4800 + index),
    updatedAt: iso(-4800 + index)
  })),
  ...technicians.map((tech, index) => ({
    id: makeId("acct", users.length + index + 1),
    name: tech.name,
    studentNo: "",
    phone: tech.phone,
    passwordHash: sha256(tech.phone.slice(-6)),
    department: `${tech.tradeName}班组`,
    appRole: "technician",
    userType: "staff",
    userId: "",
    technicianId: tech.id,
    enabled: true,
    note: "按区域负责",
    status: tech.status,
    rating: tech.rating,
    tradeId: tech.tradeId,
    tradeName: tech.tradeName,
    officialOpenId: "",
    createdAt: iso(-4700 + index),
    updatedAt: iso(-4700 + index)
  }))
];
const accountByUserId = Object.fromEntries(accounts.filter((item) => item.userId).map((item) => [item.userId, item]));
const accountByTechId = Object.fromEntries(accounts.filter((item) => item.technicianId).map((item) => [item.technicianId, item]));

const regionAssignments = techSpecs.flatMap((item, techIndex) => item.areas.map((area, areaIndex) => ({
  id: makeId("assign", `${techIndex + 1}-${areaIndex + 1}`),
  technicianId: technicians[techIndex].id,
  technicianName: technicians[techIndex].name,
  regionId: regionMap[area],
  regionName: area,
  tradeId: tradeMap[item.tradeName].id,
  tradeName: item.tradeName,
  isPrimary: true,
  note: item.areas.length === 1 ? "全校统筹负责" : "区域责任师傅",
  createdAt: iso(-4600 + techIndex * 10 + areaIndex),
  updatedAt: iso(-4600 + techIndex * 10 + areaIndex)
})));

const materialCategories = materialSeed.categories.map((item, index) => ({
  ...item,
  createdAt: iso(-4400 + index),
  updatedAt: iso(-4400 + index)
}));
const categoryMap = Object.fromEntries(materialCategories.map((item) => [item.name, item.id]));

const suppliers = [
  { id: "sup-001", name: "校园后勤物资中心", contact: "周采购", phone: "01060001111", address: "后勤楼仓库", status: "合作中", historyCount: 128 }
];

const materials = materialSeed.materials.map((item, index) => ({
  id: item.id,
  name: item.name,
  model: item.model,
  unit: item.unit || "个",
  price: Number(item.price || 0),
  categoryId: categoryMap[item.categoryName] || materialCategories[0].id,
  categoryName: item.categoryName,
  supplierId: "sup-001",
  supplierName: "校园后勤物资中心",
  stock: Number(item.stock || 0),
  lockedStock: 0,
  minStock: Number(item.minStock || 0),
  maxStock: Number(item.maxStock || 0),
  sourceText: item.sourceText,
  createdAt: iso(-4300 + index),
  updatedAt: iso(-4300 + index)
}));
const materialByName = Object.fromEntries(materials.map((item) => [item.name, item]));
const drawerRail = materialByName["12寸抽屉滑道"];
const inletPipe = materialByName["1米进水管/个"] ;

function createOrder(spec) {
  const trade = tradeMap[spec.tradeName];
  const region = regions.find((item) => item.name === spec.regionName);
  const reporterUser = spec.reporterType === "technician" ? null : userMap[spec.reporterName];
  const reporterAccount = spec.reporterType === "technician"
    ? accountByTechId[technicianMap[spec.reporterName].id]
    : accountByUserId[reporterUser.id];
  const technician = spec.assigneeName ? technicianMap[spec.assigneeName] : null;
  const technicianAccount = technician ? accountByTechId[technician.id] : null;
  const conversationId = technicianAccount ? buildConversationId(reporterAccount.id, technicianAccount.id) : "";
  return {
    id: spec.id,
    orderNo: spec.orderNo,
    reporterId: spec.reporterType === "technician" ? technicianMap[spec.reporterName].id : reporterUser.id,
    reporterAccountId: reporterAccount.id,
    reporterName: spec.reporterName,
    reporterRole: spec.reporterType === "technician" ? "technician" : reporterUser.role,
    reporterLoginAccount: spec.reporterType === "technician" ? technicianMap[spec.reporterName].phone : reporterUser.studentNo,
    source: spec.reporterType === "technician" ? "师傅自主报修" : "师生报修",
    title: spec.title,
    faultTypeKey: spec.faultTypeKey || "",
    faultTypeLabel: spec.faultTypeLabel || "",
    tradeId: trade.id,
    tradeName: trade.name,
    urgency: spec.urgency || "一般",
    regionId: region.id,
    regionName: region.name,
    locationKind: spec.locationKind,
    locationCode: spec.locationCode,
    locationText: `${region.name} ${spec.locationKind} ${spec.locationCode}`,
    description: spec.description,
    contact: spec.contact,
    images: spec.images || [],
    completionPhotos: spec.completionPhotos || [],
    messages: spec.messages || [],
    logs: spec.logs || [],
    materialRequestIds: spec.materialRequestIds || [],
    smartGuides: spec.smartGuides || [],
    assigneeId: technician ? technician.id : "",
    assigneeName: technician ? technician.name : "",
    assigneeAccountId: technicianAccount ? technicianAccount.id : "",
    conversationId,
    status: spec.status,
    fee: spec.fee || 0,
    paymentStatus: spec.paymentStatus || "未开始",
    paymentMethod: spec.paymentMethod || "",
    paymentDeadlineAt: spec.paymentDeadlineAt || "",
    paymentRecord: spec.paymentRecord || null,
    paidAt: spec.paidAt || "",
    paymentConfirmedAt: spec.paymentConfirmedAt || "",
    repairSummary: spec.repairSummary || "",
    createdAt: spec.createdAt,
    updatedAt: spec.updatedAt,
    dispatchedAt: spec.dispatchedAt || "",
    acceptedAt: spec.acceptedAt || "",
    completedAt: spec.completedAt || "",
    closedAt: spec.closedAt || "",
    reviewDeadlineAt: spec.reviewDeadlineAt || "",
    autoCancelledAt: "",
    deletedAt: "",
    deletedBy: "",
    deletedReason: "",
    evaluation: spec.evaluation || null
  };
}

const requestNowPlus10 = iso(10);
const requestNowPlus8 = iso(8);
const reviewDeadline = iso(6 * 24 * 60);

const workOrders = [
  createOrder({
    id: "order-001",
    orderNo: "BX20260419001",
    reporterName: "王老师",
    reporterType: "teacher",
    title: "A4049 教室照明跳闸",
    tradeName: "水电维修",
    regionName: "八佾楼",
    locationKind: "教室",
    locationCode: "A4049",
    description: "打开投影和照明后总闸跳闸。",
    contact: "15500008822",
    urgency: "特急",
    status: "待接单",
    assigneeName: "方文君",
    smartGuides: ["可先查看空气开关是否跳闸，确认后再提交报修。"],
    createdAt: iso(-180),
    updatedAt: iso(-168),
    dispatchedAt: iso(-178),
    logs: [
      log("提交报修", "王老师", "师生报修已提交工单，系统判定紧急程度为 特急", -180),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 方文君", -178)
    ]
  }),
  createOrder({
    id: "order-002",
    orderNo: "BX20260419002",
    reporterName: "李同学",
    reporterType: "student",
    title: "W1401 水龙头漏水",
    tradeName: "水电维修",
    regionName: "春半斋",
    locationKind: "寝室",
    locationCode: "W1401",
    description: "洗手池下方持续滴水。",
    contact: "15500007711",
    urgency: "紧急",
    status: "待报价",
    assigneeName: "陈洪山",
    fee: 0,
    paymentStatus: "未开始",
    smartGuides: ["建议先关闭就近阀门，避免持续漏水扩大影响。"],
    createdAt: iso(-420),
    updatedAt: iso(-300),
    dispatchedAt: iso(-412),
    acceptedAt: iso(-400),
    logs: [
      log("提交报修", "李同学", "师生报修已提交工单，系统判定紧急程度为 紧急", -420),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 陈洪山", -412),
      log("接单", "陈洪山", "师傅已接单，进入报价与备料阶段", -400)
    ]
  }),
  createOrder({
    id: "order-003",
    orderNo: "BX20260419003",
    reporterName: "周老师",
    reporterType: "teacher",
    title: "图书馆阅览桌抽屉卡死",
    tradeName: "木工维修",
    regionName: "图书馆",
    locationKind: "办公",
    locationCode: "图书馆305",
    description: "阅览桌抽屉无法正常拉开，需要更换滑道。",
    contact: "15500006633",
    urgency: "一般",
    status: "待支付",
    assigneeName: "黄传德",
    fee: Number((Number(drawerRail.price || 0) * 2).toFixed(2)),
    paymentStatus: "待支付",
    paymentMethod: "",
    paymentDeadlineAt: requestNowPlus10,
    paymentRecord: {
      state: "待支付",
      channel: "微信支付（模拟）",
      merchantName: "校园后勤维修服务",
      amount: Number((Number(drawerRail.price || 0) * 2).toFixed(2)),
      createdAt: iso(-120),
      expiresAt: requestNowPlus10
    },
    smartGuides: ["可先确认是否只是螺丝松动或合页脱落，并尽量拍清故障位置。"],
    createdAt: iso(-520),
    updatedAt: iso(-120),
    dispatchedAt: iso(-516),
    acceptedAt: iso(-500),
    materialRequestIds: ["req-001"],
    logs: [
      log("提交报修", "周老师", "师生报修已提交工单，系统判定紧急程度为 一般", -520),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 黄传德", -516),
      log("接单", "黄传德", "师傅已接单，进入报价与备料阶段", -500),
      log("调价", "黄传德", "工单价格调整为 44 元", -121),
      log("材料申领", "黄传德", "申请抽屉滑道 2 套并生成待支付账单", -120)
    ]
  }),
  createOrder({
    id: "order-004",
    orderNo: "BX20260419004",
    reporterName: "赵同学",
    reporterType: "student",
    title: "W1508 热水器不出热水",
    tradeName: "热水维修",
    regionName: "新禾斋",
    locationKind: "寝室",
    locationCode: "W1508",
    description: "刷卡后没有热水。",
    contact: "15500005544",
    urgency: "紧急",
    status: "待线下确认",
    assigneeName: "梅师傅",
    fee: 36,
    paymentStatus: "待线下确认",
    paymentMethod: "offline",
    paymentDeadlineAt: requestNowPlus8,
    paymentRecord: {
      state: "待线下确认",
      channel: "线下支付",
      merchantName: "校园后勤维修服务",
      amount: 36,
      createdAt: iso(-90),
      expiresAt: requestNowPlus8
    },
    smartGuides: ["请先确认热水设备电源和阀门状态，再查看是否为单个点位故障。"],
    createdAt: iso(-240),
    updatedAt: iso(-90),
    dispatchedAt: iso(-236),
    acceptedAt: iso(-228),
    logs: [
      log("提交报修", "赵同学", "师生报修已提交工单，系统判定紧急程度为 紧急", -240),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 梅师傅", -236),
      log("接单", "梅师傅", "师傅已接单，进入报价与备料阶段", -228),
      log("调价", "梅师傅", "工单价格调整为 36 元", -92),
      log("支付反馈", "赵同学", "报修人选择线下支付，等待后台确认", -90)
    ]
  }),
  createOrder({
    id: "order-005",
    orderNo: "BX20260419005",
    reporterName: "王老师",
    reporterType: "teacher",
    title: "图书馆直饮水机滤芯报警",
    tradeName: "直饮水维修",
    regionName: "图书馆",
    locationKind: "公共区域",
    locationCode: "图书馆一层大厅",
    description: "设备面板提示需要更换滤芯。",
    contact: "15500008822",
    urgency: "一般",
    status: "维修中",
    assigneeName: "张师傅",
    fee: Number(inletPipe.price || 0),
    paymentStatus: "已支付",
    paymentMethod: "online",
    paidAt: iso(-80),
    paymentRecord: {
      state: "已支付",
      channel: "微信支付（模拟）",
      merchantName: "校园后勤维修服务",
      amount: Number(inletPipe.price || 0),
      transactionId: "pay-demo-001",
      paidAt: iso(-80)
    },
    smartGuides: ["可先确认设备是否断电或缺水，并记录面板报码。"],
    createdAt: iso(-320),
    updatedAt: iso(-60),
    dispatchedAt: iso(-316),
    acceptedAt: iso(-300),
    materialRequestIds: ["req-002"],
    logs: [
      log("提交报修", "王老师", "师生报修已提交工单，系统判定紧急程度为 一般", -320),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 张师傅", -316),
      log("接单", "张师傅", "师傅已接单，进入报价与备料阶段", -300),
      log("材料申领", "张师傅", "申请直饮水滤芯 1 套并生成待支付账单", -120),
      log("支付反馈", "王老师", "模拟微信支付成功，实付 80 元", -80)
    ]
  }),
  createOrder({
    id: "order-006",
    orderNo: "BX20260419006",
    reporterName: "王老师",
    reporterType: "teacher",
    title: "春华斋门禁刷卡异常",
    tradeName: "门禁维修",
    regionName: "春华斋",
    locationKind: "寝室",
    locationCode: "W1602",
    description: "学生刷卡没有反应。",
    contact: "15500008822",
    urgency: "紧急",
    status: "待评价",
    assigneeName: "刘锐",
    fee: 0,
    paymentStatus: "免单",
    paymentMethod: "free",
    paidAt: iso(-200),
    repairSummary: "已更换门禁读卡模块并完成通电测试。",
    completionPhotos: [dataUriSvg("门禁维修完工")],
    createdAt: iso(-640),
    updatedAt: iso(-180),
    dispatchedAt: iso(-636),
    acceptedAt: iso(-620),
    completedAt: iso(-180),
    closedAt: iso(-180),
    reviewDeadlineAt: reviewDeadline,
    logs: [
      log("提交报修", "王老师", "师生报修已提交工单，系统判定紧急程度为 紧急", -640),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 刘锐", -636),
      log("接单", "刘锐", "师傅已接单，进入报价与备料阶段", -620),
      log("支付反馈", "刘锐", "0 元工单自动免单，已进入维修中", -618),
      log("完工", "刘锐", "已更换门禁读卡模块并完成通电测试。", -180)
    ]
  }),
  createOrder({
    id: "order-007",
    orderNo: "BX20260419007",
    reporterName: "李同学",
    reporterType: "student",
    title: "W1402 宿舍柜门合页松动",
    tradeName: "木工维修",
    regionName: "秋实斋",
    locationKind: "寝室",
    locationCode: "W1402",
    description: "宿舍衣柜门已经合不上。",
    contact: "15500007711",
    urgency: "一般",
    status: "已完成",
    assigneeName: "曹中意",
    fee: 0,
    paymentStatus: "免单",
    paymentMethod: "free",
    paidAt: iso(-1200),
    repairSummary: "已加固合页并调整柜门。",
    completionPhotos: [dataUriSvg("木工完工图")],
    createdAt: iso(-1500),
    updatedAt: iso(-1140),
    dispatchedAt: iso(-1492),
    acceptedAt: iso(-1470),
    completedAt: iso(-1200),
    closedAt: iso(-1140),
    reviewDeadlineAt: iso(-780),
    evaluation: {
      criteria: { serviceAttitude: 5, repairQuality: 5, timeliness: 5, communication: 5 },
      tags: ["维修及时", "沟通清晰", "处理专业"],
      comment: "师傅处理很快，态度很好。",
      averageRating: 5,
      submittedAt: iso(-1130),
      actor: "李同学"
    },
    logs: [
      log("提交报修", "李同学", "师生报修已提交工单，系统判定紧急程度为 一般", -1500),
      log("系统派单", "后勤调度中心", "系统已根据最新派单规则将工单派给 曹中意", -1492),
      log("接单", "曹中意", "师傅已接单，进入报价与备料阶段", -1470),
      log("支付反馈", "曹中意", "0 元工单自动免单，已进入维修中", -1468),
      log("完工", "曹中意", "已加固合页并调整柜门。", -1200),
      log("评价", "李同学", "提交了 5 星综合评价", -1130)
    ]
  }),
  createOrder({
    id: "order-008",
    orderNo: "BX20260419008",
    reporterName: "周老师",
    reporterType: "teacher",
    title: "美术馆消防报警器故障",
    tradeName: "消防维修",
    regionName: "美术馆",
    locationKind: "公共区域",
    locationCode: "美术馆一层",
    description: "消防报警器间歇性误报。",
    contact: "15500006633",
    urgency: "特急",
    status: "待派单",
    fee: 0,
    paymentStatus: "未开始",
    createdAt: iso(-45),
    updatedAt: iso(-45),
    smartGuides: ["如涉及消防报警或喷淋误动作，请第一时间说明现场安全情况。"],
    logs: [log("提交报修", "周老师", "师生报修已提交工单，系统判定紧急程度为 特急", -45)]
  }),
  createOrder({
    id: "order-009",
    orderNo: "BX20260419009",
    reporterName: "梅师傅",
    reporterType: "technician",
    title: "巡检发现泵房热水管渗漏",
    tradeName: "热水维修",
    regionName: "泵房",
    locationKind: "公共区域",
    locationCode: "泵房",
    description: "日常巡检发现一处管件渗漏，需要更换。",
    contact: "18163515773",
    urgency: "紧急",
    status: "维修中",
    assigneeName: "梅师傅",
    fee: 0,
    paymentStatus: "免单",
    paymentMethod: "free",
    paidAt: iso(-210),
    createdAt: iso(-210),
    updatedAt: iso(-205),
    acceptedAt: iso(-205),
    logs: [
      log("提交报修", "梅师傅", "师傅自主报修已提交工单，系统判定紧急程度为 紧急", -210),
      log("接单", "梅师傅", "师傅已创建自主报修工单并直接进入维修中", -205)
    ]
  })
];

const materialRequests = [
  {
    id: "req-001",
    orderId: "order-003",
    orderNo: "BX20260419003",
    technicianId: technicianMap["黄传德"].id,
    technicianName: "黄传德",
    status: "待审核",
    reason: "申请抽屉滑道 2 套用于阅览桌维修",
    totalAmount: Number((Number(drawerRail.price || 0) * 2).toFixed(2)),
    stockRecordIds: ["stock-lock-001"],
    stockLockedAt: iso(-120),
    stockRestoredAt: "",
    lines: [
      { id: "line-001", materialId: drawerRail.id, materialName: drawerRail.name, model: drawerRail.model, unit: drawerRail.unit, quantity: 2, unitPrice: Number(drawerRail.price || 0), totalPrice: Number((Number(drawerRail.price || 0) * 2).toFixed(2)) }
    ],
    createdAt: iso(-120),
    updatedAt: iso(-120),
    handledAt: "",
    handledBy: "",
    rejectReason: ""
  },
  {
    id: "req-002",
    orderId: "order-005",
    orderNo: "BX20260419005",
    technicianId: technicianMap["张师傅"].id,
    technicianName: "张师傅",
    status: "已通过",
    reason: "申请直饮水滤芯 1 套用于设备更换",
    totalAmount: Number(inletPipe.price || 0),
    stockRecordIds: ["stock-lock-002"],
    stockLockedAt: iso(-120),
    stockRestoredAt: "",
    lines: [
      { id: "line-002", materialId: inletPipe.id, materialName: inletPipe.name, model: inletPipe.model, unit: inletPipe.unit, quantity: 1, unitPrice: Number(inletPipe.price || 0), totalPrice: Number(inletPipe.price || 0) }
    ],
    createdAt: iso(-120),
    updatedAt: iso(-60),
    handledAt: iso(-60),
    handledBy: "后勤调度中心",
    rejectReason: ""
  }
];

materialRequests.forEach((requestItem) => {
  requestItem.lines.forEach((line) => {
    const material = materials.find((item) => item.id === line.materialId);
    if (material) {
      material.stock = Number(material.stock || 0) - Number(line.quantity || 0);
      material.updatedAt = iso(-120);
    }
  });
});

const stockRecords = [
  {
    id: "stock-in-001",
    materialId: materials[0].id,
    materialName: materials[0].name,
    type: "入库",
    quantity: 40,
    unitPrice: Number(materials[0].price || 0),
    supplierId: "sup-001",
    supplierName: "校园后勤物资中心",
    remark: "季度补货",
    operator: "后勤调度中心",
    createdAt: iso(-2000)
  },
  {
    id: "stock-lock-001",
    requestId: "req-001",
    materialId: materialByName["12寸抽屉滑道"].id,
    materialName: materialByName["12寸抽屉滑道"].name,
    type: "出库",
    quantity: 2,
    unitPrice: 22,
    supplierId: "sup-001",
    supplierName: "校园后勤物资中心",
    remark: "工单领料锁库，待出库审核",
    approvalStatus: "待审核",
    operator: "黄传德",
    orderId: "order-003",
    orderNo: "BX20260419003",
    createdAt: iso(-120),
    restoredAt: ""
  },
  {
    id: "stock-lock-002",
    requestId: "req-002",
    materialId: inletPipe.id,
    materialName: inletPipe.name,
    type: "出库",
    quantity: 1,
    unitPrice: Number(inletPipe.price || 0),
    supplierId: "sup-001",
    supplierName: "校园后勤物资中心",
    remark: "工单领料锁库，待出库审核；仓库审核通过",
    approvalStatus: "已通过",
    operator: "张师傅",
    reviewer: "后勤调度中心",
    reviewedAt: iso(-60),
    orderId: "order-005",
    orderNo: "BX20260419005",
    createdAt: iso(-120),
    restoredAt: ""
  }
];

const conversations = [];
function addConversationMessage(orderId, reporterAccountId, technicianAccountId, reporterName, technicianName, senderRole, senderName, senderAccountId, text, images, offsetMinutes) {
  const conversationId = buildConversationId(reporterAccountId, technicianAccountId);
  let conversation = conversations.find((item) => item.id === conversationId);
  if (!conversation) {
    conversation = {
      id: conversationId,
      reporterAccountId,
      reporterName,
      technicianAccountId,
      technicianId: Object.values(accountByTechId).find((item) => item.id === technicianAccountId)?.technicianId || "",
      technicianName,
      messages: [],
      createdAt: iso(offsetMinutes),
      updatedAt: iso(offsetMinutes),
      lastOrderId: orderId,
      lastOrderNo: workOrders.find((item) => item.id === orderId)?.orderNo || ""
    };
    conversations.unshift(conversation);
  }
  const message = makeMessage(senderRole, senderName, senderAccountId, text, images, offsetMinutes, orderId, conversationId);
  conversation.messages.unshift(message);
  conversation.updatedAt = message.createdAt;
  conversation.lastOrderId = orderId;
  conversation.lastOrderNo = workOrders.find((item) => item.id === orderId)?.orderNo || "";
  const order = workOrders.find((item) => item.id === orderId);
  if (order) {
    order.messages.unshift({ ...message });
  }
}

addConversationMessage("order-002", accountByUserId[userMap["李同学"].id].id, accountByTechId[technicianMap["陈洪山"].id].id, "李同学", "陈洪山", "user", "李同学", accountByUserId[userMap["李同学"].id].id, "已经把阀门关了，麻烦尽快处理。", [], -310);
addConversationMessage("order-002", accountByUserId[userMap["李同学"].id].id, accountByTechId[technicianMap["陈洪山"].id].id, "李同学", "陈洪山", "technician", "陈洪山", accountByTechId[technicianMap["陈洪山"].id].id, "收到，我先带常用配件上门排查。", [], -300);
addConversationMessage("order-003", accountByUserId[userMap["周老师"].id].id, accountByTechId[technicianMap["黄传德"].id].id, "周老师", "黄传德", "technician", "黄传德", accountByTechId[technicianMap["黄传德"].id].id, "抽屉滑道需要更换，系统已生成材料费用。", [], -119);

const notifications = [
  {
    id: "notify-001",
    type: "通知提醒",
    title: "收到新工单",
    content: "BX20260419001 已自动派给你，请及时接单。",
    orderId: "order-001",
    conversationId: buildConversationId(accountByUserId[userMap["王老师"].id].id, accountByTechId[technicianMap["方文君"].id].id),
    accountId: accountByTechId[technicianMap["方文君"].id].id,
    userId: "",
    technicianId: technicianMap["方文君"].id,
    channel: "公众号模板消息 / 系统通知",
    createdAt: iso(-178),
    readAt: ""
  },
  {
    id: "notify-002",
    type: "通知提醒",
    title: "工单待支付",
    content: "BX20260419003 已生成维修费用 44 元，请在 10 分钟内完成支付。",
    orderId: "order-003",
    conversationId: buildConversationId(accountByUserId[userMap["周老师"].id].id, accountByTechId[technicianMap["黄传德"].id].id),
    accountId: accountByUserId[userMap["周老师"].id].id,
    userId: userMap["周老师"].id,
    technicianId: "",
    channel: "公众号模板消息 / 系统通知",
    createdAt: iso(-118),
    readAt: ""
  },
  {
    id: "notify-003",
    type: "沟通消息",
    title: "收到新消息",
    content: "BX20260419002 收到来自维修师傅的新消息。",
    orderId: "order-002",
    conversationId: buildConversationId(accountByUserId[userMap["李同学"].id].id, accountByTechId[technicianMap["陈洪山"].id].id),
    accountId: accountByUserId[userMap["李同学"].id].id,
    userId: userMap["李同学"].id,
    technicianId: "",
    channel: "系统通知",
    createdAt: iso(-300),
    readAt: ""
  }
];

const broadcasts = [
  {
    id: "broadcast-001",
    title: "停水通知示例",
    content: "明日全校停水，来水时间待定，请各楼栋提前做好储水准备。",
    enabled: true,
    createdBy: "后勤调度中心",
    createdAt: iso(-60),
    updatedAt: iso(-60)
  }
];

const db = {
  settings: {
    autoDispatch: true,
    responseSlaMinutes: 30,
    urgentResponseSlaMinutes: 15
  },
  paymentConfig: {
    merchantName: "校园后勤维修服务",
    servicePhone: "010-60001111",
    note: "师傅确认价格后，师生可在线模拟微信支付或选择线下支付；支付完成后工单自动进入维修中。"
  },
  routingRules: tradeRuleSeed.routingRules,
  locationCatalog: {
    locationKinds: ["寝室", "教室", "办公", "公共区域"],
    dorms: ["W1401", "W1402", "W1508", "W1602", "S2203"],
    classrooms: ["A4049", "A4050", "B2101", "C3302", "H1102"],
    offices: ["后勤楼201", "图书馆305", "国际交流中心101"],
    publicAreas: ["图书馆一层大厅", "泵房", "污水站", "大学生活动中心前厅", "美术馆一层"]
  },
  adminAccounts: [
    {
      id: "admin-001",
      username: "admin",
      passwordHash: sha256("admin123456"),
      name: "后勤调度中心",
      role: "admin",
      enabled: true
    }
  ],
  accounts,
  users,
  technicians,
  trades,
  regions,
  regionAssignments,
  materialCategories,
  suppliers,
  materials,
  materialRequests,
  workOrders,
  stockRecords,
  notifications,
  broadcasts,
  conversations,
  sessions: []
};

writeDb(db);
console.log(`reset done: ${materials.length} materials, ${trades.length} trades, ${workOrders.length} orders`);