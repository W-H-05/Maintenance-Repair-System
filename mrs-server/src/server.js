require("dotenv").config();
const express = require("express");
const cors = require("cors");

const {
  now,
  readDb,
  writeDb,
  updateDb,
  createId,
  createOrderNo,
  appendOrderLog
} = require("./lib/store");
const {
  annotateMaterials,
  computeDashboard,
  findBestTechnician,
  getGuides,
  getSelfCheckGuide,
  getWorkload,
  inferUrgency,
  isFinishedOrder,
  sortByDateDesc
} = require("./lib/workflow");
const {
  sha256,
  createSession,
  readBearerToken,
  findSession,
  clearSession,
  sanitizeAdmin
} = require("./lib/auth");
const {
  findOrder,
  getAdminView,
  getTechnicianView,
  getUserView,
  listAccountsForAdmin
} = require("./lib/views");
const {
  WECHAT_PAY_APP_ID,
  WECHAT_PAY_MCH_ID,
  applyRefund,
  buildJsapiSign,
  closeOrder,
  decryptCallbackResource,
  isConfigured,
  jsapiPrepay,
  queryOrderByOutTradeNo,
  queryRefund,
  verifyCallbackSignature
} = require("./lib/wechatpay");
const {
  deriveDefaultPassword,
  getLoginAccount,
  isValidPhone,
  isValidStudentNo,
  normalizeBoolean,
  normalizeText,
  upsertAccount,
  serializeAccount
} = require("./lib/accounts");

const app = express();
const PORT = process.env.PORT || 3007;

const ROLE = {
  ADMIN: "admin",
  TECHNICIAN: "technician",
  USER: "user"
};

const CLIENT = {
  REPORTER: "reporter",
  TECHNICIAN: "technician"
};

const ORDER_STATUS = {
  PENDING_DISPATCH: "待派单",
  PENDING_ACCEPT: "待接单",
  ACCEPTED: "已接单",
  PENDING_QUOTE: "待报价",
  PENDING_PAYMENT: "待支付",
  PENDING_OFFLINE_CONFIRM: "待线下确认",
  IN_PROGRESS: "维修中",
  WAITING_REVIEW: "待评价",
  COMPLETED: "已完成",
  CANCELLED: "已取消"
};

const PAYMENT_STATUS = {
  NOT_STARTED: "未开始",
  WAITING: "待支付",
  OFFLINE_PENDING: "待线下确认",
  PAID: "已支付",
  FREE: "免单",
  CANCELLED: "已取消",
  TIMEOUT: "支付超时"
};

const REQUEST_STATUS = {
  PENDING: "待审核",
  APPROVED: "已通过",
  REJECTED: "已驳回",
  CANCELLED: "已作废"
};

const STOCK_TYPE = {
  INBOUND: "入库",
  OUTBOUND: "出库"
};

const PAYMENT_WINDOW_MINUTES = 10;

const TEXT = {
  SOURCE_REPORTER: "师生报修",
  SOURCE_TECHNICIAN: "师傅自主报修",
  OP_CENTER: "后勤调度中心",
  OP_STOCK: "库存管理员",
  UNKNOWN_MATERIAL: "未知物料",
  PURCHASE: "采购入库",
  ORDER_PICK: "工单领料",
  NEW_MATERIAL: "新物料",
  UNIT_DEFAULT: "个",
  NOTIFY_CHANNEL: "公众号消息提醒（系统内模拟）"
};

const LOG_TYPE = {
  SUBMIT: "提交报修",
  SYSTEM_DISPATCH: "系统派单",
  MANUAL_DISPATCH: "人工派单",
  ACCEPT: "接单",
  REJECT: "拒单",
  REDISPATCH: "系统改派",
  PROGRESS: "进度更新",
  COMPLETE: "完工",
  PRICE: "调价",
  PAYMENT: "支付反馈",
  CLOSE: "结单",
  CANCEL: "取消工单",
  DELETE: "删除工单",
  EVALUATE: "评价",
  MATERIAL_REQUEST: "材料申领",
  MATERIAL_APPROVAL: "材料审批",
  CHAT: "沟通消息",
  NOTIFY: "通知提醒",
  TRANSFER: "转单"
};

app.use(cors());
app.use(express.json({ limit: "20mb" }));

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function ensure(condition, message, status = 400) {
  if (!condition) {
    throw createError(status, message);
  }
}

function sendRouteError(res, error) {
  const status = Number(error && error.status) || 500;
  const message = error && error.message ? error.message : "服务异常";
  if (status >= 500) {
    console.error(error);
  }
  return res.status(status).json({ message });
}

function resolveClientType(value) {
  return value === CLIENT.TECHNICIAN ? CLIENT.TECHNICIAN : CLIENT.REPORTER;
}

function getSessionRoleFromClient(clientType) {
  return clientType === CLIENT.TECHNICIAN ? ROLE.TECHNICIAN : ROLE.USER;
}

function normalizeImages(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 9);
}

function normalizePositiveNumber(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) && next >= 0 ? next : fallback;
}

function normalizeInteger(value, fallback = 0) {
  const next = Number.parseInt(value, 10);
  return Number.isFinite(next) ? next : fallback;
}

function isQuestionMarkText(value) {
  return typeof value === "string" && /^\?+$/.test(value.trim());
}

function roundMoney(value) {
  return Number(normalizePositiveNumber(value, 0).toFixed(2));
}

function getPagination(query) {
  const page = Math.max(1, normalizeInteger(query.page, 1));
  const pageSize = Math.min(100, Math.max(1, normalizeInteger(query.pageSize, 20)));
  return { page, pageSize };
}

