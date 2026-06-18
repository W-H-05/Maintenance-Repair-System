const { annotateMaterials, computeDashboard, getFaultCatalog, getGuides, sortByDateDesc } = require("./workflow");
const { serializeAccount } = require("./accounts");

const URGENCY_ORDER = { "特急": 0, "紧急": 1, "一般": 2 };

function sortByUrgencyThenDate(list, field = "createdAt") {
  return [...(list || [])].sort((left, right) => {
    const leftUrgency = URGENCY_ORDER[left.urgency] ?? 99;
    const rightUrgency = URGENCY_ORDER[right.urgency] ?? 99;
    if (leftUrgency !== rightUrgency) {
      return leftUrgency - rightUrgency;
    }
    return new Date(right?.[field] || 0) - new Date(left?.[field] || 0);
  });
}

function findOrder(db, orderId) {
  return (db.workOrders || []).find((item) => item.id === orderId) || null;
}

function listAccountsForAdmin(db) {
  return (db.accounts || []).map((account) => serializeAccount(account, db));
}

function getUnreadNotifications(db, predicate) {
  return sortByDateDesc((db.notifications || []).filter((item) => !item.readAt && predicate(item))).slice(0, 8);
}

function getActiveBroadcasts(db) {
  return sortByDateDesc((db.broadcasts || []).filter((item) => item.enabled !== false)).slice(0, 6);
}

function getVisibleTrades(db, role = "user") {
  const trades = db.trades || [];
  if (role === "admin") {
    return trades;
  }
  return trades.filter((item) => item.enabled !== false && item.visibleToReporter !== false && item.isOperational !== false);
}

function getTechnicianView(db, technicianId, accountId) {
  const technician = (db.technicians || []).find((item) => item.id === technicianId) || (db.technicians || [])[0] || {};
  const materials = annotateMaterials(db);
  const availableOrders = sortByUrgencyThenDate(
    (db.workOrders || []).filter((item) => !item.deletedAt && item.assigneeId === technician.id && item.status === "待接单")
  );
  const myOrders = sortByUrgencyThenDate(
    (db.workOrders || []).filter((item) => !item.deletedAt && item.assigneeId === technician.id)
  );
  const scoreRow = ((computeDashboard(db).technicianScores || []).find((item) => item.id === technician.id)) || {
    averageScore: 0,
    avgResponseMinutes: 0,
    avgRepairMinutes: 0,
    completedCount: 0,
    ratingCount: 0
  };

  return {
    role: "technician",
    technician,
    availableOrders,
    myOrders,
    materials,
    materialRequests: sortByDateDesc(
      (db.materialRequests || []).filter((item) => item.technicianId === technician.id),
      "updatedAt"
    ),
    purchaseOrders: (db.purchaseOrders || []).filter((item) => item.technicianId === technicianId).slice(0, 50),
    dashboard: {
      ...computeDashboard(db),
      technicianMetrics: scoreRow
    },
    settings: db.settings,
    paymentConfig: db.paymentConfig,
    trades: getVisibleTrades(db, "technician"),
    regions: db.regions || [],
    regionAssignments: (db.regionAssignments || []).filter((item) => item.technicianId === technician.id),
    locationCatalog: db.locationCatalog || {},
    faultCatalog: getFaultCatalog(),
    broadcasts: getActiveBroadcasts(db),
    notifications: getUnreadNotifications(db, (item) => item.accountId === accountId || item.technicianId === technician.id)
  };
}

function getUserView(db, userId, accountId) {
  const user = (db.users || []).find((item) => item.id === userId) || (db.users || [])[0] || {};
  const orders = sortByDateDesc(
    (db.workOrders || []).filter((item) => !item.deletedAt && (item.reporterAccountId === accountId || item.reporterId === user.id))
  );

  return {
    role: "user",
    user,
    orders,
    paymentConfig: db.paymentConfig,
    quickGuides: getGuides("跳闸 漏水 门禁 热水 直饮水", ""),
    trades: getVisibleTrades(db, "user"),
    regions: db.regions || [],
    locationCatalog: db.locationCatalog || {},
    faultCatalog: getFaultCatalog(),
    broadcasts: getActiveBroadcasts(db),
    notifications: getUnreadNotifications(db, (item) => item.accountId === accountId || item.userId === user.id),
    dashboard: {
      openOrders: orders.filter((item) => !["待评价", "已完成", "已取消"].includes(item.status)).length,
      waitingPayment: orders.filter((item) => ["待支付", "待线下确认"].includes(item.status)).length,
      completed: orders.filter((item) => ["待评价", "已完成"].includes(item.status)).length
    }
  };
}

function getAdminView(db) {
  const serializedAccounts = listAccountsForAdmin(db);
  return {
    role: "admin",
    technicians: db.technicians || [],
    trades: db.trades || [],
    regions: db.regions || [],
    regionAssignments: db.regionAssignments || [],
    locationCatalog: db.locationCatalog || {},
    faultCatalog: getFaultCatalog(),
    materials: annotateMaterials(db),
    materialCategories: db.materialCategories || [],
    suppliers: db.suppliers || [],
    purchaseOrders: db.purchaseOrders || [],
    materialRequests: sortByDateDesc(db.materialRequests || [], "updatedAt").slice(0, 100),
    stockRecords: sortByDateDesc(db.stockRecords || []).slice(0, 100),
    settings: db.settings,
    paymentConfig: db.paymentConfig,
    broadcasts: sortByDateDesc(db.broadcasts || []).slice(0, 20),
    dashboard: computeDashboard(db),
    accountSummary: {
      technicianCount: serializedAccounts.filter((item) => item.appRole === "technician").length,
      teacherCount: serializedAccounts.filter((item) => item.appRole === "reporter" && item.userType === "teacher").length,
      studentCount: serializedAccounts.filter((item) => item.appRole === "reporter" && item.userType === "student").length
    },
    orderSummary: {
      activeCount: (db.workOrders || []).filter((item) => !item.deletedAt && !["待评价", "已完成", "已取消"].includes(item.status)).length,
      completedCount: (db.workOrders || []).filter((item) => !item.deletedAt && ["待评价", "已完成", "已取消"].includes(item.status)).length,
      deletedCount: (db.workOrders || []).filter((item) => item.deletedAt).length
    },
    notifications: sortByDateDesc(db.notifications || []).slice(0, 20)
  };
}

module.exports = {
  findOrder,
  getAdminView,
  getTechnicianView,
  getUserView,
  listAccountsForAdmin
};