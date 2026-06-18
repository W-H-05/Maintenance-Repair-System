from pathlib import Path

path = Path(r"D:/A-project/mrs/mrs-server/src/server.js")
text = path.read_text(encoding="utf-8")


def replace_between(source: str, start_marker: str, end_marker: str, replacement: str) -> str:
    start = source.index(start_marker)
    end = source.index(end_marker)
    return source[:start] + replacement + source[end:]

text = replace_between(text, 'app.post("/api/work-orders", (req, res) => {', 'app.post("/api/work-orders/:id/dispatch", (req, res) => {', '''app.post("/api/work-orders", (req, res) => {
  const context = requireRole(req, res, [ROLE.USER, ROLE.TECHNICIAN]);
  if (!context) return;

  try {
    const result = withViewerMutation(context.token, (draft, viewer) => {
      ensureCollections(draft);
      const trade = findTradeById(draft, normalizeText(req.body.tradeId));
      const region = findRegionById(draft, normalizeText(req.body.regionId));
      ensure(trade, "请选择工种");
      ensure(region, "请选择区域");
      ensure(normalizeText(req.body.title), "请填写报修标题");
      ensure(normalizeText(req.body.locationKind), "请选择地点类型");
      ensure(normalizeText(req.body.locationCode), "请选择具体地点");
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
        locationKind: normalizeText(req.body.locationKind),
        locationCode: normalizeText(req.body.locationCode),
        locationText: normalizeText(req.body.locationText) || [region.name, normalizeText(req.body.locationKind), normalizeText(req.body.locationCode)].join(" "),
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

''')

text = replace_between(text, 'app.post("/api/work-orders/:id/accept", (req, res) => {', 'app.post("/api/work-orders/:id/messages", (req, res) => {', '''app.post("/api/work-orders/:id/accept", (req, res) => {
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

      order.status = order.reporterRole === "technician" ? ORDER_STATUS.IN_PROGRESS : ORDER_STATUS.PENDING_QUOTE;
      order.acceptedAt = order.acceptedAt || now();
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.ACCEPT, viewer.displayName, order.reporterRole === "technician" ? "师傅已接单，工单进入维修中" : "师傅已接单，进入报价与备料阶段");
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
      ensure([ORDER_STATUS.PENDING_ACCEPT, ORDER_STATUS.PENDING_QUOTE].includes(order.status), "当前阶段不能拒单", 400);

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
      order.fee = normalizePositiveNumber(req.body.fee, order.fee || 0);
      order.updatedAt = now();
      appendOrderLog(order, LOG_TYPE.PRICE, actorName, normalizeText(req.body.note) || (`工单价格调整为 ${order.fee} 元`));

      if (order.reporterRole === "technician") {
        order.status = ORDER_STATUS.IN_PROGRESS;
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.paymentMethod = "free";
      } else if (Number(order.fee || 0) <= 0) {
        setOrderFree(draft, order, actorName, "0 元工单无需支付，已直接进入维修中");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单进入维修中",
          content: `${order.orderNo} 已确认为 0 元工单，师傅将直接开始维修。`,
          orderId: order.id,
          conversationId: order.conversationId,
          accountId: order.reporterAccountId,
          userId: order.reporterRole === "technician" ? "" : order.reporterId
        });
      } else {
        setOrderPendingPayment(draft, order, actorName, "师傅已提交维修报价，等待支付");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单待支付",
          content: `${order.orderNo} 已生成维修费用 ${order.fee} 元，请在 10 分钟内完成支付。`,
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
        ensure(Number(order.fee || 0) > 0, "0 元工单无需支付");
        confirmOrderPaid(draft, order, viewer.displayName, "微信支付（模拟）", `模拟微信支付成功，实付 ${order.fee} 元`);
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
        order.fee = 0;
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

''')

text = replace_between(text, 'app.post("/api/work-orders/:id/messages", (req, res) => {', 'app.delete("/api/work-orders/:id", (req, res) => {', '''app.post("/api/work-orders/:id/messages", (req, res) => {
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

''')

text = replace_between(text, 'app.post("/api/material-requests", (req, res) => {', 'app.listen(PORT, () => {', '''app.post("/api/material-requests", (req, res) => {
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
      if (Number(order.fee || 0) <= 0 && totalMaterialPrice > 0) {
        order.fee = totalMaterialPrice;
        appendOrderLog(order, LOG_TYPE.PRICE, viewer.displayName, `按本次申领物料金额初始化工单价格为 ${order.fee} 元`);
      }
      appendOrderLog(order, LOG_TYPE.MATERIAL_REQUEST, viewer.displayName, requestItem.reason);
      order.updatedAt = now();

      if (order.reporterRole === "technician") {
        order.status = ORDER_STATUS.IN_PROGRESS;
        order.paymentStatus = PAYMENT_STATUS.FREE;
        order.paymentMethod = "free";
      } else if (Number(order.fee || 0) <= 0) {
        setOrderFree(draft, order, viewer.displayName, "本次工单费用为 0 元，已直接进入维修中");
      } else {
        setOrderPendingPayment(draft, order, viewer.displayName, "师傅已申请材料并生成待支付账单");
        pushNotification(draft, {
          type: LOG_TYPE.NOTIFY,
          title: "工单待支付",
          content: `${order.orderNo} 已生成维修费用 ${order.fee} 元，请在 10 分钟内完成支付。`,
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

''')

path.write_text(text, encoding="utf-8")
print("routes updated")