function paginate(list, page, pageSize) {
  const total = list.length;
  const offset = (page - 1) * pageSize;
  return {
    items: list.slice(offset, offset + pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
}

function inDateRange(value, start, end) {
  if (!value) return false;
  const current = new Date(value).getTime();
  if (Number.isNaN(current)) return false;
  if (start && current < start) return false;
  if (end && current > end) return false;
  return true;
}

function parseDateFloor(value) {
  if (!value) return null;
  const next = new Date(`${value}T00:00:00`).getTime();
  return Number.isNaN(next) ? null : next;
}

function parseDateCeil(value) {
  if (!value) return null;
  const next = new Date(`${value}T23:59:59.999`).getTime();
  return Number.isNaN(next) ? null : next;
}

function summarizeViewer(viewer) {
  if (!viewer) return null;
  if (viewer.role === ROLE.ADMIN) {
    return {
      role: ROLE.ADMIN,
      name: viewer.admin.name,
      username: viewer.admin.username,
      admin: viewer.admin
    };
  }

  return {
    role: viewer.role,
    name: viewer.account.name,
    accountId: viewer.account.id,
    appRole: viewer.account.appRole,
    account: {
      id: viewer.account.id,
      name: viewer.account.name,
      studentNo: viewer.account.studentNo || "",
      phone: viewer.account.phone || "",
      department: viewer.account.department || "",
      userType: viewer.account.userType || "",
      tradeId: viewer.account.tradeId || "",
      tradeName: viewer.account.tradeName || "",
      loginAccount: getLoginAccount(viewer.account)
    },
    user: viewer.user || null,
    technician: viewer.technician || null
  };
}

function buildViewer(db, session) {
  if (!session) return null;

  if (session.role === ROLE.ADMIN) {
    const admin = (db.adminAccounts || []).find((item) => item.id === session.subjectId);
    if (!admin || !admin.enabled) {
      return null;
    }

    return {
      role: ROLE.ADMIN,
      admin: sanitizeAdmin(admin),
      displayName: admin.name
    };
  }

  const account = (db.accounts || []).find((item) => item.id === (session.accountId || session.subjectId));
  if (!account || !account.enabled) {
    return null;
  }

  const user = account.userId ? (db.users || []).find((item) => item.id === account.userId) || null : null;
  const technician = account.technicianId ? (db.technicians || []).find((item) => item.id === account.technicianId) || null : null;
  const role = session.role === ROLE.TECHNICIAN ? ROLE.TECHNICIAN : ROLE.USER;

  if (role === ROLE.USER && !user) {
    return null;
  }
  if (role === ROLE.TECHNICIAN && !technician) {
    return null;
  }

  return {
    role,
    account,
    user,
    technician,
    displayName: account.name || (user && user.name) || (technician && technician.name) || ""
  };
}

function buildBootstrapPayload(db, viewer) {
  const payload = viewer.role === ROLE.ADMIN
    ? getAdminView(db)
    : viewer.role === ROLE.TECHNICIAN
      ? getTechnicianView(db, viewer.technician.id, viewer.account.id)
      : getUserView(db, viewer.user.id, viewer.account.id);

  return {
    viewer: summarizeViewer(viewer),
    ...payload
  };
}

function getContext(req) {
  const token = readBearerToken(req);
  const db = readDb();
  if (syncOrderLifecycle(db)) {
    writeDb(db);
  }
  const session = findSession(db, token);
  const viewer = buildViewer(db, session);
  return { token, db, session, viewer };
}

function requireRole(req, res, roles = []) {
  const context = getContext(req);
  if (!context.session || !context.viewer) {
    unauthorized(res);
    return null;
  }
  if (roles.length && !roles.includes(context.viewer.role)) {
    forbidden(res);
    return null;
  }
  return context;
}

function withViewerMutation(token, callback) {
  let result = null;
  updateDb((draft) => {
    syncOrderLifecycle(draft);
    const session = findSession(draft, token);
    const viewer = buildViewer(draft, session);
    if (!session || !viewer) {
      throw createError(401, "请先登录");
    }
    result = callback(draft, viewer, session);
  });
  return result;
}

function unauthorized(res, message) {
  return res.status(401).json({ message: message || "请先登录" });
}

function forbidden(res, message) {
  return res.status(403).json({ message: message || "没有权限执行当前操作" });
}

function notFound(label) {
  return createError(404, `${label}不存在`);
}

function ensureCollections(draft) {
  draft.accounts = Array.isArray(draft.accounts) ? draft.accounts : [];
  draft.users = Array.isArray(draft.users) ? draft.users : [];
  draft.technicians = Array.isArray(draft.technicians) ? draft.technicians : [];
  draft.trades = Array.isArray(draft.trades) ? draft.trades : [];
  draft.regions = Array.isArray(draft.regions) ? draft.regions : [];
  draft.regionAssignments = Array.isArray(draft.regionAssignments) ? draft.regionAssignments : [];
  draft.materialCategories = Array.isArray(draft.materialCategories) ? draft.materialCategories : [];
  draft.suppliers = Array.isArray(draft.suppliers) ? draft.suppliers : [];
  draft.materials = Array.isArray(draft.materials) ? draft.materials : [];
  draft.materialRequests = Array.isArray(draft.materialRequests) ? draft.materialRequests : [];
  draft.workOrders = Array.isArray(draft.workOrders) ? draft.workOrders : [];
  draft.stockRecords = Array.isArray(draft.stockRecords) ? draft.stockRecords : [];
  draft.notifications = Array.isArray(draft.notifications) ? draft.notifications : [];
  draft.broadcasts = Array.isArray(draft.broadcasts) ? draft.broadcasts : [];
  draft.conversations = Array.isArray(draft.conversations) ? draft.conversations : [];
  draft.sessions = Array.isArray(draft.sessions) ? draft.sessions : [];
  draft.routingRules = draft.routingRules && typeof draft.routingRules === "object" ? draft.routingRules : {};
}

function findTradeById(draft, tradeId) {
  return (draft.trades || []).find((item) => item.id === tradeId) || null;
}

function findRegionById(draft, regionId) {
  return (draft.regions || []).find((item) => item.id === regionId) || null;
}

function findTechnicianById(draft, technicianId) {
  return (draft.technicians || []).find((item) => item.id === technicianId) || null;
}

function findAccountByTechnicianId(draft, technicianId) {
  return (draft.accounts || []).find((item) => item.technicianId === technicianId) || null;
}

function findSupplierById(draft, supplierId) {
  return (draft.suppliers || []).find((item) => item.id === supplierId) || null;
}

function ensureDefaultSupplier(draft) {
  ensureCollections(draft);
  let supplier = (draft.suppliers || []).find((item) => normalizeText(item.name) === "校园后勤物资中心");
  if (!supplier) {
    supplier = {
      id: createId("sup"),
      name: "校园后勤物资中心",
      contact: "",
      phone: "",
      address: "",
      status: "合作中",
      historyCount: 0
    };
    draft.suppliers.unshift(supplier);
  }
  return supplier;
}

function resolveSupplierRef(draft, input = {}, fallback = {}) {
  ensureCollections(draft);
  const requestedId = normalizeText(input.supplierId);
  const requestedName = normalizeText(input.supplierName || input.name);
  const fallbackId = normalizeText(fallback.supplierId);
  const fallbackName = normalizeText(fallback.supplierName);

  const supplierById = requestedId ? findSupplierById(draft, requestedId) : null;
  if (supplierById) {
    return { supplierId: supplierById.id, supplierName: supplierById.name };
  }

  if (requestedName) {
    const existing = (draft.suppliers || []).find((item) => normalizeText(item.name) === requestedName);
    if (existing) {
      return { supplierId: existing.id, supplierName: existing.name };
    }

    const created = {
      id: createId("sup"),
      name: requestedName,
      contact: "",
      phone: "",
      address: "",
      status: "合作中",
      historyCount: 0
    };
    draft.suppliers.unshift(created);
    return { supplierId: created.id, supplierName: created.name };
  }

  if (fallbackId || fallbackName) {
    const fallbackSupplier = fallbackId ? findSupplierById(draft, fallbackId) : null;
    if (fallbackSupplier) {
      return { supplierId: fallbackSupplier.id, supplierName: fallbackSupplier.name };
    }
    if (fallbackName) {
      return resolveSupplierRef(draft, { supplierName: fallbackName });
    }
  }

  const defaultSupplier = ensureDefaultSupplier(draft);
  return { supplierId: defaultSupplier.id, supplierName: defaultSupplier.name };
}

function findAccountByLogin(draft, clientType, loginAccount) {
  const normalized = String(loginAccount || "").trim();
  return (draft.accounts || []).find((item) => {
    if (!item.enabled) return false;
    if (clientType === CLIENT.TECHNICIAN) {
      return item.appRole === "technician" && item.phone === normalized;
    }
    return item.appRole === "reporter" && item.studentNo === normalized;
  }) || null;
}

function listSerializedAccounts(db, filters = {}) {
  const role = String(filters.role || "all").trim();
  const keyword = String(filters.keyword || "").trim();
  const enabled = filters.enabled === undefined || filters.enabled === "" ? "all" : String(filters.enabled);

  return listAccountsForAdmin(db).filter((account) => {
    if (role === "technician" && account.appRole !== "technician") return false;
    if (role === "student" && !(account.appRole === "reporter" && account.userType === "student")) return false;
    if (role === "teacher" && !(account.appRole === "reporter" && account.userType === "teacher")) return false;
    if (enabled === "true" && !account.enabled) return false;
    if (enabled === "false" && account.enabled) return false;
    if (!keyword) return true;
    return [
      account.name,
      account.phone,
      account.studentNo,
      account.department,
      account.tradeName,
      account.loginAccount
    ]
      .filter(Boolean)
      .some((item) => String(item).includes(keyword));
  });
}

function getOrderResponseInfo(order, settings = {}) {
  const limit = order.urgency === "特急"
    ? Number(settings.urgentResponseSlaMinutes || 15)
    : Number(settings.responseSlaMinutes || 30);
  const createdAt = new Date(order.createdAt || 0).getTime();
  const acceptedAt = order.acceptedAt ? new Date(order.acceptedAt).getTime() : null;
  const minutes = acceptedAt ? Math.max(0, Math.round((acceptedAt - createdAt) / 60000)) : null;

  return {
    limit,
    minutes,
    onTime: minutes === null ? null : minutes <= limit
  };
}

function decorateOrder(order, settings) {
  const materialsFree = Boolean(order.materialsFree || order.materialFree);
  const materialFee = materialsFree ? 0 : roundMoney(order.materialFee || 0);
  const laborFee = roundMoney(order.laborFee || 0);
  const totalFee = roundMoney(order.fee === undefined ? (materialFee + laborFee) : order.fee);
  return {
    ...order,
    materialsFree,
    materialFree: materialsFree,
    materialFee,
    laborFee,
    fee: totalFee,
    totalFee,
    conversationId: buildConversationId(order.reporterAccountId, order.assigneeAccountId),
    responseInfo: getOrderResponseInfo(order, settings),
    messageCount: Array.isArray(order.messages) ? order.messages.length : 0,
    lastMessageAt: Array.isArray(order.messages) && order.messages.length ? order.messages[0].createdAt : ""
  };
}

function formatOrderLocation(order) {
  if (order.locationText) return order.locationText;
  return [order.regionName, order.locationKind, order.locationCode].filter(Boolean).join(" ");
}

function formatPaymentWindowText(minutes = PAYMENT_WINDOW_MINUTES) {
  if (minutes % 60 === 0) {
    return `${minutes / 60} 小时`;
  }
  if (minutes > 60) {
    const hours = Math.floor(minutes / 60);
    const remain = minutes % 60;
    return `${hours} 小时 ${remain} 分钟`;
  }
  return `${minutes} 分钟`;
}

function getOrderMaterialRequests(draft, order) {
  const requestIds = new Set(Array.isArray(order.materialRequestIds) ? order.materialRequestIds : []);
  return (draft.materialRequests || []).filter((item) => (
    requestIds.has(item.id)
    && item.orderId === order.id
    && item.status !== REQUEST_STATUS.CANCELLED
    && !item.stockRestoredAt
  ));
}

function calculateOrderMaterialFee(draft, order) {
  return roundMoney(
    getOrderMaterialRequests(draft, order).reduce((sum, item) => (
      sum + Number(item.totalAmount || 0)
    ), 0)
  );
}

function syncOrderFees(draft, order, overrides = {}) {
  if (overrides.materialsFree !== undefined || overrides.materialFree !== undefined) {
    order.materialsFree = Boolean(overrides.materialsFree !== undefined ? overrides.materialsFree : overrides.materialFree);
  } else {
    order.materialsFree = Boolean(order.materialsFree || order.materialFree);
  }
  const activeMaterialRequests = getOrderMaterialRequests(draft, order);
  const hasMaterialRequests = Array.isArray(order.materialRequestIds) && order.materialRequestIds.length > 0;
  const calculatedMaterialFee = roundMoney(
    activeMaterialRequests.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0)
  );
  const materialFee = roundMoney(
    overrides.materialFee !== undefined
      ? overrides.materialFee
        : order.materialsFree
          ? 0
          : activeMaterialRequests.length
            ? calculatedMaterialFee
            : hasMaterialRequests
              ? 0
              : (order.materialFee !== undefined ? order.materialFee : 0)
  );
  const fallbackLaborFee = Math.max(0, roundMoney(order.fee || 0) - materialFee);
  const laborFee = roundMoney(
    overrides.laborFee !== undefined
      ? overrides.laborFee
      : (order.laborFee !== undefined ? order.laborFee : fallbackLaborFee)
  );

  order.materialFee = materialFee;
  order.laborFee = laborFee;
  order.fee = roundMoney(materialFee + laborFee);
  return order.fee;
}

function inferLocationKind(locationCatalog = {}, locationCode = "", fallback = "") {
  const code = normalizeText(locationCode);
  const nextFallback = normalizeText(fallback);
  if (!code) {
    return nextFallback;
  }

  const catalogs = [
    { key: "dorms", label: "寝室" },
    { key: "classrooms", label: "教室" },
    { key: "offices", label: "办公" },
    { key: "publicAreas", label: "公共区域" }
  ];

  const matched = catalogs.find((item) => Array.isArray(locationCatalog[item.key]) && locationCatalog[item.key].includes(code));
  if (matched) {
    return matched.label;
  }

  if (/^[WS]\d{4}/i.test(code)) return "寝室";
  if (/^[A-Z]\d{4}/i.test(code)) return "教室";
  if (code.includes("大厅") || code.includes("泵房") || code.includes("污水站") || code.includes("前厅")) {
    return "公共区域";
  }
  if (code.includes("楼") || code.includes("馆")) {
    return "办公";
  }
  return nextFallback;
}

function formatWechatTime(value) {
  if (!value) return now().replace("T", " ").slice(0, 16);
  return String(value).replace("T", " ").slice(0, 16);
}

function pushNotification(draft, payload = {}) {
  ensureCollections(draft);
  const notification = {
    id: createId("notify"),
    type: payload.type || LOG_TYPE.NOTIFY,
    title: payload.title || "系统通知",
    content: payload.content || "",
    orderId: payload.orderId || "",
    conversationId: payload.conversationId || "",
    accountId: payload.accountId || "",
    userId: payload.userId || "",
    technicianId: payload.technicianId || "",
    channel: payload.channel || TEXT.NOTIFY_CHANNEL,
    createdAt: now(),
    readAt: ""
  };
  draft.notifications.unshift(notification);
  return notification;
}

function listNotificationsForViewer(db, viewer) {
  return sortByDateDesc(
    (db.notifications || []).filter((item) => {
      if (viewer.role === ROLE.ADMIN) return true;
      if (viewer.role === ROLE.USER) {
        return item.accountId === viewer.account.id || item.userId === viewer.user.id;
      }
      return item.accountId === viewer.account.id || item.technicianId === viewer.technician.id;
    })
  );
}

function getReviewDeadlineAt(baseValue, days = 7) {
  const base = new Date(baseValue || now());
  if (Number.isNaN(base.getTime())) {
    return now();
  }
  base.setDate(base.getDate() + days);
  return base.toISOString();
}

function calcEvaluationAverage(criteria = {}) {
  const values = Object.values(criteria)
    .map((value) => Math.max(1, Math.min(5, normalizeInteger(value, 5))))
    .filter(Boolean);
  if (!values.length) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

function normalizeEvaluationRecord(record = {}) {
  if (!record) return null;
  if (record.criteria) {
    const criteria = {
      serviceAttitude: Math.max(1, Math.min(5, normalizeInteger(record.criteria.serviceAttitude, 5))),
      repairQuality: Math.max(1, Math.min(5, normalizeInteger(record.criteria.repairQuality, 5))),
      timeliness: Math.max(1, Math.min(5, normalizeInteger(record.criteria.timeliness, 5))),
      communication: Math.max(1, Math.min(5, normalizeInteger(record.criteria.communication, 5)))
    };
    return {
      criteria,
      tags: Array.isArray(record.tags) ? record.tags.filter(Boolean).slice(0, 8) : [],
      comment: normalizeText(record.comment),
      averageRating: Number(record.averageRating || calcEvaluationAverage(criteria) || 0),
      submittedAt: record.submittedAt || record.createdAt || now(),
      actor: record.actor || ""
    };
  }

  const rating = Math.max(1, Math.min(5, normalizeInteger(record.rating, 5)));
  return {
    criteria: {
      serviceAttitude: rating,
      repairQuality: rating,
      timeliness: rating,
      communication: rating
    },
    tags: [],
    comment: normalizeText(record.comment),
    averageRating: rating,
    submittedAt: record.createdAt || now(),
    actor: record.actor || ""
  };
}

function buildConversationId(reporterAccountId = "", technicianAccountId = "") {
  if (!reporterAccountId || !technicianAccountId) {
    return "";
  }
  return `conv_${reporterAccountId}__${technicianAccountId}`;
}

function findConversationById(db, conversationId = "") {
  return (db.conversations || []).find((item) => item.id === conversationId) || null;
}

function buildConversationMetaFromOrder(order) {
  return {
    id: buildConversationId(order.reporterAccountId, order.assigneeAccountId),
    reporterAccountId: order.reporterAccountId || "",
    reporterName: order.reporterName || "",
    technicianAccountId: order.assigneeAccountId || "",
    technicianId: order.assigneeId || "",
    technicianName: order.assigneeName || ""
  };
}

function ensureConversation(draft, order) {
  ensureCollections(draft);
  const meta = buildConversationMetaFromOrder(order);
  if (!meta.id) {
    return null;
  }

  let conversation = findConversationById(draft, meta.id);
  if (!conversation) {
    conversation = {
      ...meta,
      messages: [],
      createdAt: now(),
      updatedAt: now(),
      lastOrderId: order.id || "",
      lastOrderNo: order.orderNo || ""
    };
    draft.conversations.unshift(conversation);
  } else {
    conversation.reporterName = meta.reporterName || conversation.reporterName || "";
    conversation.technicianName = meta.technicianName || conversation.technicianName || "";
    conversation.technicianId = meta.technicianId || conversation.technicianId || "";
    conversation.lastOrderId = order.id || conversation.lastOrderId || "";
    conversation.lastOrderNo = order.orderNo || conversation.lastOrderNo || "";
    conversation.updatedAt = now();
  }
  conversation.messages = Array.isArray(conversation.messages) ? conversation.messages : [];
  return conversation;
}

function getConversationOrders(db, conversation) {
  if (!conversation) return [];
  return sortByDateDesc(
    (db.workOrders || []).filter((item) =>
      !item.deletedAt &&
      item.reporterAccountId === conversation.reporterAccountId &&
      item.assigneeAccountId === conversation.technicianAccountId
    )
  );
}

function getActiveConversationOrder(db, conversation) {
  const orders = getConversationOrders(db, conversation);
  return orders.find((item) => !isFinishedOrder(item)) || orders[0] || null;
}

function synthesizeConversationFromOrder(order) {
  if (!order || !order.reporterAccountId || !order.assigneeAccountId) {
    return null;
  }
  return {
    ...buildConversationMetaFromOrder(order),
    messages: [],
    createdAt: order.createdAt || now(),
    updatedAt: order.updatedAt || order.createdAt || now(),
    lastOrderId: order.id,
    lastOrderNo: order.orderNo
  };
}

function isChatNotification(item) {
  return Boolean(item) && (item.type === LOG_TYPE.CHAT || item.title === "收到新消息");
}

function listUnreadMessageNotifications(db, viewer, conversationId = "") {
  return listNotificationsForViewer(db, viewer).filter((item) => {
    if (item.readAt || !isChatNotification(item)) return false;
    if (conversationId && item.conversationId !== conversationId) return false;
    return true;
  });
}

function getConversationPeerName(conversation, viewer) {
  if (viewer.role === ROLE.USER) {
    return conversation.technicianName || "当前师傅";
  }
  if (viewer.role === ROLE.TECHNICIAN) {
    return conversation.reporterName || "报修人";
  }
  return conversation.technicianName || conversation.reporterName || "-";
}

function getLastConversationMessage(conversation, order) {
  if (conversation && Array.isArray(conversation.messages) && conversation.messages.length) {
    return conversation.messages[0];
  }
  if (order && Array.isArray(order.messages) && order.messages.length) {
    return order.messages[0];
  }
  return null;
}

function assertCanAccessOrder(db, viewer, order) {
  ensure(order && !order.deletedAt, "工单不存在", 404);
  ensure(viewer, "未登录", 401);

  if (viewer.role === ROLE.ADMIN) {
    return true;
  }

  if (viewer.role === ROLE.USER) {
    ensure(order.reporterAccountId === viewer.account.id, "当前工单不属于你", 403);
    return true;
  }

  if (viewer.role === ROLE.TECHNICIAN) {
    const canAccessMine = order.assigneeId === viewer.technician.id;
    const canAccessPool = canTechnicianSeePoolOrder(db, viewer.technician.id, order);
    ensure(canAccessMine || canAccessPool, "当前工单不属于你", 403);
    return true;
  }

  throw createError(403, "当前账号无权访问该工单");
}

function buildMessageConversations(db, viewer) {
  if (![ROLE.USER, ROLE.TECHNICIAN].includes(viewer.role)) {
    return [];
  }

  const bucket = new Map();
  (db.conversations || []).forEach((conversation) => {
    if (viewer.role === ROLE.USER && conversation.reporterAccountId !== viewer.account.id) return;
    if (viewer.role === ROLE.TECHNICIAN && conversation.technicianId !== viewer.technician.id) return;
    bucket.set(conversation.id, { conversation, fallbackOrder: null });
  });

  const relatedOrders = filterOrdersForViewer(
    db,
    viewer,
    viewer.role === ROLE.TECHNICIAN ? { scope: "mine", tab: "all" } : { tab: "all" }
  );

  relatedOrders.forEach((order) => {
    const conversationId = buildConversationId(order.reporterAccountId, order.assigneeAccountId);
    if (!conversationId) return;
    const current = bucket.get(conversationId);
    if (!current) {
      bucket.set(conversationId, {
        conversation: synthesizeConversationFromOrder(order),
        fallbackOrder: order
      });
      return;
    }
    if (!current.fallbackOrder || new Date(order.updatedAt || order.createdAt || 0) > new Date(current.fallbackOrder.updatedAt || current.fallbackOrder.createdAt || 0)) {
      current.fallbackOrder = order;
    }
  });

  const unreadNotifications = listUnreadMessageNotifications(db, viewer);

  return [...bucket.values()]
    .map(({ conversation, fallbackOrder }) => {
      const liveConversation = findConversationById(db, conversation.id) || conversation;
      const currentOrder = getActiveConversationOrder(db, liveConversation) || fallbackOrder || null;
      const latestMessage = getLastConversationMessage(liveConversation, currentOrder);
      return {
        id: liveConversation.id,
        conversationId: liveConversation.id,
        orderId: currentOrder ? currentOrder.id : "",
        orderNo: currentOrder ? currentOrder.orderNo : liveConversation.lastOrderNo || "",
        title: currentOrder ? currentOrder.title : "",
        peerName: getConversationPeerName(liveConversation, viewer),
        peerSubtitle: currentOrder
          ? [currentOrder.tradeName, formatOrderLocation(currentOrder)].filter(Boolean).join(" · ")
          : "暂无关联中的工单",
        lastMessagePreview: latestMessage
          ? (latestMessage.text || ((latestMessage.images || []).length ? "[图片]" : "暂无消息"))
          : "暂无消息",
        lastMessageAt: latestMessage?.createdAt || currentOrder?.updatedAt || liveConversation.updatedAt || liveConversation.createdAt,
        unreadCount: unreadNotifications.filter((item) => item.conversationId === liveConversation.id).length,
        status: currentOrder?.status || ORDER_STATUS.COMPLETED,
        fee: Number(currentOrder?.fee || 0),
        locationText: currentOrder ? formatOrderLocation(currentOrder) : ""
      };
    })
    .sort((left, right) => new Date(right.lastMessageAt || 0) - new Date(left.lastMessageAt || 0));
}

function markConversationMessagesRead(draft, viewer, conversationId = "") {
  const readAt = now();
  listUnreadMessageNotifications(draft, viewer, conversationId).forEach((item) => {
    const target = (draft.notifications || []).find((entry) => entry.id === item.id);
    if (target) {
      target.readAt = readAt;
    }
  });
}

function markAllConversationMessagesRead(draft, viewer) {
  markConversationMessagesRead(draft, viewer, "");
}

function appendConversationMessage(draft, order, viewer, payload = {}) {
  const text = normalizeText(payload.text);
  const images = normalizeImages(payload.images);
  ensure(text || images.length, "请填写消息内容或上传图片");
  const conversation = ensureConversation(draft, order);
  ensure(conversation, "当前工单尚未建立对话关系");

  const message = {
    id: createId("msg"),
    conversationId: conversation.id,
    orderId: payload.orderId || order.id || "",
    senderRole: viewer.role === ROLE.ADMIN ? ROLE.ADMIN : viewer.role,
    senderName: viewer.role === ROLE.ADMIN ? viewer.admin.name : viewer.displayName,
    senderAccountId: viewer.role === ROLE.ADMIN ? "" : viewer.account.id,
    text,
    images,
    createdAt: now()
  };

  conversation.messages = Array.isArray(conversation.messages) ? conversation.messages : [];
  conversation.messages.unshift(message);
  conversation.updatedAt = now();
  conversation.lastOrderId = order.id || conversation.lastOrderId || "";
  conversation.lastOrderNo = order.orderNo || conversation.lastOrderNo || "";

  order.messages = Array.isArray(order.messages) ? order.messages : [];
  if (!message.orderId || message.orderId === order.id) {
    order.messages.unshift({ ...message });
    appendOrderLog(order, LOG_TYPE.CHAT, message.senderName, text || "发送了图片消息");
  }

  if (viewer.role === ROLE.USER && order.assigneeAccountId) {
    pushNotification(draft, {
      type: LOG_TYPE.CHAT,
      title: "收到新消息",
      content: `${order.orderNo} 收到来自报修人的新消息。`,
      orderId: order.id,
      conversationId: conversation.id,
      accountId: order.assigneeAccountId,
      technicianId: order.assigneeId
    });
  } else if (viewer.role === ROLE.TECHNICIAN && order.reporterAccountId) {
    pushNotification(draft, {
      type: LOG_TYPE.CHAT,
      title: "收到新消息",
      content: `${order.orderNo} 收到来自维修师傅的新消息。`,
      orderId: order.id,
      conversationId: conversation.id,
      accountId: order.reporterAccountId,
      userId: order.reporterRole === "technician" ? "" : order.reporterId
    });
  }

  order.updatedAt = now();
  return { conversation, message };
}

function buildConversationDetail(db, viewer, conversationId = "", preferredOrderId = "") {
  let conversation = findConversationById(db, conversationId);
  let order = preferredOrderId ? findOrder(db, preferredOrderId) : null;
  if (order && !conversation) {
    conversation = synthesizeConversationFromOrder(order);
  }
  if (!conversation && conversationId) {
    const orderFromId = (db.workOrders || []).find((item) => buildConversationId(item.reporterAccountId, item.assigneeAccountId) === conversationId && !item.deletedAt);
    if (orderFromId) {
      order = order || orderFromId;
      conversation = synthesizeConversationFromOrder(orderFromId);
    }
  }
  if (!conversation) {
    throw createError(404, "会话不存在");
  }
  const activeOrder = order || getActiveConversationOrder(db, conversation) || getConversationOrders(db, conversation)[0] || null;
  if (activeOrder) {
    assertCanAccessOrder(db, viewer, activeOrder);
  }
  return {
    conversation: {
      id: conversation.id,
      conversationId: conversation.id,
      peerName: getConversationPeerName(conversation, viewer),
      peerSubtitle: activeOrder ? [activeOrder.orderNo, formatOrderLocation(activeOrder)].filter(Boolean).join(" · ") : "暂无关联工单",
      orderId: activeOrder ? activeOrder.id : "",
      orderNo: activeOrder ? activeOrder.orderNo : conversation.lastOrderNo || "",
      status: activeOrder ? activeOrder.status : "",
      fee: Number(activeOrder?.fee || 0),
      locationText: activeOrder ? formatOrderLocation(activeOrder) : ""
    },
    messages: Array.isArray(conversation.messages) ? conversation.messages : [],
    activeOrder
  };
}

function getPaymentMerchantName(draft) {
  return normalizeText((draft.paymentConfig || {}).merchantName, "校园后勤维修服务");
}

function getPaymentDeadlineAt(baseValue = now(), minutes = PAYMENT_WINDOW_MINUTES) {
  const base = new Date(baseValue || now());
  if (Number.isNaN(base.getTime())) {
    return now();
  }
  base.setMinutes(base.getMinutes() + minutes);
  return base.toISOString();
}

function setOrderFree(draft, order, actorName, note = "0 元工单自动免单，已进入维修中") {
  const paidAt = now();
  syncOrderFees(draft, order, { materialFee: 0, laborFee: 0 });
  order.paymentStatus = PAYMENT_STATUS.FREE;
  order.paymentMethod = "free";
  order.paymentDeadlineAt = "";
  order.paidAt = paidAt;
  order.status = ORDER_STATUS.IN_PROGRESS;
  order.paymentRecord = {
    state: PAYMENT_STATUS.FREE,
    channel: "免单",
    merchantName: getPaymentMerchantName(draft),
    amount: 0,
    paidAt
  };
  markLockedMaterialsConsumed(draft, order);
  appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
}

function setOrderPendingPayment(draft, order, actorName, note = "师傅已提交报价，等待支付", method = "") {
  syncOrderFees(draft, order);
  const deadline = order.paymentDeadlineAt && new Date(order.paymentDeadlineAt).getTime() > Date.now()
    ? order.paymentDeadlineAt
    : getPaymentDeadlineAt(now(), PAYMENT_WINDOW_MINUTES);
  order.status = method === "offline" ? ORDER_STATUS.PENDING_OFFLINE_CONFIRM : ORDER_STATUS.PENDING_PAYMENT;
  order.paymentStatus = method === "offline" ? PAYMENT_STATUS.OFFLINE_PENDING : PAYMENT_STATUS.WAITING;
  order.paymentMethod = method || "";
  order.paymentDeadlineAt = deadline;
  order.paymentRecord = {
    state: order.paymentStatus,
    channel: method === "offline" ? "线下支付" : "微信支付",
    merchantName: getPaymentMerchantName(draft),
    amount: Number(order.fee || 0),
    createdAt: now(),
    expiresAt: deadline
  };
  appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
}

function confirmOrderPaid(draft, order, actorName, channel = "微信支付", note = "") {
  const paidAt = now();
  syncOrderFees(draft, order);
  order.status = ORDER_STATUS.IN_PROGRESS;
  order.paymentStatus = Number(order.fee || 0) > 0 ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.FREE;
  order.paymentMethod = channel.includes("线下") ? "offline" : channel.includes("免单") ? "free" : "online";
  order.paymentDeadlineAt = "";
  order.paidAt = paidAt;
  if (order.paymentMethod === "offline") {
    order.paymentConfirmedAt = paidAt;
  }
  order.paymentRecord = {
    state: order.paymentStatus,
    channel,
    merchantName: getPaymentMerchantName(draft),
    amount: Number(order.fee || 0),
    transactionId: channel.includes("微信") ? createId("pay") : "",
    paidAt
  };
  markLockedMaterialsConsumed(draft, order);
  if (note) {
    appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
  }
}

function markLockedMaterialsConsumed(draft, order, remark = "工单已进入维修中，锁定库存转为正式出库") {
  const consumedAt = now();
  let changed = false;
  getOrderMaterialRequests(draft, order).forEach((requestItem) => {
    if (!requestItem.stockConsumedAt) {
      requestItem.stockConsumedAt = consumedAt;
      requestItem.updatedAt = consumedAt;
      changed = true;
    }
    (draft.stockRecords || []).forEach((record) => {
      if ((requestItem.stockRecordIds || []).includes(record.id) && !record.restoredAt) {
        if (record.stockState !== "consumed") {
          record.stockState = "consumed";
          record.consumedAt = consumedAt;
          changed = true;
        }
        if (!String(record.remark || "").includes("正式出库")) {
          record.remark = `${record.remark || TEXT.ORDER_PICK}；${remark}`;
          changed = true;
        }
      }
    });
  });
  return changed;
}

function restoreLockedMaterialsForOrder(draft, order, reason = "支付超时，库存已回补") {
  let changed = false;
  const requestIds = Array.isArray(order.materialRequestIds) ? order.materialRequestIds : [];
  requestIds.forEach((requestId) => {
    const requestItem = (draft.materialRequests || []).find((item) => item.id === requestId);
    if (!requestItem || requestItem.stockRestoredAt || requestItem.stockConsumedAt) return;
    (requestItem.lines || []).forEach((line) => {
      const material = (draft.materials || []).find((entry) => entry.id === line.materialId);
      if (!material) return;
      material.stock = Number(material.stock || 0) + Number(line.quantity || 0);
      material.updatedAt = now();
      changed = true;
    });
    requestItem.stockRestoredAt = now();
    requestItem.updatedAt = now();
    if (requestItem.status === REQUEST_STATUS.PENDING) {
      requestItem.status = REQUEST_STATUS.CANCELLED;
      requestItem.rejectReason = reason;
    }
    (draft.stockRecords || []).forEach((record) => {
      if (record.requestId === requestItem.id && !record.restoredAt) {
        record.restoredAt = now();
        record.stockState = "restored";
        record.approvalStatus = REQUEST_STATUS.CANCELLED;
        record.remark = `${record.remark || TEXT.ORDER_PICK}；${reason}`;
      }
    });
  });
  return changed;
}

function syncOrderLifecycle(db) {
  ensureCollections(db);
  let changed = false;
  const currentTime = Date.now();
  const currentPaymentConfig = db.paymentConfig || {};
  const nextPaymentConfig = {
    merchantName: normalizeText(currentPaymentConfig.merchantName, "校园后勤维修服务"),
    servicePhone: normalizeText(currentPaymentConfig.servicePhone),
    note: normalizeText(currentPaymentConfig.note, "线上支付完成后工单会自动进入维修中，完工后进入待评价。")
  };
  if (JSON.stringify(currentPaymentConfig) !== JSON.stringify(nextPaymentConfig)) {
    db.paymentConfig = nextPaymentConfig;
    changed = true;
  }

  (db.workOrders || []).forEach((order) => {
    order.messages = Array.isArray(order.messages) ? order.messages : [];
    order.logs = Array.isArray(order.logs) ? order.logs : [];
    order.images = Array.isArray(order.images) ? order.images : [];
    order.completionPhotos = Array.isArray(order.completionPhotos) ? order.completionPhotos : [];
    order.materialRequestIds = Array.isArray(order.materialRequestIds) ? order.materialRequestIds : [];
    const beforeMaterialFee = roundMoney(order.materialFee || 0);
    const beforeLaborFee = roundMoney(order.laborFee || 0);
    const beforeTotalFee = roundMoney(order.fee || 0);
    syncOrderFees(db, order);
    if (
      beforeMaterialFee !== roundMoney(order.materialFee || 0)
      || beforeLaborFee !== roundMoney(order.laborFee || 0)
      || beforeTotalFee !== roundMoney(order.fee || 0)
    ) {
      changed = true;
    }
    if (isQuestionMarkText(order.title)) {
      order.title = [order.locationCode, order.tradeName, "待补录工单"].filter(Boolean).join(" ");
      changed = true;
    }
    if (isQuestionMarkText(order.description)) {
      order.description = "原始报修描述存在编码异常，需联系报修人补录故障详情。";
      changed = true;
    }
    const inferredLocationKind = inferLocationKind(db.locationCatalog || {}, order.locationCode, order.locationKind);
    if (order.locationKind !== inferredLocationKind) {
      order.locationKind = inferredLocationKind;
      if (!order.locationText) {
        order.locationText = [order.regionName, inferredLocationKind, order.locationCode].filter(Boolean).join(" ");
      }
      changed = true;
    }
    order.conversationId = buildConversationId(order.reporterAccountId, order.assigneeAccountId);

    if (order.assigneeAccountId) {
      ensureConversation(db, order);
    }

    if (order.status === "上门中" || order.status === "待材料审批") {
      order.status = ORDER_STATUS.PENDING_QUOTE;
      changed = true;
    }
    if (order.status === "待缴费") {
      order.status = ORDER_STATUS.PENDING_PAYMENT;
      changed = true;
    }
    if (order.paymentStatus === "已提交支付凭证" || order.paymentStatus === "已确认") {
      order.paymentStatus = PAYMENT_STATUS.PAID;
      changed = true;
    }
    if (order.paymentStatus === "免单待确认") {
      order.paymentStatus = PAYMENT_STATUS.FREE;
      changed = true;
    }
    if (order.evaluation) {
      const normalizedEvaluation = normalizeEvaluationRecord(order.evaluation);
      if (JSON.stringify(order.evaluation) !== JSON.stringify(normalizedEvaluation)) {
        order.evaluation = normalizedEvaluation;
        changed = true;
      }
    }
    if (order.status === "待完成确认") {
      order.status = order.evaluation ? ORDER_STATUS.COMPLETED : ORDER_STATUS.WAITING_REVIEW;
      order.closedAt = order.closedAt || order.completedAt || order.updatedAt || now();
      order.reviewDeadlineAt = order.reviewDeadlineAt || getReviewDeadlineAt(order.closedAt, 7);
      if (Number(order.fee || 0) <= 0) {
        order.paymentStatus = PAYMENT_STATUS.FREE;
      } else if (![PAYMENT_STATUS.PAID, PAYMENT_STATUS.FREE].includes(order.paymentStatus)) {
        order.paymentStatus = PAYMENT_STATUS.PAID;
      }
      changed = true;
    }

    if (order.status === ORDER_STATUS.WAITING_REVIEW && order.evaluation) {
      order.status = ORDER_STATUS.COMPLETED;
      changed = true;
    }
    if ((order.status === ORDER_STATUS.WAITING_REVIEW || order.status === ORDER_STATUS.COMPLETED) && !order.reviewDeadlineAt) {
      order.reviewDeadlineAt = getReviewDeadlineAt(order.closedAt || order.completedAt || order.updatedAt || now(), 7);
      changed = true;
    }
    if ((order.status === ORDER_STATUS.WAITING_REVIEW || order.status === ORDER_STATUS.COMPLETED) && Number(order.fee || 0) <= 0 && ![PAYMENT_STATUS.FREE, PAYMENT_STATUS.PAID].includes(order.paymentStatus)) {
      order.paymentStatus = PAYMENT_STATUS.FREE;
      changed = true;
    }
    if (order.status === ORDER_STATUS.WAITING_REVIEW && order.reviewDeadlineAt) {
      const deadline = new Date(order.reviewDeadlineAt).getTime();
      if (!Number.isNaN(deadline) && deadline <= currentTime) {
        order.status = ORDER_STATUS.COMPLETED;
        if (!order.autoCompletedAt) {
          order.autoCompletedAt = now();
          appendOrderLog(order, LOG_TYPE.CLOSE, TEXT.OP_CENTER, "评价超时，系统已自动结单");
        }
        order.closedAt = order.closedAt || order.autoCompletedAt;
        changed = true;
      }
    }

    if ([ORDER_STATUS.PENDING_PAYMENT, ORDER_STATUS.PENDING_OFFLINE_CONFIRM].includes(order.status) && order.paymentDeadlineAt) {
      const deadline = new Date(order.paymentDeadlineAt).getTime();
      const paid = [PAYMENT_STATUS.PAID, PAYMENT_STATUS.FREE].includes(order.paymentStatus);
      if (!paid && !Number.isNaN(deadline) && deadline <= currentTime) {
        const restored = restoreLockedMaterialsForOrder(db, order, "支付超时，库存已回补");
        syncOrderFees(db, order);
        order.status = ORDER_STATUS.CANCELLED;
        order.paymentStatus = PAYMENT_STATUS.TIMEOUT;
        order.closedAt = order.closedAt || now();
        order.updatedAt = now();
        if (!order.autoCancelledAt) {
          order.autoCancelledAt = now();
          appendOrderLog(order, LOG_TYPE.CANCEL, TEXT.OP_CENTER, restored ? "支付超时，工单已作废并回补库存" : "支付超时，工单已作废");
        }
        changed = true;
      }
    }

    if ([ORDER_STATUS.IN_PROGRESS, ORDER_STATUS.WAITING_REVIEW, ORDER_STATUS.COMPLETED].includes(order.status)) {
      if (markLockedMaterialsConsumed(db, order, "工单已进入维修或已完工，库存按正式出库状态补齐")) {
        changed = true;
      }
    }
  });

  (db.stockRecords || []).forEach((record) => {
    const nextState = record.restoredAt ? "restored" : (record.stockState || (record.type === STOCK_TYPE.OUTBOUND ? "locked" : "consumed"));
    if (record.stockState !== nextState) {
      record.stockState = nextState;
      changed = true;
    }
  });

  return changed;
}

function createAccountSession(draft, account, clientType) {
  const role = clientType === CLIENT.TECHNICIAN ? ROLE.TECHNICIAN : ROLE.USER;
  return createSession(draft, {
    role,
    subjectType: "account",
    subjectId: account.id,
    accountId: account.id,
    userId: account.userId || "",
    technicianId: account.technicianId || "",
    clientType,
    displayName: account.name
  });
}

function createAdminSession(draft, admin) {
  return createSession(draft, {
    role: ROLE.ADMIN,
    subjectType: "admin",
    subjectId: admin.id,
    displayName: admin.name
  });
}

function findTradeByName(draft, name = "") {
  return (draft.trades || []).find((item) => item.name === name) || null;
}

function getLastAssignedAt(orders, technicianId) {
  const latest = sortByDateDesc((orders || []).filter((item) => item.assigneeId === technicianId))[0];
  return latest?.dispatchedAt || latest?.acceptedAt || latest?.updatedAt || latest?.createdAt || "";
}

function matchSpecialRoutingRule(draft, order) {
  const text = [order.title, order.description, order.faultTypeLabel, order.faultTypeKey].filter(Boolean).join(" ");
  const rules = ((draft.routingRules || {}).specialKeywords) || {};
  return Object.values(rules).find((rule) => Array.isArray(rule.keywords) && rule.keywords.some((keyword) => text.includes(keyword))) || null;
}

function getDispatchTrade(draft, order) {
  const currentTrade = findTradeById(draft, order.tradeId);
  const specialRule = matchSpecialRoutingRule(draft, order);
  if (specialRule?.mode === "inspect-first" && specialRule.initialTrade) {
    return findTradeByName(draft, specialRule.initialTrade) || currentTrade;
  }
  return currentTrade;
}

function getAssignmentMatches(draft, technicianId, order, targetTrade) {
  const trade = targetTrade || findTradeById(draft, order.tradeId);
  return (draft.regionAssignments || []).filter((item) => {
    if (item.technicianId !== technicianId) return false;
    const regionMatched = item.regionId === order.regionId || item.regionName === "全校" || item.regionId === "region-all";
    const tradeMatched = !trade || !item.tradeId || item.tradeId === trade.id;
    return regionMatched && tradeMatched;
  });
}

function getCandidateTechnicians(draft, order, options = {}) {
  const enabledAccounts = (draft.accounts || []).filter((item) => item.appRole === "technician" && item.enabled && item.technicianId && item.technicianId !== options.excludeTechnicianId);
  const targetTrade = getDispatchTrade(draft, order);
  const tradeMeta = targetTrade || findTradeById(draft, order.tradeId);
  const specialRule = matchSpecialRoutingRule(draft, order);

  const baseCandidates = enabledAccounts
    .map((account) => {
      const technician = findTechnicianById(draft, account.technicianId);
      if (!technician || technician.status === "停用") {
        return null;
      }
      const matches = getAssignmentMatches(draft, technician.id, order, targetTrade);
      const regionMatched = matches.length > 0;
      const tradeMatched = targetTrade
        ? technician.tradeId === targetTrade.id || matches.some((item) => item.tradeId === targetTrade.id || !item.tradeId)
        : technician.tradeId === order.tradeId;
      return {
        ...technician,
        accountId: account.id,
        regionMatched,
        tradeMatched,
        primaryMatched: matches.some((item) => item.isPrimary),
        workload: getWorkload(draft.workOrders || [], technician.id),
        lastAssignedAt: getLastAssignedAt(draft.workOrders || [], technician.id)
      };
    })
    .filter(Boolean);

  if (!baseCandidates.length) {
    return [];
  }

  if (specialRule?.mode === "rotation") {
    const rotationCandidates = baseCandidates.filter((item) => item.tradeId === order.tradeId);
    if (rotationCandidates.length) {
      return rotationCandidates;
    }
  }

  if (tradeMeta?.dispatchMode === "direct" || tradeMeta?.dispatchMode === "transfer-only") {
    const directCandidates = baseCandidates.filter((item) => item.tradeMatched);
    return directCandidates.length ? directCandidates : baseCandidates;
  }

  const matched = baseCandidates.filter((item) => item.regionMatched || item.tradeMatched);
  if (matched.length) {
    return matched;
  }

  return baseCandidates.filter((item) => !targetTrade || item.tradeId === targetTrade.id);
}

function canTechnicianSeePoolOrder(draft, technicianId, order) {
  if (!order || order.deletedAt) return false;
  if (order.assigneeId && order.assigneeId !== technicianId) return false;
  if (order.status === ORDER_STATUS.PENDING_ACCEPT) {
    return order.assigneeId === technicianId;
  }
  if (order.status !== ORDER_STATUS.PENDING_DISPATCH) {
    return false;
  }
  return getCandidateTechnicians(draft, order).some((item) => item.id === technicianId);
}

function assignOrderToTechnician(draft, order, technicianId, options = {}) {
  const technician = findTechnicianById(draft, technicianId);
  ensure(technician, "未找到对应师傅");
  const account = findAccountByTechnicianId(draft, technicianId);
  ensure(account && account.enabled, "该师傅账号不可用");

  order.assigneeId = technician.id;
  order.assigneeName = technician.name;
  order.assigneeAccountId = account.id;
  order.dispatchedAt = now();
  order.updatedAt = now();
  order.status = options.initialStatus || (options.acceptedDirectly ? ORDER_STATUS.IN_PROGRESS : ORDER_STATUS.PENDING_ACCEPT);
  if (options.acceptedDirectly) {
    order.acceptedAt = order.acceptedAt || now();
  }
  order.conversationId = buildConversationId(order.reporterAccountId, order.assigneeAccountId);
  ensureConversation(draft, order);
  appendOrderLog(
    order,
    options.logType || LOG_TYPE.MANUAL_DISPATCH,
    options.actorName || TEXT.OP_CENTER,
    options.message || `${options.logType === LOG_TYPE.SYSTEM_DISPATCH ? "系统" : "后台"}已将工单派给 ${technician.name}`
  );

  if (options.notify !== false) {
    pushNotification(draft, {
      type: LOG_TYPE.NOTIFY,
      title: "收到新工单",
      content: `${order.orderNo} 已派给你，请及时处理。`,
      orderId: order.id,
      conversationId: order.conversationId,
      accountId: account.id,
      technicianId: technician.id
    });
  }

  return { technician, account };
}

function autoDispatchOrder(draft, order, actorName = TEXT.OP_CENTER, options = {}) {
  const autoDispatch = normalizeBoolean((draft.settings || {}).autoDispatch, true);
  if (!autoDispatch) {
    return null;
  }

  const candidates = getCandidateTechnicians(draft, order, options);
  if (!candidates.length) {
    return null;
  }

  const best = findBestTechnician(order, candidates, draft.workOrders || []);
  if (!best) {
    return null;
  }

  assignOrderToTechnician(draft, order, best.id, {
    logType: LOG_TYPE.SYSTEM_DISPATCH,
    actorName,
    message: `系统已根据最新派单规则将工单派给 ${best.name}`
  });

  return best;
}

function filterOrdersForViewer(db, viewer, query = {}) {
  const keyword = String(query.keyword || "").trim();
  const reporterKeyword = String(query.reporterKeyword || "").trim();
  const status = String(query.status || "").trim();
  const technicianId = String(query.technicianId || "").trim();
  const regionId = String(query.regionId || "").trim();
  const tradeId = String(query.tradeId || "").trim();
  const scope = String(query.scope || "mine").trim();
  const tab = String(query.tab || "all").trim();
  const start = parseDateFloor(query.dateFrom);
  const end = parseDateCeil(query.dateTo);

  let list = db.workOrders || [];

  if (viewer.role === ROLE.ADMIN) {
    if (tab === "active") {
      list = list.filter((item) => !item.deletedAt && !isFinishedOrder(item));
    } else if (tab === "completed") {
      list = list.filter((item) => !item.deletedAt && isFinishedOrder(item));
    } else if (tab === "deleted") {
      list = list.filter((item) => item.deletedAt);
    } else {
      list = list.filter((item) => !item.deletedAt);
    }
  } else if (viewer.role === ROLE.USER) {
    list = list.filter((item) => !item.deletedAt && item.reporterAccountId === viewer.account.id);
  } else if (scope === "available") {
    list = list.filter((item) => canTechnicianSeePoolOrder(db, viewer.technician.id, item));
  } else {
    list = list.filter((item) => !item.deletedAt && item.assigneeId === viewer.technician.id);
  }

  const filtered = list.filter((item) => {
    if (status && status !== "全部" && item.status !== status) return false;
    if (technicianId && item.assigneeId !== technicianId) return false;
    if (regionId && item.regionId !== regionId) return false;
    if (tradeId && item.tradeId !== tradeId) return false;
    if ((start || end) && !inDateRange(item.createdAt, start, end)) return false;
    if (reporterKeyword) {
      const matchedReporter = [item.reporterName, item.reporterLoginAccount, item.contact].filter(Boolean).some((value) => String(value).includes(reporterKeyword));
      if (!matchedReporter) return false;
    }
    if (!keyword) return true;
    return [
      item.orderNo,
      item.title,
      item.description,
      item.reporterName,
      item.assigneeName,
      item.regionName,
      item.locationCode,
      item.locationText,
      item.tradeName
    ]
      .filter(Boolean)
      .some((value) => String(value).includes(keyword));
  });

  if (viewer.role === ROLE.TECHNICIAN) {
    const URGENCY_ORDER = { "特急": 0, "紧急": 1, "一般": 2 };
    filtered.sort((left, right) => {
      const lu = URGENCY_ORDER[left.urgency] ?? 99;
      const ru = URGENCY_ORDER[right.urgency] ?? 99;
      if (lu !== ru) return lu - ru;
      return new Date(right.createdAt || 0) - new Date(left.createdAt || 0);
    });
    return filtered.map((item) => decorateOrder(item, db.settings || {}));
  }

  return sortByDateDesc(filtered).map((item) => decorateOrder(item, db.settings || {}));
}

function validateAccountPayload(draft, payload, currentId = "") {
  const appRole = payload.appRole === "technician" ? "technician" : "reporter";
  const name = normalizeText(payload.name);
  ensure(name, "请填写账号姓名");

  if (appRole === "technician") {
    ensure(isValidPhone(payload.phone), "师傅账号必须使用 11 位手机号");
    ensure(normalizeText(payload.tradeId), "请选择工种");
    ensure(findTradeById(draft, payload.tradeId), "工种不存在");
    const duplicate = (draft.accounts || []).find((item) => item.id !== currentId && item.appRole === "technician" && item.phone === normalizeText(payload.phone));
    ensure(!duplicate, "该手机号已存在");
  } else {
    ensure(isValidStudentNo(payload.studentNo), "师生账号必须使用 9 位学号");
    ensure(["student", "teacher"].includes(normalizeText(payload.userType)), "请选择账号类型");
    const duplicate = (draft.accounts || []).find((item) => item.id !== currentId && item.appRole === "reporter" && item.studentNo === normalizeText(payload.studentNo));
    ensure(!duplicate, "该学号已存在");
  }
}

function validateTradePayload(draft, payload, currentId = "") {
  const name = normalizeText(payload.name);
  ensure(name, "请输入工种名称");
  const duplicate = (draft.trades || []).find((item) => item.id !== currentId && item.name === name);
  ensure(!duplicate, "工种名称已存在");
}

function validateRegionPayload(draft, payload, currentId = "") {
  const name = normalizeText(payload.name);
  ensure(name, "请输入区域名称");
  const duplicate = (draft.regions || []).find((item) => item.id !== currentId && item.name === name);
  ensure(!duplicate, "区域名称已存在");
}

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    time: now(),
    port: Number(PORT)
  });
});

