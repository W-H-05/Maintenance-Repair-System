from pathlib import Path

path = Path(r"D:/A-project/mrs/mrs-server/src/server.js")
text = path.read_text(encoding="utf-8")

text = text.replace(
'''const {
  annotateMaterials,
  computeDashboard,
  findBestTechnician,
  getGuides,
  isFinishedOrder,
  sortByDateDesc
} = require("./lib/workflow");''',
'''const {
  annotateMaterials,
  computeDashboard,
  findBestTechnician,
  getGuides,
  inferUrgency,
  isFinishedOrder,
  sortByDateDesc
} = require("./lib/workflow");''')

text = text.replace(
'''const ORDER_STATUS = {
  PENDING_DISPATCH: "待派单",
  PENDING_ACCEPT: "待接单",
  IN_PROGRESS: "维修中",
  PENDING_MATERIAL: "待材料审批",
  PENDING_PAYMENT: "待支付",
  WAITING_REVIEW: "待评价",
  COMPLETED: "已完成",
  CANCELLED: "已取消"
};''',
'''const ORDER_STATUS = {
  PENDING_DISPATCH: "待派单",
  PENDING_ACCEPT: "待接单",
  PENDING_QUOTE: "待报价",
  PENDING_PAYMENT: "待支付",
  PENDING_OFFLINE_CONFIRM: "待线下确认",
  IN_PROGRESS: "维修中",
  WAITING_REVIEW: "待评价",
  COMPLETED: "已完成",
  CANCELLED: "已取消"
};''')

text = text.replace(
'''const PAYMENT_STATUS = {
  NOT_STARTED: "未开始",
  WAITING: "待支付",
  PAID: "已支付",
  FREE: "免单",
  CANCELLED: "已取消"
};''',
'''const PAYMENT_STATUS = {
  NOT_STARTED: "未开始",
  WAITING: "待支付",
  OFFLINE_PENDING: "待线下确认",
  PAID: "已支付",
  FREE: "免单",
  CANCELLED: "已取消",
  TIMEOUT: "支付超时"
};''')

text = text.replace(
'''const REQUEST_STATUS = {
  PENDING: "待审批",
  APPROVED: "已通过",
  REJECTED: "已驳回"
};''',
'''const REQUEST_STATUS = {
  PENDING: "待审核",
  APPROVED: "已通过",
  REJECTED: "已驳回",
  CANCELLED: "已作废"
};''')

text = text.replace(
'''  draft.notifications = Array.isArray(draft.notifications) ? draft.notifications : [];
  draft.broadcasts = Array.isArray(draft.broadcasts) ? draft.broadcasts : [];
  draft.sessions = Array.isArray(draft.sessions) ? draft.sessions : [];
}''',
'''  draft.notifications = Array.isArray(draft.notifications) ? draft.notifications : [];
  draft.broadcasts = Array.isArray(draft.broadcasts) ? draft.broadcasts : [];
  draft.conversations = Array.isArray(draft.conversations) ? draft.conversations : [];
  draft.sessions = Array.isArray(draft.sessions) ? draft.sessions : [];
  draft.routingRules = draft.routingRules && typeof draft.routingRules === "object" ? draft.routingRules : {};
}''')

text = text.replace(
'''function decorateOrder(order, settings) {
  return {
    ...order,
    responseInfo: getOrderResponseInfo(order, settings),
    messageCount: Array.isArray(order.messages) ? order.messages.length : 0,
    lastMessageAt: Array.isArray(order.messages) && order.messages.length ? order.messages[0].createdAt : ""
  };
}''',
'''function decorateOrder(order, settings) {
  return {
    ...order,
    conversationId: buildConversationId(order.reporterAccountId, order.assigneeAccountId),
    responseInfo: getOrderResponseInfo(order, settings),
    messageCount: Array.isArray(order.messages) ? order.messages.length : 0,
    lastMessageAt: Array.isArray(order.messages) && order.messages.length ? order.messages[0].createdAt : ""
  };
}''')

