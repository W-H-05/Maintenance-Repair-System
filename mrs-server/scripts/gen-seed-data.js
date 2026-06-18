const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DB_PATH = path.resolve(__dirname, "../data/db.json");
const existing = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));

function sha256(str) {
  return crypto.createHash("sha256").update(str).digest("hex");
}

function now() {
  return new Date().toISOString();
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min, max, decimals = 1) {
  return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN(arr, n) {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(randInt(8, 18), randInt(0, 59), 0, 0);
  return d.toISOString();
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// ========== 1. 保留的基础结构 ==========
const db = {
  settings: existing.settings,
  paymentConfig: existing.paymentConfig,
  routingRules: existing.routingRules,
  locationCatalog: existing.locationCatalog,
  faultCatalog: existing.faultCatalog,
  trades: existing.trades,
  regions: existing.regions,
  suppliers: existing.suppliers,
  categories: existing.categories,
  users: [],
  sessions: [],
  regionAssignments: []
};

// ========== 2. 管理员账号 ==========
db.adminAccounts = [{
  id: "admin-001",
  username: "admin",
  passwordHash: sha256("admin123"),
  name: "后勤调度中心",
  role: "admin",
  enabled: true
}];

// ========== 3. 修正物料：名称/型号分离 ==========
const materialNames = [
  { name: "付骨", model: "0.6m", unit: "根", price: 12, categoryId: "cat-01", categoryName: "综合耗材" },
  { name: "付骨", model: "0.6m 窄小银色", unit: "根", price: 13.5, categoryId: "cat-01", categoryName: "综合耗材" },
  { name: "不锈钢钢管", model: "1.5m", unit: "根", price: 21, categoryId: "cat-02", categoryName: "给排水" },
  { name: "定制钢槽", model: "1.5m", unit: "根", price: 20.5, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "铜鼻子", model: "10mm²", unit: "个", price: 34, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "麻花钻头", model: "10-12mm", unit: "个", price: 12, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "LED灯泡", model: "12W E27", unit: "个", price: 18, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "PVC水管", model: "DN20 4m", unit: "根", price: 25, categoryId: "cat-02", categoryName: "给排水" },
  { name: "水龙头", model: "DN15 快开", unit: "个", price: 35, categoryId: "cat-02", categoryName: "给排水" },
  { name: "角阀", model: "DN15 三角阀", unit: "个", price: 22, categoryId: "cat-02", categoryName: "给排水" },
  { name: "门锁", model: "室内球形锁", unit: "把", price: 45, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "铰链", model: "不锈钢 4寸", unit: "个", price: 8, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "插座面板", model: "五孔 10A", unit: "个", price: 12, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "开关面板", model: "单开单控", unit: "个", price: 10, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "空气开关", model: "C16 1P", unit: "个", price: 28, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "电线", model: "BV 2.5mm² 100m", unit: "卷", price: 185, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "密封胶", model: "中性硅酮 300ml", unit: "支", price: 15, categoryId: "cat-01", categoryName: "综合耗材" },
  { name: "生料带", model: "PTFE 20m", unit: "卷", price: 3, categoryId: "cat-02", categoryName: "给排水" },
  { name: "膨胀螺栓", model: "M8×80", unit: "套", price: 2.5, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "日光灯管", model: "T8 18W", unit: "根", price: 16, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "马桶配件", model: "进水阀+排水阀", unit: "套", price: 55, categoryId: "cat-02", categoryName: "给排水" },
  { name: "花洒软管", model: "1.5m 不锈钢", unit: "根", price: 18, categoryId: "cat-02", categoryName: "给排水" },
  { name: "合页", model: "不锈钢 3寸", unit: "个", price: 6, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "玻璃胶", model: "透明 300ml", unit: "支", price: 16, categoryId: "cat-01", categoryName: "综合耗材" },
  { name: "漏电保护器", model: "C25 2P 30mA", unit: "个", price: 65, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "下水管", model: "不锈钢波纹管 DN32", unit: "根", price: 20, categoryId: "cat-02", categoryName: "给排水" },
  { name: "热水器加热管", model: "2000W", unit: "根", price: 85, categoryId: "cat-04", categoryName: "电气照明" },
  { name: "门吸", model: "不锈钢墙吸", unit: "个", price: 12, categoryId: "cat-03", categoryName: "五金工具" },
  { name: "窗帘轨道", model: "铝合金 3m", unit: "根", price: 35, categoryId: "cat-01", categoryName: "综合耗材" },
  { name: "排水软管", model: "DN32 1.5m", unit: "根", price: 8, categoryId: "cat-02", categoryName: "给排水" }
];

db.materials = materialNames.map((item, idx) => ({
  id: `MAT-${String(idx + 1).padStart(5, "0")}`,
  name: item.name,
  model: item.model,
  unit: item.unit,
  price: item.price,
  categoryId: item.categoryId,
  categoryName: item.categoryName,
  supplierId: "sup-001",
  supplierName: "校园后勤物资中心",
  stock: randInt(5, 80),
  lockedStock: 0,
  minStock: randInt(5, 15),
  maxStock: randInt(80, 120),
  sourceText: `${item.name} ${item.model} ${item.unit}`,
  createdAt: dateOffset(randInt(30, 90)),
  updatedAt: now()
}));

// ========== 4. 创建师傅 ==========
const tradeList = existing.trades.filter(t => t.enabled !== false);
const techNames = [
  "师傅1", "师傅2", "师傅3", "师傅4", "师傅5",
  "师傅6", "师傅7", "师傅8", "师傅9", "师傅10"
];
const techPhones = [
  "13800001111", "13800002222", "13800003333", "13800004444", "13800005555",
  "13800006666", "13800007777", "13800008888", "13800009999", "13800001010"
];

db.technicians = techNames.map((name, idx) => {
  const trade = tradeList[idx % tradeList.length];
  return {
    id: `tech-${idx + 1}`,
    name,
    phone: techPhones[idx],
    tradeId: trade.id,
    tradeName: trade.name,
    rating: randFloat(4.0, 5.0, 1),
    officialOpenId: "",
    status: "在岗"
  };
});

// ========== 5. 创建账号（含 users） ==========
const studentNames = [
  "学生1", "学生2", "学生3", "学生4", "学生5",
  "学生6", "学生7", "学生8", "学生9", "学生10"
];
const teacherNames = [
  "教师1", "教师2", "教师3", "教师4", "教师5",
  "教师6", "教师7", "教师8", "教师9", "教师10"
];
const departments = ["计算机学院", "文学院", "理学院", "外语学院", "经管学院", "艺术学院", "体育学院", "后勤保障部", "图书馆", "学生处"];

db.accounts = [];

// 学生账号
studentNames.forEach((name, idx) => {
  const studentNo = `2026${String(idx + 1).padStart(5, "0")}`;
  const userId = createId("user");
  db.users.push({
    id: userId,
    name,
    role: "student",
    phone: `155${String(idx + 1).padStart(5, "0")}${String(randInt(1000, 9999)).slice(0, 4)}`,
    department: pick(departments),
    studentNo
  });
  db.accounts.push({
    id: `acct-stu-${idx + 1}`,
    name,
    studentNo,
    phone: db.users[db.users.length - 1].phone,
    passwordHash: sha256(studentNo.slice(-6)),
    department: db.users[db.users.length - 1].department,
    appRole: "reporter",
    userType: "student",
    userId,
    technicianId: "",
    enabled: true,
    note: "",
    status: "在岗",
    rating: 0,
    tradeId: "",
    tradeName: "",
    officialOpenId: "",
    createdAt: dateOffset(randInt(60, 120)),
    updatedAt: now()
  });
});

// 教师账号
teacherNames.forEach((name, idx) => {
  const studentNo = `2027${String(idx + 1).padStart(5, "0")}`;
  const userId = createId("user");
  db.users.push({
    id: userId,
    name,
    role: "teacher",
    phone: `138${String(idx + 1).padStart(5, "0")}${String(randInt(1000, 9999)).slice(0, 4)}`,
    department: pick(departments),
    studentNo
  });
  db.accounts.push({
    id: `acct-tea-${idx + 1}`,
    name,
    studentNo,
    phone: db.users[db.users.length - 1].phone,
    passwordHash: sha256(studentNo.slice(-6)),
    department: db.users[db.users.length - 1].department,
    appRole: "reporter",
    userType: "teacher",
    userId,
    technicianId: "",
    enabled: true,
    note: "",
    status: "在岗",
    rating: 0,
    tradeId: "",
    tradeName: "",
    officialOpenId: "",
    createdAt: dateOffset(randInt(60, 120)),
    updatedAt: now()
  });
});

// 师傅账号
techNames.forEach((name, idx) => {
  const tech = db.technicians[idx];
  db.accounts.push({
    id: `acct-tech-${idx + 1}`,
    name,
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
    status: "在岗",
    rating: tech.rating,
    tradeId: tech.tradeId,
    tradeName: tech.tradeName,
    officialOpenId: "",
    createdAt: dateOffset(randInt(60, 120)),
    updatedAt: now()
  });
});

// ========== 6. 生成1000条工单 ==========
const regions = existing.regions.filter(r => r.enabled !== false);
const allAccounts = db.accounts.filter(a => a.appRole === "reporter");
const dorms = existing.locationCatalog.dorms;
const classrooms = existing.locationCatalog.classrooms;
const offices = existing.locationCatalog.offices;
const publicAreas = existing.locationCatalog.publicAreas;
const allLocations = [...dorms, ...classrooms, ...offices, ...publicAreas];

const titles = [
  "照明灯不亮", "水龙头漏水", "马桶堵塞", "门锁损坏", "插座没电",
  "空调不制冷", "水管破裂", "窗户关不上", "床板断裂", "热水器不出热水",
  "下水道堵塞", "灯泡闪烁", "开关失灵", "窗帘脱落", "桌椅摇晃",
  "地漏返水", "排风扇不转", "柜门脱落", "暖气不热", "墙皮脱落",
  "网络接口损坏", "纱窗破损", "水表不走", "消防栓漏水", "天花板渗水",
  "晾衣杆断裂", "电表跳闸", "洗手台堵塞", "淋浴头不出水", "卫生间异味",
  "门把手松动", "灯具脱落", "地板翘起", "水压不足", "排水管堵塞",
  "电线外露", "瓷砖脱落", "蹲坑堵了", "浴霸不亮", "挂画松动"
];

const descriptions = [
  "已经持续两天了，影响正常使用，请尽快维修。",
  "今天早上发现的，情况比较严重，需要立即处理。",
  "昨晚开始出现的问题，暂时还能用但需要尽快修复。",
  "已经报修过一次了，问题又出现了，请彻底解决。",
  "新出现的问题，可能是最近装修造成的。",
  "使用过程中突然出现故障，无法正常使用。",
  "已经影响到日常生活了，希望尽快安排师傅上门。",
  "问题比较紧急，请优先处理。",
  "发现有一段时间了，今天有空才来报修。",
  "隔壁宿舍也有类似问题，可能是系统性的。",
  "漏水严重，已经影响到楼下，请尽快处理。",
  "跳闸频繁，担心有安全隐患，请排查。",
  "门锁完全打不开，被锁在外面了。",
  "空调完全不工作了，最近天气太热。",
  "下水道味道很大，可能堵了。"
];

const statuses = ["待派单", "待接单", "待报价", "待支付", "待线下确认", "维修中", "待评价", "已完成", "已取消"];
const statusWeights = [0.05, 0.08, 0.05, 0.03, 0.02, 0.12, 0.10, 0.50, 0.05];

function weightedPick(arr, weights) {
  const r = Math.random();
  let cum = 0;
  for (let i = 0; i < arr.length; i++) {
    cum += weights[i];
    if (r <= cum) return arr[i];
  }
  return arr[arr.length - 1];
}

db.workOrders = [];
db.materialRequests = [];
db.notifications = [];
db.conversations = [];
db.broadcasts = [];

const orderIds = [];

for (let i = 0; i < 1000; i++) {
  const reporter = pick(allAccounts);
  const reporterAccountId = reporter.id;
  const trade = pick(tradeList);
  const region = pick(regions);
  const locationCode = pick(allLocations);
  const title = pick(titles);
  const description = pick(descriptions);
  const status = weightedPick(statuses, statusWeights);
  const createdAt = dateOffset(randInt(0, 180));
  const orderNo = `BX${createdAt.slice(0, 10).replace(/-/g, "")}${String(i + 1).padStart(3, "0")}`;
  const orderId = `order-${String(i + 1).padStart(5, "0")}`;
  orderIds.push(orderId);

  const dispatchTech = Math.random() > 0.2 ? pick(db.technicians) : null;
  const fee = status === "待支付" || status === "待线下确认" || status === "维修中" || status === "待评价" || status === "已完成"
    ? randFloat(20, 500, 0) : 0;

  const order = {
    id: orderId,
    orderNo,
    title,
    description,
    tradeId: trade.id,
    tradeName: trade.name,
    regionId: region.id,
    regionName: region.name,
    locationCode,
    status,
    urgency: pick(["一般", "紧急", "特急"]),
    reporterId: reporter.userId,
    reporterAccountId,
    reporterName: reporter.name,
    reporterPhone: reporter.phone,
    reporterDepartment: reporter.department,
    contact: reporter.phone,
    faultTypeKey: "",
    faultTypeLabel: "",
    fee,
    offlinePayment: false,
    paid: status === "维修中" || status === "待评价" || status === "已完成",
    paymentRecord: null,
    dispatchedAt: dispatchTech ? dateOffset(randInt(0, 170)) : null,
    acceptedAt: dispatchTech && status !== "待派单" && status !== "待接单" ? dateOffset(randInt(0, 160)) : null,
    completedAt: status === "已完成" || status === "待评价" ? dateOffset(randInt(0, 30)) : null,
    cancelledAt: status === "已取消" ? dateOffset(randInt(0, 30)) : null,
    technicianId: dispatchTech ? dispatchTech.id : null,
    assigneeId: dispatchTech ? dispatchTech.id : null,
    assigneeName: dispatchTech ? dispatchTech.name : null,
    assigneeAccountId: dispatchTech ? `acct-tech-${techNames.indexOf(dispatchTech.name) + 1}` : null,
    technicianName: dispatchTech ? dispatchTech.name : null,
    technicianPhone: dispatchTech ? dispatchTech.phone : null,
    images: [],
    logs: [],
    createdAt,
    updatedAt: now()
  };

  // 添加日志
  order.logs = [{
    id: createId("log"),
    type: "create",
    actor: reporter.name,
    message: "提交报修单",
    createdAt
  }];

  if (order.dispatchedAt) {
    order.logs.push({
      id: createId("log"),
      type: "dispatch",
      actor: "调度中心",
      message: `派单给${order.technicianName}`,
      createdAt: order.dispatchedAt
    });
  }

  if (order.acceptedAt) {
    order.logs.push({
      id: createId("log"),
      type: "accept",
      actor: order.technicianName,
      message: "接受工单",
      createdAt: order.acceptedAt
    });
  }

  if (order.completedAt) {
    order.logs.push({
      id: createId("log"),
      type: "complete",
      actor: order.technicianName,
      message: "完成维修",
      createdAt: order.completedAt
    });
  }

  order.logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // 支付记录（订单）：待支付/待线下确认/维修中/待评价/已完成 生成支付订单号
  const payableStatuses = ["待支付", "待线下确认", "维修中", "待评价", "已完成"];
  if (payableStatuses.includes(status) && fee > 0) {
    const payCreatedAt = order.acceptedAt || order.dispatchedAt || createdAt;
    const isPaid = ["维修中", "待评价", "已完成"].includes(status);
    const isOffline = status === "待线下确认";
    const outTradeNo = `PAY${payCreatedAt.slice(0, 10).replace(/-/g, "")}${String(i + 1).padStart(5, "0")}`;
    const transactionId = isPaid ? `TXN${Date.now().toString(36).toUpperCase()}${String(i + 1).padStart(4, "0")}` : "";

    order.paymentRecord = {
      outTradeNo,
      transactionId,
      prepayId: isPaid ? `prepay_${outTradeNo}` : "",
      state: isPaid ? "已支付" : (isOffline ? "待线下确认" : "待支付"),
      channel: isOffline ? "线下支付" : "微信支付",
      merchantName: "校园维修管理系统",
      amount: fee,
      paidAt: isPaid ? payCreatedAt : null,
      createdAt: payCreatedAt,
      expiresAt: null
    };

    if (isPaid) {
      order.paymentStatus = "已支付";
      order.paymentMethod = isOffline ? "线下支付" : "微信支付";
    }
  }

  db.workOrders.push(order);

  // 关联对话
  if (dispatchTech) {
    db.conversations.push({
      id: `conv-${orderId}`,
      orderId,
      orderNo,
      participants: [reporter.userId, dispatchTech.id],
      messages: [
        {
          id: createId("msg"),
          senderId: reporter.userId,
          senderName: reporter.name,
          content: description,
          createdAt
        },
        {
          id: createId("msg"),
          senderId: dispatchTech.id,
          senderName: dispatchTech.name,
          content: "收到，我会尽快处理。",
          createdAt: order.acceptedAt || order.dispatchedAt || createdAt
        }
      ],
      createdAt,
      updatedAt: now()
    });
  }

  // 已完成工单的评价
  if (status === "已完成" || status === "待评价") {
    const rating = randInt(3, 5);
    const comments = ["师傅很专业，很快就修好了。", "态度很好，维修质量不错。", "效率很高，非常满意。", "挺好的，没什么问题。", "还不错，就是等得有点久。"];
    order.evaluation = {
      rating,
      averageRating: rating,
      comment: pick(comments),
      createdAt: order.completedAt || dateOffset(randInt(0, 20)),
      submittedAt: order.completedAt || dateOffset(randInt(0, 20))
    };
  }

  // 维修中的工单生成领料记录
  if ((status === "维修中" || status === "已完成" || status === "待评价") && Math.random() > 0.4) {
    const usedMaterials = pickN(db.materials, randInt(1, 3));
    usedMaterials.forEach(m => {
      db.materialRequests.push({
        id: createId("mr"),
        orderId,
        orderNo,
        materialId: m.id,
        materialName: m.name,
        materialModel: m.model,
        unit: m.unit,
        quantity: randInt(1, 5),
        status: "已出库",
        requestedBy: order.technicianName,
        approvedBy: "admin",
        createdAt: order.acceptedAt || order.dispatchedAt || createdAt,
        updatedAt: now()
      });
    });
  }

  // 通知
  if (order.dispatchedAt) {
    db.notifications.push({
      id: createId("notif"),
      accountId: `acct-tech-${db.technicians.findIndex(t => t.id === order.technicianId) + 1}`,
      title: "收到新工单",
      content: `${orderNo} 已派给你，请及时处理。`,
      orderId,
      conversationId: dispatchTech ? `conv-${orderId}` : null,
      technicianId: order.technicianId,
      read: false,
      createdAt: order.dispatchedAt
    });
  }
}

// ========== 7. 出入库记录（物料单） ==========
db.stockRecords = [];
const stockRecordNoCounter = { "入库": 0, "出库": 0 };

// 筛选有师傅且已接单的工单用于出库关联
const ordersWithTech = db.workOrders.filter(o => o.technicianId && o.acceptedAt);

// 为每个已接单的工单添加领料出库记录
ordersWithTech.forEach(order => {
  const materialCount = randInt(0, 3);
  const picked = pickN(db.materials, materialCount);
  picked.forEach(material => {
    stockRecordNoCounter["出库"]++;
    const recordNo = `OUT${order.createdAt.slice(0, 10).replace(/-/g, "")}${String(stockRecordNoCounter["出库"]).padStart(5, "0")}`;
    const qty = randInt(1, 5);
    const unitPrice = material.price;
    db.stockRecords.push({
      id: createId("inv"),
      recordNo,
      materialId: material.id,
      materialName: material.name,
      materialModel: material.model,
      type: "出库",
      approvalStatus: "已通过",
      stockState: "consumed",
      quantity: qty,
      unit: material.unit,
      unitPrice,
      totalPrice: parseFloat((unitPrice * qty).toFixed(2)),
      remark: `工单消耗出库`,
      orderId: order.id,
      orderNo: order.orderNo,
      requestId: createId("mr"),
      operator: order.technicianName,
      createdAt: order.acceptedAt,
      updatedAt: order.completedAt || order.updatedAt
    });
  });
});

// 添加入库记录（独立入库，不关联工单）
for (let i = 0; i < 150; i++) {
  const material = pick(db.materials);
  stockRecordNoCounter["入库"]++;
  const recordNo = `IN${dateOffset(randInt(0, 90)).slice(0, 10).replace(/-/g, "")}${String(stockRecordNoCounter["入库"]).padStart(5, "0")}`;
  const qty = randInt(5, 50);
  const unitPrice = material.price;
  const createdAt = dateOffset(randInt(0, 90));
  db.stockRecords.push({
    id: createId("inv"),
    recordNo,
    materialId: material.id,
    materialName: material.name,
    materialModel: material.model,
    type: "入库",
    approvalStatus: "已通过",
    stockState: "已入库",
    quantity: qty,
    unit: material.unit,
    unitPrice,
    totalPrice: parseFloat((unitPrice * qty).toFixed(2)),
    remark: "定期补货入库",
    orderId: null,
    orderNo: null,
    requestId: null,
    operator: "admin",
    createdAt,
    updatedAt: createdAt
  });
}

db.stockRecords.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// ========== 9. 广播通知 ==========
db.broadcasts = [
  {
    id: "broadcast-1",
    title: "系统试运行通知",
    content: "校园报修系统已正式上线试运行，请各位师生通过小程序提交报修申请。",
    createdAt: dateOffset(10),
    updatedAt: now()
  },
  {
    id: "broadcast-2",
    title: "寒假检修安排",
    content: "寒假期间将对所有宿舍楼进行集中检修，请各位师傅提前做好准备工作。",
    createdAt: dateOffset(5),
    updatedAt: now()
  }
];

// 写入文件
fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
console.log(`✅ 生成完成！`);
console.log(`   - 管理员: ${db.adminAccounts.length} 个`);
console.log(`   - 学生账号: ${studentNames.length} 个`);
console.log(`   - 教师账号: ${teacherNames.length} 个`);
console.log(`   - 师傅账号: ${techNames.length} 个`);
console.log(`   - users: ${db.users.length} 个`);
console.log(`   - 物料: ${db.materials.length} 个`);
console.log(`   - 工单: ${db.workOrders.length} 条`);
console.log(`   - 支付订单: ${db.workOrders.filter(o => o.paymentRecord && o.paymentRecord.outTradeNo).length} 条`);
console.log(`   - 出入库记录: ${db.stockRecords.length} 条`);
console.log(`   - 通知: ${db.notifications.length} 条`);
console.log(`   - 对话: ${db.conversations.length} 条`);