app.post("/api/auth/admin-login", (req, res) => {
  try {
    let payload = null;
    updateDb((draft) => {
      ensureCollections(draft);
      const admin = (draft.adminAccounts || []).find((item) => item.username === normalizeText(req.body.username));
      ensure(admin && admin.enabled, "管理员账号不存在或已停用", 401);
      ensure(admin.passwordHash === sha256(String(req.body.password || "")), "管理员账号或密码错误", 401);
      const session = createAdminSession(draft, admin);
      payload = {
        token: session.token,
        viewer: {
          role: ROLE.ADMIN,
          admin: sanitizeAdmin(admin),
          name: admin.name
        }
      };
    });
    res.json(payload);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/auth/password-login", (req, res) => {
  try {
    let payload = null;
    updateDb((draft) => {
      ensureCollections(draft);
      const clientType = resolveClientType(req.body.clientType);
      const loginAccount = normalizeText(req.body.loginAccount);
      // 管理员登录：用 username 在 adminAccounts 中查找
      if (String(req.body.clientType || "").trim() === "admin") {
        const admin = (draft.adminAccounts || []).find(a => a.enabled && a.username === loginAccount);
        ensure(admin, "管理员账号不存在或未启用", 401);
        ensure(admin.passwordHash === sha256(String(req.body.password || "")), "账号或密码错误", 401);
        const session = createAdminSession(draft, admin);
        payload = {
          token: session.token,
          viewer: {
            role: ROLE.ADMIN,
            admin: sanitizeAdmin(admin),
            name: admin.name
          }
        };
        return;
      }
      if (clientType === CLIENT.TECHNICIAN) {
        ensure(isValidPhone(loginAccount), "请输入正确的手机号");
      } else {
        ensure(isValidStudentNo(loginAccount), "请输入 9 位学号");
      }
      const account = findAccountByLogin(draft, clientType, loginAccount);
      ensure(account, `${clientType === CLIENT.TECHNICIAN ? "手机号" : "学号"}不存在或未启用`, 401);
      ensure(account.passwordHash === sha256(String(req.body.password || "")), "账号或密码错误", 401);
      const session = createAccountSession(draft, account, clientType);
      const viewer = buildViewer(draft, session);
      payload = {
        token: session.token,
        viewer: summarizeViewer(viewer),
        defaultPasswordHint: deriveDefaultPassword(account)
      };
    });
    res.json(payload);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/auth/logout", (req, res) => {
  const token = readBearerToken(req);
  updateDb((draft) => {
    clearSession(draft, token);
  });
  res.status(204).end();
});

app.get("/api/auth/me", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  res.json({ viewer: summarizeViewer(context.viewer) });
});

app.post("/api/auth/change-password", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const oldPassword = String(req.body.oldPassword || "");
      const newPassword = String(req.body.newPassword || "");
      ensure(newPassword.length >= 6, "新密码至少 6 位");

      if (viewer.role === ROLE.ADMIN) {
        const admin = (draft.adminAccounts || []).find((item) => item.id === viewer.admin.id);
        ensure(admin && admin.passwordHash === sha256(oldPassword), "当前密码错误", 400);
        admin.passwordHash = sha256(newPassword);
        return { viewer: summarizeViewer(buildViewer(draft, findSession(draft, context.token))) };
      }

      const account = (draft.accounts || []).find((item) => item.id === viewer.account.id);
      ensure(account && account.passwordHash === sha256(oldPassword), "当前密码错误", 400);
      account.passwordHash = sha256(newPassword);
      account.updatedAt = now();
      return { viewer: summarizeViewer(buildViewer(draft, findSession(draft, context.token))) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/auth/update-profile", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const account = (draft.accounts || []).find((item) => item.id === viewer.account.id);
      ensure(account, "账号不存在", 404);
      const phone = String(req.body.phone || "").trim();
      if (phone && !/^1\d{10}$/.test(phone)) {
        throw createError(400, "请输入正确的 11 位手机号");
      }
      account.phone = phone;
      account.updatedAt = now();
      return { viewer: summarizeViewer(buildViewer(draft, findSession(draft, context.token))) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/bootstrap", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  res.json(buildBootstrapPayload(context.db, context.viewer));
});

app.get("/api/guides", (req, res) => {
  const description = normalizeText(req.query.description);
  const tradeId = normalizeText(req.query.tradeId);
  const faultType = normalizeText(req.query.faultType);
  const db = readDb();
  const trade = tradeId ? findTradeById(db, tradeId) : null;
  const tradeName = trade ? trade.name : "";
  res.json({
    items: getGuides(description, tradeName, faultType),
    selfCheckGuide: getSelfCheckGuide(tradeName, faultType, faultType)
  });
});

app.get("/api/self-check-guide", (req, res) => {
  const tradeId = normalizeText(req.query.tradeId);
  const faultType = normalizeText(req.query.faultType);
  const db = readDb();
  const trade = tradeId ? findTradeById(db, tradeId) : null;
  res.json({
    items: getSelfCheckGuide(trade ? trade.name : "", faultType, faultType)
  });
});

app.get("/api/notifications", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  res.json({
    items: listNotificationsForViewer(context.db, context.viewer).slice(0, 50)
  });
});

app.post("/api/notifications/read-all", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      listNotificationsForViewer(draft, viewer).forEach((item) => {
        const target = (draft.notifications || []).find((notification) => notification.id === item.id);
        if (target) {
          target.readAt = now();
        }
      });
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/broadcasts", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  res.json({ items: sortByDateDesc(context.db.broadcasts || []).slice(0, 20) });
});