text = text.replace(
'''    orderId: payload.orderId || "",
    accountId: payload.accountId || "",''',
'''    orderId: payload.orderId || "",
    conversationId: payload.conversationId || "",
    accountId: payload.accountId || "",''')

start = text.index('function isChatNotification(item) {')
end = text.index('function getPaymentMerchantName(draft) {')
text = text[:start] + '''function buildConversationId(reporterAccountId = "", technicianAccountId = "") {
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

''' + 'function getPaymentMerchantName(draft) {' + text[end + len('function getPaymentMerchantName(draft) {'):]

start = text.index('function syncOrderLifecycle(db) {')
end = text.index('function createAccountSession(draft, account, clientType) {')
text = text[:start] + '''function getPaymentDeadlineAt(baseValue = now(), minutes = 10) {
  const base = new Date(baseValue || now());
  if (Number.isNaN(base.getTime())) {
    return now();
  }
  base.setMinutes(base.getMinutes() + minutes);
  return base.toISOString();
}

function setOrderFree(draft, order, actorName, note = "0 元工单自动免单，已进入维修中") {
  const paidAt = now();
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
  appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
}

function setOrderPendingPayment(draft, order, actorName, note = "师傅已提交报价，等待支付", method = "") {
  const deadline = order.paymentDeadlineAt && new Date(order.paymentDeadlineAt).getTime() > Date.now()
    ? order.paymentDeadlineAt
    : getPaymentDeadlineAt(now(), 10);
  order.status = method === "offline" ? ORDER_STATUS.PENDING_OFFLINE_CONFIRM : ORDER_STATUS.PENDING_PAYMENT;
  order.paymentStatus = method === "offline" ? PAYMENT_STATUS.OFFLINE_PENDING : PAYMENT_STATUS.WAITING;
  order.paymentMethod = method || "";
  order.paymentDeadlineAt = deadline;
  order.paymentRecord = {
    state: order.paymentStatus,
    channel: method === "offline" ? "线下支付" : "微信支付（模拟）",
    merchantName: getPaymentMerchantName(draft),
    amount: Number(order.fee || 0),
    createdAt: now(),
    expiresAt: deadline
  };
  appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
}

function confirmOrderPaid(draft, order, actorName, channel = "微信支付（模拟）", note = "") {
  const paidAt = now();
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
  if (note) {
    appendOrderLog(order, LOG_TYPE.PAYMENT, actorName, note);
  }
}

function restoreLockedMaterialsForOrder(draft, order, reason = "支付超时，库存已回补") {
  let changed = false;
  const requestIds = Array.isArray(order.materialRequestIds) ? order.materialRequestIds : [];
  requestIds.forEach((requestId) => {
    const requestItem = (draft.materialRequests || []).find((item) => item.id === requestId);
    if (!requestItem || requestItem.stockRestoredAt) return;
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
    order.conversationId = buildConversationId(order.reporterAccountId, order.assigneeAccountId);

    if (order.assigneeAccountId) {
      ensureConversation(db, order);
    }

    if (order.status === "已接单") {
      order.status = ORDER_STATUS.PENDING_QUOTE;
      changed = true;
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
  });

  return changed;
}

''' + 'function createAccountSession(draft, account, clientType) {' + text[end + len('function createAccountSession(draft, account, clientType) {'):]

start = text.index('function getAssignmentMatches(draft, technicianId, order) {')
end = text.index('function filterOrdersForViewer(db, viewer, query = {}) {')
text = text[:start] + '''function findTradeByName(draft, name = "") {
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

  const officialOpenId = technician.officialOpenId || account.officialOpenId || "";
  if (officialOpenId) {
    void sendDispatchTemplateMessageSafe(officialOpenId, {
      workLocation: formatOrderLocation(order),
      workType: order.tradeName || "未分类工种",
      workTime: formatWechatTime(order.dispatchedAt || now()),
      workName: `${order.orderNo} ${order.title}`,
      remark: `负责人：${technician.name}，请尽快处理。`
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

''' + 'function filterOrdersForViewer(db, viewer, query = {}) {' + text[end + len('function filterOrdersForViewer(db, viewer, query = {}) {'):]

path.write_text(text, encoding="utf-8")
print("core updated")