app.post("/api/broadcasts", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      ensureCollections(draft);
      const title = normalizeText(req.body.title);
      const content = normalizeText(req.body.content);
      ensure(title, "请填写播报标题");
      ensure(content, "请填写播报内容");
      const broadcast = {
        id: createId("broadcast"),
        title,
        content,
        enabled: normalizeBoolean(req.body.enabled, true),
        createdBy: viewer.admin.name,
        createdAt: now(),
        updatedAt: now()
      };
      draft.broadcasts.unshift(broadcast);
      return { broadcast };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/broadcasts/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      ensureCollections(draft);
      const broadcast = (draft.broadcasts || []).find((item) => item.id === req.params.id);
      ensure(broadcast, "播报不存在", 404);
      const title = normalizeText(req.body.title, broadcast.title);
      const content = normalizeText(req.body.content, broadcast.content);
      ensure(title, "请填写播报标题");
      ensure(content, "请填写播报内容");
      broadcast.title = title;
      broadcast.content = content;
      broadcast.enabled = normalizeBoolean(req.body.enabled, broadcast.enabled);
      broadcast.updatedAt = now();
      return { broadcast };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.delete("/api/broadcasts/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    withViewerMutation(context.token, (draft) => {
      draft.broadcasts = (draft.broadcasts || []).filter((item) => item.id !== req.params.id);
      return { success: true };
    });
    res.status(204).end();
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/accounts", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  const { page, pageSize } = getPagination(req.query);
  const list = listSerializedAccounts(context.db, req.query);
  res.json({
    ...paginate(list, page, pageSize)
  });
});

app.post("/api/accounts", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft) => {
      ensureCollections(draft);
      validateAccountPayload(draft, req.body);
      const account = upsertAccount(draft, req.body);
      return { account: serializeAccount(account, draft) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/accounts/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft) => {
      const current = (draft.accounts || []).find((item) => item.id === req.params.id);
      ensure(current, "账号不存在", 404);
      validateAccountPayload(draft, { ...current, ...req.body }, current.id);
      const account = upsertAccount(draft, { ...current, ...req.body }, current.id);
      return { account: serializeAccount(account, draft) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/trades", (req, res) => {
  const db = readDb();
  res.json({ items: db.trades || [] });
});

app.post("/api/trades", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      ensureCollections(draft);
      validateTradePayload(draft, req.body);
      const trade = {
        id: createId("trade"),
        name: normalizeText(req.body.name),
        description: normalizeText(req.body.description),
        enabled: normalizeBoolean(req.body.enabled, true),
        createdAt: now(),
        updatedAt: now()
      };
      draft.trades.unshift(trade);
      return { trade };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/trades/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const trade = findTradeById(draft, req.params.id);
      ensure(trade, "工种不存在", 404);
      validateTradePayload(draft, { ...trade, ...req.body }, trade.id);
      trade.name = normalizeText(req.body.name, trade.name);
      trade.description = normalizeText(req.body.description, trade.description);
      trade.enabled = normalizeBoolean(req.body.enabled, trade.enabled);
      trade.updatedAt = now();

      (draft.accounts || []).forEach((item) => {
        if (item.tradeId === trade.id) {
          item.tradeName = trade.name;
        }
      });
      (draft.technicians || []).forEach((item) => {
        if (item.tradeId === trade.id) {
          item.tradeName = trade.name;
        }
      });
      (draft.regionAssignments || []).forEach((item) => {
        if (item.tradeId === trade.id) {
          item.tradeName = trade.name;
        }
      });
      return { trade };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/regions", (req, res) => {
  const db = readDb();
  res.json({ items: db.regions || [] });
});

app.post("/api/regions", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      ensureCollections(draft);
      validateRegionPayload(draft, req.body);
      const region = {
        id: createId("region"),
        name: normalizeText(req.body.name),
        campus: normalizeText(req.body.campus, "主校区"),
        enabled: normalizeBoolean(req.body.enabled, true),
        sort: normalizeInteger(req.body.sort, draft.regions.length + 1),
        createdAt: now(),
        updatedAt: now()
      };
      draft.regions.push(region);
      return { region };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/regions/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const region = findRegionById(draft, req.params.id);
      ensure(region, "区域不存在", 404);
      validateRegionPayload(draft, { ...region, ...req.body }, region.id);
      region.name = normalizeText(req.body.name, region.name);
      region.campus = normalizeText(req.body.campus, region.campus);
      region.enabled = normalizeBoolean(req.body.enabled, region.enabled);
      region.sort = normalizeInteger(req.body.sort, region.sort || 1);
      region.updatedAt = now();
      (draft.regionAssignments || []).forEach((item) => {
        if (item.regionId === region.id) {
          item.regionName = region.name;
        }
      });
      return { region };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/region-assignments", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  res.json({ items: context.db.regionAssignments || [] });
});

app.post("/api/region-assignments", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const technician = findTechnicianById(draft, normalizeText(req.body.technicianId));
      const region = findRegionById(draft, normalizeText(req.body.regionId));
      ensure(technician, "师傅不存在");
      ensure(region, "区域不存在");
      const tradeId = normalizeText(req.body.tradeId);
      const trade = tradeId ? findTradeById(draft, tradeId) : null;
      ensure(!tradeId || trade, "工种不存在");
      const assignment = {
        id: createId("assign"),
        technicianId: technician.id,
        technicianName: technician.name,
        regionId: region.id,
        regionName: region.name,
        tradeId: trade ? trade.id : "",
        tradeName: trade ? trade.name : "",
        isPrimary: normalizeBoolean(req.body.isPrimary, true),
        note: normalizeText(req.body.note),
        createdAt: now(),
        updatedAt: now()
      };
      draft.regionAssignments.unshift(assignment);
      return { assignment };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/region-assignments/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const assignment = (draft.regionAssignments || []).find((item) => item.id === req.params.id);
      ensure(assignment, "负责关系不存在", 404);
      const technician = findTechnicianById(draft, normalizeText(req.body.technicianId, assignment.technicianId));
      const region = findRegionById(draft, normalizeText(req.body.regionId, assignment.regionId));
      ensure(technician, "师傅不存在");
      ensure(region, "区域不存在");
      const tradeId = normalizeText(req.body.tradeId, assignment.tradeId);
      const trade = tradeId ? findTradeById(draft, tradeId) : null;
      ensure(!tradeId || trade, "工种不存在");
      assignment.technicianId = technician.id;
      assignment.technicianName = technician.name;
      assignment.regionId = region.id;
      assignment.regionName = region.name;
      assignment.tradeId = trade ? trade.id : "";
      assignment.tradeName = trade ? trade.name : "";
      assignment.isPrimary = normalizeBoolean(req.body.isPrimary, assignment.isPrimary);
      assignment.note = normalizeText(req.body.note, assignment.note);
      assignment.updatedAt = now();
      return { assignment };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.delete("/api/region-assignments/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    withViewerMutation(context.token, (draft) => {
      draft.regionAssignments = (draft.regionAssignments || []).filter((item) => item.id !== req.params.id);
      return { success: true };
    });
    res.status(204).end();
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/settings", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const currentSettings = draft.settings || {};
      draft.settings = {
        ...currentSettings,
        autoDispatch: normalizeBoolean(req.body.autoDispatch, currentSettings.autoDispatch ?? true),
        responseSlaMinutes: normalizePositiveNumber(currentSettings.responseSlaMinutes, 30),
        urgentResponseSlaMinutes: normalizePositiveNumber(currentSettings.urgentResponseSlaMinutes, 15)
      };
      return { settings: draft.settings };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/payment-config", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const current = draft.paymentConfig || {};
      draft.paymentConfig = {
        merchantName: normalizeText(req.body.merchantName, current.merchantName || "校园后勤维修服务"),
        servicePhone: normalizeText(req.body.servicePhone, current.servicePhone || ""),
        note: normalizeText(req.body.note, current.note || "用户支付成功后，工单会自动进入待评价状态。")
      };
      return { paymentConfig: draft.paymentConfig };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/materials", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.TECHNICIAN]);
  if (!context) return;
  res.json({ items: annotateMaterials(context.db) });
});

app.post("/api/materials", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const supplierRef = resolveSupplierRef(draft, req.body);
      const material = {
        id: createId("mat"),
        name: normalizeText(req.body.name) || TEXT.NEW_MATERIAL,
        model: normalizeText(req.body.model),
        unit: normalizeText(req.body.unit, TEXT.UNIT_DEFAULT),
        price: normalizePositiveNumber(req.body.price, 0),
        categoryId: normalizeText(req.body.categoryId),
        supplierId: supplierRef.supplierId,
        supplierName: supplierRef.supplierName,
        stock: normalizePositiveNumber(req.body.stock, 0),
        minStock: normalizePositiveNumber(req.body.minStock, 0),
        maxStock: normalizePositiveNumber(req.body.maxStock, 100),
        createdAt: now(),
        updatedAt: now()
      };
      draft.materials.unshift(material);
      return { material: annotateMaterials(draft).find((item) => item.id === material.id) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.put("/api/materials/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft) => {
      const material = (draft.materials || []).find((item) => item.id === req.params.id);
      ensure(material, "物料不存在", 404);
      const supplierRef = resolveSupplierRef(draft, req.body, material);
      material.name = normalizeText(req.body.name, material.name);
      material.model = normalizeText(req.body.model, material.model);
      material.unit = normalizeText(req.body.unit, material.unit || TEXT.UNIT_DEFAULT);
      material.price = normalizePositiveNumber(req.body.price, material.price || 0);
      material.categoryId = normalizeText(req.body.categoryId, material.categoryId);
      material.supplierId = supplierRef.supplierId;
      material.supplierName = supplierRef.supplierName;
      material.stock = normalizePositiveNumber(req.body.stock, material.stock || 0);
      material.minStock = normalizePositiveNumber(req.body.minStock, material.minStock || 0);
      material.maxStock = normalizePositiveNumber(req.body.maxStock, material.maxStock || 100);
      material.updatedAt = now();
      return { material: annotateMaterials(draft).find((item) => item.id === material.id) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/materials/inbound", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const material = (draft.materials || []).find((item) => item.id === normalizeText(req.body.materialId));
      ensure(material, "物料不存在");
      const supplierRef = resolveSupplierRef(draft, req.body, material);
      const quantity = normalizePositiveNumber(req.body.quantity, 0);
      ensure(quantity > 0, "入库数量必须大于 0");
      material.stock = normalizePositiveNumber(material.stock, 0) + quantity;
      material.supplierId = supplierRef.supplierId;
      material.supplierName = supplierRef.supplierName;
      material.updatedAt = now();
      draft.stockRecords.unshift({
        id: createId("stock"),
        materialId: material.id,
        materialName: material.name,
        type: STOCK_TYPE.INBOUND,
        quantity,
        unitPrice: normalizePositiveNumber(req.body.price, material.price || 0),
        supplierId: supplierRef.supplierId,
        supplierName: supplierRef.supplierName,
        remark: normalizeText(req.body.remark, TEXT.PURCHASE),
        operator: viewer.admin.name,
        stockState: "consumed",
        createdAt: now()
      });
      return { material: annotateMaterials(draft).find((item) => item.id === material.id) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/materials/outbound", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const material = (draft.materials || []).find((item) => item.id === normalizeText(req.body.materialId));
      ensure(material, "物料不存在");
      const quantity = normalizePositiveNumber(req.body.quantity, 0);
      ensure(quantity > 0, "出库数量必须大于 0");
      ensure(Number(material.stock || 0) >= quantity, "当前库存不足");
      material.stock = Number(material.stock || 0) - quantity;
      material.updatedAt = now();
      draft.stockRecords.unshift({
        id: createId("stock"),
        materialId: material.id,
        materialName: material.name,
        type: STOCK_TYPE.OUTBOUND,
        quantity,
        unitPrice: normalizePositiveNumber(req.body.price, material.price || 0),
        supplierId: material.supplierId || "",
        supplierName: material.supplierName || "校园后勤物资中心",
        remark: normalizeText(req.body.reason, "手工出库"),
        operator: viewer.admin.name,
        orderId: "",
        orderNo: "",
        stockState: "consumed",
        createdAt: now()
      });
      return { material: annotateMaterials(draft).find((item) => item.id === material.id) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/work-orders", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  const { page, pageSize } = getPagination(req.query);
  const list = filterOrdersForViewer(context.db, context.viewer, req.query);
  res.json({
    ...paginate(list, page, pageSize),
    summary: {
      active: list.filter((item) => !isFinishedOrder(item)).length,
      completed: list.filter((item) => isFinishedOrder(item)).length,
      deleted: list.filter((item) => item.deletedAt).length
    }
  });
});

app.get("/api/work-orders/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  const order = findOrder(context.db, req.params.id);
  if (!order) {
    res.status(404).json({ message: "工单不存在" });
    return;
  }
  try {
    assertCanAccessOrder(context.db, context.viewer, order);
    res.json({ order: decorateOrder(order, context.db.settings || {}) });
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      ensureCollections(draft);
      const trade = findTradeById(draft, normalizeText(req.body.tradeId));
      const region = findRegionById(draft, normalizeText(req.body.regionId));
      const locationCode = normalizeText(req.body.locationCode);
      const locationKind = inferLocationKind(draft.locationCatalog || {}, locationCode, normalizeText(req.body.locationKind));
      ensure(trade, "请选择工种");
      ensure(region, "请选择区域");
      ensure(normalizeText(req.body.title), "请填写报修标题");
      ensure(locationCode, "请选择具体地点");
      ensure(normalizeText(req.body.description), "请填写报修描述");
      ensure(normalizeText(req.body.contact), "请填写联系电话");

      const faultTypeKey = normalizeText(req.body.faultTypeKey);
      const faultTypeLabel = normalizeText(req.body.faultTypeLabel);
      const smartGuides = getGuides(normalizeText(req.body.description), trade.name, faultTypeLabel || faultTypeKey);
      const urgency = inferUrgency({
        title: normalizeText(req.body.title),
        description: normalizeText(req.body.description),
        faultTypeKey,
        faultTypeLabel,
        tradeName: trade.name
      });
      const order = {
        id: createId("order"),
        orderNo: createOrderNo(draft),
        reporterId: viewer.role === ROLE.USER ? viewer.user.id : viewer.technician.id,
        reporterAccountId: viewer.account.id,
        reporterName: viewer.displayName,
        reporterRole: viewer.role === ROLE.USER ? viewer.account.userType : "technician",
        reporterLoginAccount: getLoginAccount(viewer.account),
        source: viewer.role === ROLE.TECHNICIAN ? TEXT.SOURCE_TECHNICIAN : TEXT.SOURCE_REPORTER,
        title: normalizeText(req.body.title),
        tradeId: trade.id,
        tradeName: trade.name,
        faultTypeKey,
        faultTypeLabel,
        urgency,
        regionId: region.id,
        regionName: region.name,
        locationKind,
        locationCode,
        locationText: normalizeText(req.body.locationText) || [region.name, locationKind, locationCode].filter(Boolean).join(" "),
        description: normalizeText(req.body.description),
        contact: normalizeText(req.body.contact),
        images: normalizeImages(req.body.images),
        completionPhotos: [],
        messages: [],
        logs: [],
        materialRequestIds: [],
        smartGuides,
        assigneeId: "",
        assigneeName: "",
        assigneeAccountId: "",
        conversationId: "",
        status: ORDER_STATUS.PENDING_DISPATCH,
        materialsFree: false,
        materialFee: 0,
        laborFee: normalizePositiveNumber(req.body.fee, 0),
        fee: normalizePositiveNumber(req.body.fee, 0),
        paymentStatus: PAYMENT_STATUS.NOT_STARTED,
        paymentMethod: "",
        paymentDeadlineAt: "",
        paymentRecord: null,
        paidAt: "",
        paymentConfirmedAt: "",
        repairSummary: "",
        createdAt: now(),
        updatedAt: now(),
        dispatchedAt: "",
        acceptedAt: "",
        completedAt: "",
        closedAt: "",
        reviewDeadlineAt: "",
        autoCancelledAt: "",
        deletedAt: "",
        deletedBy: "",
        deletedReason: "",
        evaluation: null
      };

      appendOrderLog(order, LOG_TYPE.SUBMIT, viewer.displayName, `${order.source}已提交工单，系统判定紧急程度为 ${urgency}`);
      draft.workOrders.unshift(order);

      if (viewer.role === ROLE.TECHNICIAN) {
        assignOrderToTechnician(draft, order, viewer.technician.id, {
          acceptedDirectly: true,
          notify: false,
          initialStatus: ORDER_STATUS.IN_PROGRESS,
          logType: LOG_TYPE.ACCEPT,
          actorName: viewer.displayName,
          message: "师傅已创建自主报修工单并直接进入维修中"
        });
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.paymentMethod = "free";
        order.paidAt = now();
        order.paymentRecord = {
          state: PAYMENT_STATUS.FREE,
          channel: "内部工单",
          merchantName: getPaymentMerchantName(draft),
          amount: 0,
          paidAt: order.paidAt
        };
      } else {
        autoDispatchOrder(draft, order, TEXT.OP_CENTER);
      }

      pushNotification(draft, {
        type: LOG_TYPE.NOTIFY,
        title: "报修单已创建",
        content: `${order.orderNo} 已提交成功${order.assigneeName ? `，当前负责人：${order.assigneeName}` : "，等待派单中"}`,
        orderId: order.id,
        conversationId: order.conversationId,
        accountId: viewer.account.id,
        userId: viewer.role === ROLE.USER ? viewer.user.id : "",
        technicianId: viewer.role === ROLE.TECHNICIAN ? viewer.technician.id : ""
      });

      return {
        order: decorateOrder(order, draft.settings || {}),
        smartGuides
      };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/dispatch", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(normalizeText(req.body.technicianId), "请选择派单师傅");
      assignOrderToTechnician(draft, order, normalizeText(req.body.technicianId), {
        logType: LOG_TYPE.MANUAL_DISPATCH,
        actorName: viewer.admin.name,
        message: `${viewer.admin.name} 已手动派单`
      });
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/cancel", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.reporterAccountId === viewer.account.id, "当前工单不属于你", 403);
      ensure([ORDER_STATUS.PENDING_DISPATCH, ORDER_STATUS.PENDING_ACCEPT].includes(order.status) && !order.acceptedAt, "当前工单已被接单，不能取消");
      order.status = ORDER_STATUS.CANCELLED;
      order.paymentStatus = PAYMENT_STATUS.CANCELLED;
      order.closedAt = now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.CANCEL, viewer.displayName, normalizeText(req.body.note, "报修人已在接单前取消工单"));
      if (order.assigneeAccountId) {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单已取消",
          content: `${order.orderNo} 已被报修人取消，无需继续处理。`,
          orderId: order.id,
          accountId: order.assigneeAccountId,
          technicianId: order.assigneeId
        });
      }
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/accept", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(canTechnicianSeePoolOrder(draft, viewer.technician.id, order) || order.assigneeId === viewer.technician.id, "当前工单不可接单", 403);

      if (!order.assigneeId || order.assigneeId !== viewer.technician.id) {
        assignOrderToTechnician(draft, order, viewer.technician.id, {
          notify: false,
          logType: LOG_TYPE.ACCEPT,
          actorName: viewer.displayName,
          message: viewer.displayName + " 已从待接单列表自主接单"
        });
      }

      order.status = order.reporterRole === "technician" ? ORDER_STATUS.ACCEPTED : ORDER_STATUS.PENDING_QUOTE;
      order.acceptedAt = order.acceptedAt || now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.ACCEPT, viewer.displayName, order.reporterRole === "technician" ? "师傅已接单，待填写维修费用" : "师傅已接单，进入报价与备料阶段");
      if (order.reporterAccountId && order.reporterRole !== "technician") {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单已接单",
          content: order.orderNo + " 已由 " + viewer.displayName + " 接单，正在生成维修报价。",
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.reporterAccountId,
          userId: order.reporterId
        });
      }
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/reject", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.assigneeId === viewer.technician.id, "当前工单不属于你", 403);
      ensure([ORDER_STATUS.PENDING_ACCEPT, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PENDING_QUOTE].includes(order.status), "当前阶段不能拒单", 400);

      const previousName = order.assigneeName;
      order.assigneeId = "";
      order.assigneeName = "";
      order.assigneeAccountId = "";
      order.conversationId = "";
      order.status = ORDER_STATUS.PENDING_DISPATCH;
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.REJECT, viewer.displayName, normalizeText(req.body.reason) || `${previousName} 已拒单`);

      const nextTechnician = autoDispatchOrder(draft, order, TEXT.OP_CENTER, { excludeTechnicianId: viewer.technician.id });
      if (!nextTechnician) {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单退回待派单",
          content: `${order.orderNo} 已被 ${viewer.displayName} 拒单，等待重新派单。`,
          orderId: order.id
        });
      }
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/progress", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.assigneeId === viewer.technician.id, "当前工单不属于你", 403);
      appendOrderLog(order, LOG_TYPE.PROGRESS, viewer.displayName, "当前流程已改为自动状态流转，无需手动更新状态");
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/price", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      if (viewer.role === ROLE.TECHNICIAN) {
        ensure(order.assigneeId === viewer.technician.id, "当前工单不属于你", 403);
      }
      ensure(![ORDER_STATUS.WAITING_REVIEW, ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED].includes(order.status), "当前工单暂不可改价");

      const actorName = viewer.role === ROLE.ADMIN ? viewer.admin.name : viewer.displayName;
      const materialsFree = Boolean(req.body.materialsFree || req.body.materialFree);
      const nextMaterialFee = req.body.materialFee !== undefined
        ? roundMoney(req.body.materialFee)
        : materialsFree
          ? 0
          : calculateOrderMaterialFee(draft, order);
      const requestedTotalFee = req.body.fee !== undefined ? roundMoney(req.body.fee) : null;
      const nextLaborFee = req.body.laborFee !== undefined
        ? roundMoney(req.body.laborFee)
        : requestedTotalFee === null
          ? roundMoney(order.laborFee || 0)
          : roundMoney(Math.max(0, requestedTotalFee - nextMaterialFee));
      syncOrderFees(draft, order, {
        materialFee: nextMaterialFee,
        laborFee: nextLaborFee,
        materialsFree
      });
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.PRICE, actorName, normalizeText(req.body.note) || (`工单价格调整为：材料费 ${order.materialFee} 元，人工费 ${order.laborFee} 元，总费用 ${order.fee} 元`));

      if (order.reporterRole === "technician") {
        order.status = ORDER_STATUS.IN_PROGRESS;
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.paymentMethod = "free";
      } else {
        setOrderPendingPayment(draft, order, actorName, "师傅已提交维修报价，等待支付");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单待支付",
          content: `${order.orderNo} 已生成维修费用 ${order.fee} 元，请在 ${formatPaymentWindowText()} 内完成支付。`,
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.reporterAccountId,
          userId: order.reporterRole === "technician" ? "" : order.reporterId
        });
      }

      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/complete", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.assigneeId === viewer.technician.id, "当前工单不属于你", 403);
      ensure(order.status === ORDER_STATUS.IN_PROGRESS || order.reporterRole === "technician", "当前阶段不能提交完工", 400);

      order.repairSummary = normalizeText(req.body.note, order.repairSummary || "已完成维修处理");
      order.completionPhotos = normalizeImages(req.body.images);
      order.completedAt = now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.COMPLETE, viewer.displayName, order.repairSummary || "师傅已提交完工");

      if (order.reporterRole === "technician") {
        order.status = ORDER_STATUS.COMPLETED;
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.closedAt = order.completedAt;
      } else {
        order.status = ORDER_STATUS.WAITING_REVIEW;
        order.closedAt = order.completedAt;
        order.reviewDeadlineAt = getReviewDeadlineAt(order.closedAt, 7);
      }

      if (order.reporterAccountId && order.reporterRole !== "technician") {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单已完工",
          content: `${order.orderNo} 已完工，请及时查看维修结果并评价。`,
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.reporterAccountId,
          userId: order.reporterId
        });
      }
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/payment", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      if (viewer.role === ROLE.USER) {
        ensure(order.reporterAccountId === viewer.account.id, "当前工单不属于你", 403);
      }
      ensure(order.reporterRole !== "technician", "内部工单无需支付", 400);
      const action = normalizeText(req.body.action, "pay");

      if (action === "pay") {
        ensure(viewer.role === ROLE.USER, "仅师生端可发起支付", 403);
        ensure(order.status === ORDER_STATUS.PENDING_PAYMENT, "当前工单暂不可线上支付");
        throw createError(400, "请通过微信支付接口完成支付");
      } else if (action === "offline") {
        ensure(viewer.role === ROLE.USER, "仅师生端可选择线下支付", 403);
        ensure(order.status === ORDER_STATUS.PENDING_PAYMENT, "当前工单暂不可切换线下支付", 400);
        ensure(Number(order.fee || 0) > 0, "0 元工单无需支付");
        setOrderPendingPayment(draft, order, viewer.displayName, "报修人选择线下支付，等待后台确认", "offline");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单待线下确认",
          content: `${order.orderNo} 已选择线下支付，请后台确认到账后再进入维修。`,
          orderId: order.id,
          conversationId: order.conversationId
        });
      } else if (action === "confirm-offline") {
        ensure(viewer.role === ROLE.ADMIN, "仅后台可确认线下支付", 403);
        ensure(order.status === ORDER_STATUS.PENDING_OFFLINE_CONFIRM, "当前工单不在线下确认阶段", 400);
        confirmOrderPaid(draft, order, viewer.admin.name, "线下支付（后台确认）", normalizeText(req.body.note, "后台已确认线下支付到账，工单进入维修中"));
        if (order.assigneeAccountId) {
          pushNotification(draft, {
            type: LOG_TYPE.NOTIFY,
            title: "线下支付已确认",
            content: `${order.orderNo} 已确认到账，可开始维修。`,
            orderId: order.id,
            conversationId: order.conversationId,
            accountId: order.assigneeAccountId,
            technicianId: order.assigneeId
          });
        }
      } else if (action === "waive") {
        ensure(viewer.role === ROLE.ADMIN, "仅后台可设置免单", 403);
        syncOrderFees(draft, order, { materialFee: 0, laborFee: 0 });
        setOrderFree(draft, order, viewer.admin.name, normalizeText(req.body.note, "后台已设为 0 元工单，直接进入维修中"));
      } else {
        throw createError(400, "不支持的支付动作");
      }

      order.updatedAt = now();
      return { order: decorateOrder(order, draft.settings || {}), payment: order.paymentRecord || null };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/close", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure([ORDER_STATUS.WAITING_REVIEW, ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED].includes(order.status), "当前工单暂不可归档");
      order.status = ORDER_STATUS.COMPLETED;
      order.closedAt = order.closedAt || now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.CLOSE, viewer.admin.name, normalizeText(req.body.note, "后台已将工单归档为已完成"));
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/evaluate", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.reporterAccountId === viewer.account.id, "当前工单不属于你", 403);
      ensure([ORDER_STATUS.WAITING_REVIEW, ORDER_STATUS.COMPLETED].includes(order.status), "工单暂不可评价");
      const criteria = {
        serviceAttitude: Math.max(1, Math.min(5, normalizeInteger(req.body.criteria?.serviceAttitude, 5))),
        repairQuality: Math.max(1, Math.min(5, normalizeInteger(req.body.criteria?.repairQuality, 5))),
        timeliness: Math.max(1, Math.min(5, normalizeInteger(req.body.criteria?.timeliness, 5))),
        communication: Math.max(1, Math.min(5, normalizeInteger(req.body.criteria?.communication, 5)))
      };
      const tags = Array.isArray(req.body.tags) ? req.body.tags.map((item) => normalizeText(item)).filter(Boolean).slice(0, 8) : [];
      order.evaluation = {
        criteria,
        tags,
        comment: normalizeText(req.body.comment),
        averageRating: calcEvaluationAverage(criteria),
        submittedAt: now(),
        actor: viewer.displayName
      };
      order.status = ORDER_STATUS.COMPLETED;
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.EVALUATE, viewer.displayName, order.evaluation.comment || ("提交了 " + order.evaluation.averageRating + " 星综合评价"));
      if (order.assigneeAccountId) {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单收到评价",
          content: order.orderNo + " 收到了 " + order.evaluation.averageRating + " 星评价。",
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.assigneeAccountId,
          technicianId: order.assigneeId
        });
      }
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/messages", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      assertCanAccessOrder(draft, viewer, order);
      appendConversationMessage(draft, order, viewer, {
        orderId: order.id,
        text: req.body.text,
        images: req.body.images
      });
      return { order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/work-orders/:id/messages/read", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      assertCanAccessOrder(draft, viewer, order);
      markConversationMessagesRead(draft, viewer, buildConversationId(order.reporterAccountId, order.assigneeAccountId));
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/messages", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  const items = buildMessageConversations(context.db, context.viewer);
  res.json({
    items,
    summary: {
      unreadCount: items.reduce((sum, item) => sum + Number(item.unreadCount || 0), 0),
      conversationCount: items.length
    }
  });
});

app.post("/api/messages/read-all", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      markAllConversationMessagesRead(draft, viewer);
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/messages/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const detail = buildConversationDetail(context.db, context.viewer, req.params.id, normalizeText(req.query.orderId));
    res.json(detail);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/messages/:id/read", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      markConversationMessagesRead(draft, viewer, req.params.id);
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/messages/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const preferredOrderId = normalizeText(req.body.orderId);
      const detail = buildConversationDetail(draft, viewer, req.params.id, preferredOrderId);
      ensure(detail.activeOrder, "当前会话暂无可发送消息的工单", 400);
      appendConversationMessage(draft, detail.activeOrder, viewer, {
        orderId: detail.activeOrder.id,
        text: req.body.text,
        images: req.body.images
      });
      return buildConversationDetail(draft, viewer, req.params.id, detail.activeOrder.id);
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.delete("/api/work-orders/:id", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, req.params.id);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      order.deletedAt = now();
      order.deletedBy = viewer.admin.name;
      order.deletedReason = normalizeText(req.body && req.body.reason, "后台手动删除");
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.DELETE, viewer.admin.name, order.deletedReason);
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/material-requests", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.TECHNICIAN]);
  if (!context) return;
  const list = context.viewer.role === ROLE.ADMIN
    ? sortByDateDesc(context.db.materialRequests || [], "updatedAt")
    : sortByDateDesc((context.db.materialRequests || []).filter((item) => item.technicianId === context.viewer.technician.id), "updatedAt");
  res.json({ items: list.slice(0, 100) });
});

app.post("/api/material-requests", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      ensureCollections(draft);
      const order = findOrder(draft, normalizeText(req.body.orderId));
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.assigneeId === viewer.technician.id, "当前工单不属于你", 403);
      ensure(![ORDER_STATUS.WAITING_REVIEW, ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED].includes(order.status), "当前工单不能继续申领物料");
      const lines = Array.isArray(req.body.lines) ? req.body.lines : [];
      ensure(lines.length > 0, "请至少选择一项物料");

      const stockRecordIds = [];
      const normalizedLines = lines.map((item) => {
        const material = (draft.materials || []).find((entry) => entry.id === normalizeText(item.materialId));
        ensure(material, "存在无效的物料");
        const quantity = normalizePositiveNumber(item.quantity, 0);
        ensure(quantity > 0, "申领数量必须大于 0");
        ensure(Number(material.stock || 0) >= quantity, `${material.name} 库存不足`);
        material.stock = Number(material.stock || 0) - quantity;
        material.updatedAt = now();
        const stockRecordId = createId("stock");
        stockRecordIds.push(stockRecordId);
        draft.stockRecords.unshift({
          id: stockRecordId,
          requestId: "",
          materialId: material.id,
          materialName: material.name,
          type: STOCK_TYPE.OUTBOUND,
          quantity,
          unitPrice: Number(material.price || 0),
          supplierId: material.supplierId || "",
          supplierName: material.supplierName || ((draft.suppliers || []).find((entry) => entry.id === material.supplierId) || {}).name || "校园后勤物资中心",
          remark: "工单领料锁库，待出库审核",
          approvalStatus: REQUEST_STATUS.PENDING,
          operator: viewer.displayName,
          orderId: order.id,
          orderNo: order.orderNo,
          createdAt: now(),
          stockState: "locked",
          consumedAt: "",
          restoredAt: ""
        });
        return {
          id: createId("line"),
          materialId: material.id,
          materialName: material.name,
          model: material.model,
          unit: material.unit,
          quantity,
          unitPrice: material.price,
          totalPrice: Number((quantity * Number(material.price || 0)).toFixed(2))
        };
      });

      const totalMaterialPrice = Number(normalizedLines.reduce((sum, line) => sum + Number(line.totalPrice || 0), 0).toFixed(2));
      const requestItem = {
        id: createId("req"),
        orderId: order.id,
        orderNo: order.orderNo,
        technicianId: viewer.technician.id,
        technicianName: viewer.displayName,
        status: REQUEST_STATUS.PENDING,
        reason: normalizeText(req.body.reason, "工单维修领料"),
        lines: normalizedLines,
        totalAmount: totalMaterialPrice,
        stockRecordIds,
        stockLockedAt: now(),
        stockRestoredAt: "",
        createdAt: now(),
        updatedAt: now(),
        handledAt: "",
        handledBy: "",
        rejectReason: ""
      };

      draft.materialRequests.unshift(requestItem);
      draft.stockRecords.forEach((record) => {
        if (stockRecordIds.includes(record.id)) {
          record.requestId = requestItem.id;
        }
      });
      order.materialRequestIds = Array.isArray(order.materialRequestIds) ? order.materialRequestIds : [];
      order.materialRequestIds.unshift(requestItem.id);
      const previousMaterialFee = roundMoney(order.materialFee || 0);
      syncOrderFees(draft, order);
      if (roundMoney(order.materialFee || 0) !== previousMaterialFee) {
        appendOrderLog(order, LOG_TYPE.PRICE, viewer.displayName, `按申领物料更新材料费为 ${order.materialFee} 元，总费用为 ${order.fee} 元`);
      }
      appendOrderLog(order, LOG_TYPE.MATERIAL_REQUEST, viewer.displayName, requestItem.reason);
      order.updatedAt = now();

      if (order.reporterRole === "technician") {
        order.status = ORDER_STATUS.IN_PROGRESS;
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.paymentMethod = "free";
        order.paymentDeadlineAt = "";
        markLockedMaterialsConsumed(draft, order, "自主报修无需支付，物料已直接计入出库");
      } else {
        order.status = ORDER_STATUS.PENDING_QUOTE;
        order.paymentStatus = PAYMENT_STATUS.NOT_STARTED;
        order.paymentMethod = "";
        order.paymentDeadlineAt = "";
        order.paymentRecord = null;
        appendOrderLog(order, LOG_TYPE.PROGRESS, viewer.displayName, "领料申请已提交，工单停留在报价阶段");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单待报价",
          content: `${order.orderNo} 师傅已提交领料申请，正在确认维修报价。`,
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.reporterAccountId,
          userId: order.reporterRole === "technician" ? "" : order.reporterId
        });
      }

      pushNotification(draft, {
        type: LOG_TYPE.NOTIFY,
        title: "有新的领料出库审核",
        content: `${order.orderNo} 提交了领料申请，库存已锁定，等待仓库审核。`,
        orderId: order.id,
        conversationId: order.conversationId
      });

      return { request: requestItem, order: decorateOrder(order, draft.settings || {}) };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/material-requests/:id/decision", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      const requestItem = (draft.materialRequests || []).find((item) => item.id === req.params.id);
      ensure(requestItem, "领料申请不存在", 404);
      ensure(requestItem.status === REQUEST_STATUS.PENDING, "该申请已处理");
      const order = findOrder(draft, requestItem.orderId);
      ensure(order, "关联工单不存在", 404);
      const action = normalizeText(req.body.action);
      ensure(["approve", "reject"].includes(action), "请指定审批动作");

      requestItem.updatedAt = now();
      requestItem.handledAt = now();
      requestItem.handledBy = viewer.admin.name;

      if (action === "approve") {
        requestItem.status = REQUEST_STATUS.APPROVED;
        appendOrderLog(order, LOG_TYPE.MATERIAL_APPROVAL, viewer.admin.name, normalizeText(req.body.remark, "领料出库单已审核通过"));
      } else {
        requestItem.status = REQUEST_STATUS.REJECTED;
        requestItem.rejectReason = normalizeText(req.body.remark, "领料出库单已驳回");
        appendOrderLog(order, LOG_TYPE.MATERIAL_APPROVAL, viewer.admin.name, requestItem.rejectReason);
      }

      (draft.stockRecords || []).forEach((record) => {
        if ((requestItem.stockRecordIds || []).includes(record.id)) {
          record.approvalStatus = action === "approve" ? REQUEST_STATUS.APPROVED : REQUEST_STATUS.REJECTED;
          if (normalizeText(req.body.remark)) {
            record.remark = `${record.remark || TEXT.ORDER_PICK}；${normalizeText(req.body.remark)}`;
          }
          record.reviewedAt = now();
          record.reviewer = viewer.admin.name;
        }
      });

      order.updatedAt = now();
      const technicianAccount = findAccountByTechnicianId(draft, requestItem.technicianId);
      if (technicianAccount) {
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: action === "approve" ? "领料出库单已通过" : "领料出库单已驳回",
          content: `${order.orderNo} 的领料出库单${action === "approve" ? "已审核通过" : "已审核驳回"}`,
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: technicianAccount.id,
          technicianId: requestItem.technicianId
        });
      }

      return {
        request: requestItem,
        order: decorateOrder(order, draft.settings || {})
      };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/wechatpay/prepay", async (req, res) => {
  const context = requireRole(req, res, [ROLE.USER]);
  if (!context) return;
  try {
    const orderId = normalizeText(req.body.orderId);
    ensure(orderId, "请提供工单 ID");
    const db = readDb();
    const order = findOrder(db, orderId);
    ensure(order && !order.deletedAt, "工单不存在", 404);
    ensure(order.reporterAccountId === context.viewer.account.id, "当前工单不属于你", 403);
    ensure(order.status === ORDER_STATUS.PENDING_PAYMENT, "当前工单暂不可支付");
    ensure(Number(order.fee || 0) > 0, "0 元工单无需支付");
    ensure(isConfigured(), "微信支付未配置，请联系管理员");

    const outTradeNo = order.paymentRecord && order.paymentRecord.outTradeNo
      ? order.paymentRecord.outTradeNo
      : `MRS${order.orderNo}${Date.now()}`;

    const openid = context.viewer.account.officialOpenId || context.viewer.account.wxOpenId || "";
    ensure(openid, "未获取到微信 openid，请重新登录");

    const timeExpire = order.paymentDeadlineAt
      ? new Date(order.paymentDeadlineAt).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
      : undefined;

    const result = await jsapiPrepay({
      description: order.title || "校园维修工单",
      outTradeNo,
      amount: Number(order.fee || 0),
      openid,
      timeExpire,
      attach: order.id
    });

    const prepayId = result.data && result.data.prepay_id;
    ensure(prepayId, "微信支付下单失败: " + ((result.data && result.data.message) || "未知错误"));

    updateDb((draft) => {
      const freshOrder = findOrder(draft, orderId);
      if (freshOrder) {
        freshOrder.paymentRecord = freshOrder.paymentRecord || {};
        freshOrder.paymentRecord.outTradeNo = outTradeNo;
        freshOrder.paymentRecord.prepayId = prepayId;
        freshOrder.paymentRecord.state = PAYMENT_STATUS.WAITING;
        freshOrder.paymentRecord.channel = "微信支付";
        freshOrder.paymentRecord.merchantName = getPaymentMerchantName(draft);
        freshOrder.paymentRecord.amount = Number(order.fee || 0);
        freshOrder.paymentRecord.createdAt = now();
        freshOrder.updatedAt = now();
      }
    });

    const jsapiParams = buildJsapiSign(prepayId);
    res.json({ prepayId, jsapiParams, outTradeNo });
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/wechatpay/query/:outTradeNo", async (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.USER]);
  if (!context) return;
  try {
    ensure(isConfigured(), "微信支付未配置");
    const result = await queryOrderByOutTradeNo(req.params.outTradeNo);
    res.json(result.data || {});
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/wechatpay/close/:outTradeNo", async (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    ensure(isConfigured(), "微信支付未配置");
    const result = await closeOrder(req.params.outTradeNo);
    res.json(result.data || { message: "订单已关闭" });
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/wechatpay/refund", async (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    ensure(isConfigured(), "微信支付未配置");
    const orderId = normalizeText(req.body.orderId);
    ensure(orderId, "请提供工单 ID");

    const db = readDb();
    const order = findOrder(db, orderId);
    ensure(order && !order.deletedAt, "工单不存在", 404);
    ensure(order.paymentRecord && order.paymentRecord.transactionId, "该工单无微信支付记录");
    ensure(order.paymentRecord.state === PAYMENT_STATUS.PAID, "仅已支付工单可退款");

    const outRefundNo = `RF${order.orderNo}${Date.now()}`;
    const refundAmount = normalizePositiveNumber(req.body.amount, Number(order.fee || 0));
    const refundResult = await applyRefund({
      outTradeNo: order.paymentRecord.outTradeNo || order.paymentRecord.transactionId,
      outRefundNo,
      reason: normalizeText(req.body.reason, "后台发起退款"),
      amount: refundAmount,
      total: Number(order.fee || 0)
    });

    const result = withViewerMutation(context.token, (draft, viewer) => {
      const freshOrder = findOrder(draft, orderId);
      if (freshOrder && freshOrder.paymentRecord) {
        freshOrder.paymentRecord.refundOutRefundNo = outRefundNo;
        freshOrder.paymentRecord.refundStatus = "processing";
        freshOrder.paymentRecord.refundAmount = refundAmount;
        freshOrder.updatedAt = now();
        appendOrderLog(freshOrder, LOG_TYPE.PAYMENT, viewer.admin.name, `发起退款 ${refundAmount} 元，退款单号 ${outRefundNo}`);
      }
      return { order: freshOrder ? decorateOrder(freshOrder, draft.settings || {}) : null, refund: refundResult.data || {} };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.get("/api/wechatpay/refund/:outRefundNo", async (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    ensure(isConfigured(), "微信支付未配置");
    const result = await queryRefund(req.params.outRefundNo);
    res.json(result.data || {});
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/wechatpay/notify", (req, res) => {
  try {
    const signatureVerified = verifyCallbackSignature(req.headers, JSON.stringify(req.body));
    if (!signatureVerified) {
      res.status(401).json({ code: "FAIL", message: "签名验证失败" });
      return;
    }

    const resource = req.body && req.body.resource;
    if (!resource) {
      res.status(200).json({ code: "SUCCESS" });
      return;
    }

    const decrypted = decryptCallbackResource(resource);
    const outTradeNo = decrypted.out_trade_no;
    const transactionId = decrypted.transaction_id;
    const tradeState = decrypted.trade_state;

    if (tradeState === "SUCCESS" && outTradeNo) {
      updateDb((draft) => {
        const order = (draft.workOrders || []).find((item) =>
          item.paymentRecord && item.paymentRecord.outTradeNo === outTradeNo
        );
        if (order && order.paymentRecord && order.paymentRecord.state !== PAYMENT_STATUS.PAID) {
          const paidAt = decrypted.success_time ? new Date(decrypted.success_time).toISOString() : now();
          order.paymentStatus = PAYMENT_STATUS.PAID;
          order.paymentMethod = "online";
          order.paymentDeadlineAt = "";
          order.paidAt = paidAt;
          order.status = ORDER_STATUS.IN_PROGRESS;
          order.paymentRecord.state = PAYMENT_STATUS.PAID;
          order.paymentRecord.transactionId = transactionId;
          order.paymentRecord.paidAt = paidAt;
          order.paymentRecord.amount = Number(decrypted.amount && decrypted.amount.payer_total ? decrypted.amount.payer_total / 100 : order.fee || 0);
          order.updatedAt = now();
          markLockedMaterialsConsumed(draft, order);
          appendOrderLog(order, LOG_TYPE.PAYMENT, "微信支付系统", `微信支付成功，交易单号 ${transactionId}，实付 ${order.paymentRecord.amount} 元`);
          if (order.assigneeAccountId) {
            pushNotification(draft, {
              type: LOG_TYPE.NOTIFY,
              title: "工单已支付",
              content: order.orderNo + " 已完成支付，可开始上门维修。",
              orderId: order.id,
              conversationId: order.conversationId,
              accountId: order.assigneeAccountId,
              technicianId: order.assigneeId
            });
          }
        }
      });
    }

    res.status(200).json({ code: "SUCCESS" });
  } catch (error) {
    console.error("微信支付回调处理失败:", error.message);
    res.status(500).json({ code: "FAIL", message: error.message });
  }
});

app.post("/api/wechatpay/refund-notify", (req, res) => {
  try {
    const signatureVerified = verifyCallbackSignature(req.headers, JSON.stringify(req.body));
    if (!signatureVerified) {
      res.status(401).json({ code: "FAIL", message: "签名验证失败" });
      return;
    }

    const resource = req.body && req.body.resource;
    if (!resource) {
      res.status(200).json({ code: "SUCCESS" });
      return;
    }

    const decrypted = decryptCallbackResource(resource);
    const outRefundNo = decrypted.out_refund_no;
    const refundStatus = decrypted.refund_status;

    if (outRefundNo) {
      updateDb((draft) => {
        const order = (draft.workOrders || []).find((item) =>
          item.paymentRecord && item.paymentRecord.refundOutRefundNo === outRefundNo
        );
        if (order && order.paymentRecord) {
          order.paymentRecord.refundStatus = refundStatus === "SUCCESS" ? "success" : refundStatus;
          order.paymentRecord.refundTransactionId = decrypted.refund_id || "";
          order.paymentRecord.refundSuccessAt = decrypted.success_time ? new Date(decrypted.success_time).toISOString() : now();
          order.updatedAt = now();
          if (refundStatus === "SUCCESS") {
            appendOrderLog(order, LOG_TYPE.PAYMENT, "微信支付系统", `退款成功，退款单号 ${outRefundNo}，金额 ${(decrypted.amount && decrypted.amount.refund) ? decrypted.amount.refund / 100 : 0} 元`);
          }
        }
      });
    }

    res.status(200).json({ code: "SUCCESS" });
  } catch (error) {
    console.error("微信退款回调处理失败:", error.message);
    res.status(500).json({ code: "FAIL", message: error.message });
  }
});

app.get("/api/payment-orders", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  const { page, pageSize } = getPagination(req.query);
  const keyword = String(req.query.keyword || "").trim();
  const status = String(req.query.status || "").trim();
  const start = parseDateFloor(req.query.dateFrom);
  const end = parseDateCeil(req.query.dateTo);

  const orders = (context.db.workOrders || [])
    .filter((item) => !item.deletedAt && item.paymentRecord && item.paymentRecord.outTradeNo)
    .map((item) => ({
      id: item.paymentRecord.outTradeNo,
      outTradeNo: item.paymentRecord.outTradeNo,
      transactionId: item.paymentRecord.transactionId || "",
      prepayId: item.paymentRecord.prepayId || "",
      amount: item.paymentRecord.amount || Number(item.fee || 0),
      state: item.paymentRecord.state || item.paymentStatus || "",
      channel: item.paymentRecord.channel || "",
      paidAt: item.paymentRecord.paidAt || "",
      createdAt: item.paymentRecord.createdAt || item.createdAt || "",
      refundStatus: item.paymentRecord.refundStatus || "",
      refundAmount: item.paymentRecord.refundAmount || 0,
      refundOutRefundNo: item.paymentRecord.refundOutRefundNo || "",
      refundTransactionId: item.paymentRecord.refundTransactionId || "",
      refundSuccessAt: item.paymentRecord.refundSuccessAt || "",
      workOrderId: item.id,
      workOrderNo: item.orderNo,
      workOrderTitle: item.title || "",
      workOrderStatus: item.status || "",
      reporterName: item.reporterName || "",
      tradeName: item.tradeName || "",
      regionName: item.regionName || ""
    }))
    .filter((item) => {
      if (status && item.state !== status) return false;
      if ((start || end) && !inDateRange(item.createdAt, start, end)) return false;
      if (!keyword) return true;
      return [item.outTradeNo, item.transactionId, item.workOrderNo, item.workOrderTitle, item.reporterName]
        .filter(Boolean)
        .some((value) => String(value).includes(keyword));
    });

  const sorted = sortByDateDesc(orders, "createdAt");
  res.json(paginate(sorted, page, pageSize));
});

app.post("/api/work-orders/:id/refund-request", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER]);
  if (!context) return;
  try {
    const orderId = normalizeText(req.params.id);
    ensure(orderId, "请提供工单 ID");
    const reason = normalizeText(req.body.reason, "用户申请退款");
    const amount = normalizePositiveNumber(req.body.amount, 0);

    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, orderId);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.reporterAccountId === viewer.account.id, "当前工单不属于你", 403);
      ensure(order.paymentRecord && order.paymentRecord.transactionId, "该工单无支付记录，无法申请退款");
      ensure(order.paymentRecord.state === PAYMENT_STATUS.PAID, "仅已支付工单可申请退款");
      ensure(!order.paymentRecord.refundRequest || order.paymentRecord.refundRequest.status === REQUEST_STATUS.REJECTED, "已有退款申请在处理中");

      order.paymentRecord.refundRequest = {
        status: REQUEST_STATUS.PENDING,
        reason,
        amount: amount || Number(order.fee || 0),
        requestedBy: viewer.account.name || viewer.account.studentNo || "",
        requestedAt: now()
      };
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.PAYMENT, viewer.account.name || viewer.account.studentNo, `申请退款 ${order.paymentRecord.refundRequest.amount} 元，原因：${reason}`);
      return { success: true, refundRequest: order.paymentRecord.refundRequest };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});


// 师傅转单：将工单转派给其他师傅
app.post("/api/work-orders/:id/transfer", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN]);
  if (!context) return;
  try {
    const orderId = normalizeText(req.params.id);
    const targetTechnicianId = normalizeText(req.body.targetTechnicianId);
    const reason = normalizeText(req.body.reason, "师傅主动转单");
    ensure(orderId, "请提供工单 ID");
    ensure(targetTechnicianId, "请选择目标师傅");

    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = findOrder(draft, orderId);
      ensure(order && !order.deletedAt, "工单不存在", 404);
      ensure(order.technicianId === viewer.technician.id, "当前工单不属于你", 403);
      const targetTech = (draft.technicians || []).find(t => t.id === targetTechnicianId);
      ensure(targetTech, "目标师傅不存在", 404);
      ensure(targetTech.id !== viewer.technician.id, "不能转给自己");
      ensure(targetTech.status === "在岗", "目标师傅已离岗");

      const prevTechName = order.technicianName;
      const prevTechId = order.technicianId;

      // 记录转单来源信息
      order.transferFrom = prevTechId;
      order.transferFromName = prevTechName;
      order.transferBy = viewer.technician.id;
      order.transferByName = viewer.technician.name;
      order.transferReason = reason;
      order.transferAt = now();

      // 更新工单归属为目标师傅
      order.technicianId = targetTech.id;
      order.technicianName = targetTech.name;
      order.technicianPhone = targetTech.phone;
      order.assigneeId = targetTech.id;
      order.assigneeName = targetTech.name;
      order.assigneeAccountId = targetTech.id;
      order.status = "待接单";
      order.updatedAt = now();

      appendOrderLog(order, LOG_TYPE.TRANSFER, viewer.technician.name, `转单给${targetTech.name}，原因：${reason}`);

      ensureCollections(draft);
      // 通知目标师傅
      draft.notifications.push({
        id: createId("notif"),
        accountId: `acct-tech-${(draft.technicians || []).findIndex(t => t.id === targetTech.id) + 1}`,
        technicianId: targetTech.id,
        title: "收到转单工单",
        content: `工单 ${order.orderNo}（${order.title}）由 ${prevTechName} 转派给你，请及时处理。`,
        orderId,
        read: false,
        createdAt: now()
      });

      return { success: true, order };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});


// 采购订单列表
app.get("/api/purchase-orders", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN, ROLE.TECHNICIAN]);
  if (!context) return;
  const { page, pageSize } = getPagination(req.query);
  const status = normalizeText(req.query.status);
  const list = (context.db.purchaseOrders || [])
    .filter(item => !status || item.status === status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = list.length;
  const paged = list.slice((page - 1) * pageSize, page * pageSize);
  res.json({ list: paged, total, page, pageSize });
});

// 师傅列表（用于转单选择）
app.get("/api/technicians", (req, res) => {
  const context = requireRole(req, res, [ROLE.TECHNICIAN, ROLE.ADMIN]);
  if (!context) return;
  const list = (context.db.technicians || [])
    .filter(t => t.id !== (context.viewer.technician ? context.viewer.technician.id : ""))
    .map(t => ({ id: t.id, name: t.name, phone: t.phone, tradeName: t.tradeName, status: t.status, rating: t.rating }));
  res.json({ list });
});

app.get("/api/refund-requests", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  const { page, pageSize } = getPagination(req.query);
  const status = String(req.query.status || "").trim();

  const requests = (context.db.workOrders || [])
    .filter((item) => !item.deletedAt && item.paymentRecord && item.paymentRecord.refundRequest)
    .map((item) => ({
      id: item.paymentRecord.outTradeNo,
      outTradeNo: item.paymentRecord.outTradeNo,
      transactionId: item.paymentRecord.transactionId || "",
      amount: item.paymentRecord.amount || Number(item.fee || 0),
      refundRequest: item.paymentRecord.refundRequest,
      refundStatus: item.paymentRecord.refundStatus || "",
      workOrderId: item.id,
      workOrderNo: item.orderNo,
      workOrderTitle: item.title || "",
      reporterName: item.reporterName || "",
      tradeName: item.tradeName || "",
      regionName: item.regionName || ""
    }))
    .filter((item) => {
      if (status && item.refundRequest.status !== status) return false;
      return true;
    });

  const sorted = sortByDateDesc(requests, "refundRequest.requestedAt");
  res.json(paginate(sorted, page, pageSize));
});

app.post("/api/refund-requests/:outTradeNo/approve", async (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const outTradeNo = normalizeText(req.params.outTradeNo);
    ensure(outTradeNo, "请提供订单号");

    const db = readDb();
    const order = (db.workOrders || []).find((item) =>
      !item.deletedAt && item.paymentRecord && item.paymentRecord.outTradeNo === outTradeNo
    );
    ensure(order, "未找到对应工单", 404);
    ensure(order.paymentRecord.refundRequest, "该订单无退款申请");
    ensure(order.paymentRecord.refundRequest.status === REQUEST_STATUS.PENDING, "该退款申请已处理");

    const refundAmount = order.paymentRecord.refundRequest.amount || Number(order.fee || 0);
    const reason = order.paymentRecord.refundRequest.reason || "审核通过";

    const outRefundNo = `RF${order.orderNo}${Date.now()}`;
    await applyRefund({
      outTradeNo: order.paymentRecord.outTradeNo || order.paymentRecord.transactionId,
      outRefundNo,
      reason,
      amount: refundAmount,
      total: Number(order.fee || 0)
    });
    withViewerMutation(context.token, (draft, viewer) => {
      const freshOrder = findOrder(draft, order.id);
      if (freshOrder && freshOrder.paymentRecord) {
        freshOrder.paymentRecord.refundOutRefundNo = outRefundNo;
        freshOrder.paymentRecord.refundStatus = "processing";
        freshOrder.paymentRecord.refundAmount = refundAmount;
        freshOrder.paymentRecord.refundRequest.status = REQUEST_STATUS.APPROVED;
        freshOrder.updatedAt = now();
        appendOrderLog(freshOrder, LOG_TYPE.PAYMENT, viewer.admin.name, `审核通过退款申请，发起退款 ${refundAmount} 元`);
      }
    });
    res.json({ success: true });
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.post("/api/refund-requests/:outTradeNo/reject", (req, res) => {
  const context = requireRole(req, res, [ROLE.ADMIN]);
  if (!context) return;
  try {
    const outTradeNo = normalizeText(req.params.outTradeNo);
    ensure(outTradeNo, "请提供订单号");
    const rejectReason = normalizeText(req.body.reason, "管理员驳回");

    const result = withViewerMutation(context.token, (draft, viewer) => {
      const order = (draft.workOrders || []).find((item) =>
        !item.deletedAt && item.paymentRecord && item.paymentRecord.outTradeNo === outTradeNo
      );
      ensure(order, "未找到对应工单", 404);
      ensure(order.paymentRecord.refundRequest, "该订单无退款申请");
      ensure(order.paymentRecord.refundRequest.status === REQUEST_STATUS.PENDING, "该退款申请已处理");

      order.paymentRecord.refundRequest.status = REQUEST_STATUS.REJECTED;
      order.paymentRecord.refundRequest.rejectReason = rejectReason;
      order.paymentRecord.refundRequest.rejectedAt = now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.PAYMENT, viewer.admin.name, `驳回退款申请，原因：${rejectReason}`);
      return { success: true };
    });
    res.json(result);
  } catch (error) {
    sendRouteError(res, error);
  }
});

app.listen(PORT, () => {
  console.log(`MRS server listening on http://127.0.0.1:${PORT}`);
});







