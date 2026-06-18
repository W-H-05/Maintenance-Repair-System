const { createId, now } = require("./store");
const { sha256 } = require("./auth");

const STUDENT_NO_REGEX = /^T?\d{9}$/;
const PHONE_REGEX = /^\d{11}$/;

function normalizeText(value, fallback = "") {
  return String(value ?? fallback).trim();
}

function normalizeList(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => normalizeText(item)).filter(Boolean))];
  }

  return [
    ...new Set(
      String(value || "")
        .split(/[\r\n,，、]+/)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  ];
}

function normalizeBoolean(value, fallback = true) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return fallback;
}

function isValidStudentNo(value) {
  return STUDENT_NO_REGEX.test(normalizeText(value));
}

function isValidPhone(value) {
  return PHONE_REGEX.test(normalizeText(value));
}

function getLoginAccount(account) {
  return account.appRole === "technician"
    ? normalizeText(account.phone)
    : normalizeText(account.studentNo);
}

function getLoginTypeLabel(account) {
  return account.appRole === "technician" ? "手机号" : "学号";
}

function deriveDefaultPassword(payload = {}) {
  const loginAccount = payload.appRole === "technician"
    ? normalizeText(payload.phone)
    : normalizeText(payload.studentNo);

  return loginAccount.length >= 6 ? loginAccount.slice(-6) : "123456";
}

function findTradeName(draft, tradeId) {
  return ((draft.trades || []).find((item) => item.id === tradeId) || {}).name || "";
}

function ensureUserProfile(draft, account) {
  let user = account.userId ? (draft.users || []).find((item) => item.id === account.userId) : null;
  if (!user) {
    user = {
      id: createId("user"),
      name: account.name || "报修用户",
      role: account.userType || "teacher",
      phone: account.phone || "",
      department: account.department || "",
      studentNo: account.studentNo || ""
    };
    draft.users = [user, ...(draft.users || [])];
  } else {
    user.name = account.name || user.name;
    user.role = account.userType || user.role || "teacher";
    user.phone = account.phone || user.phone || "";
    user.department = account.department || user.department || "";
    user.studentNo = account.studentNo || user.studentNo || "";
  }

  return user;
}

function ensureTechnicianProfile(draft, account) {
  let technician = account.technicianId ? (draft.technicians || []).find((item) => item.id === account.technicianId) : null;
  if (!technician) {
    technician = {
      id: createId("tech"),
      name: account.name || "维修师傅",
      phone: account.phone || "",
      tradeId: account.tradeId || "",
      tradeName: account.tradeName || "",
      officialOpenId: account.officialOpenId || "",
      rating: Number(account.rating || 4.8),
      status: account.status || "在岗"
    };
    draft.technicians = [technician, ...(draft.technicians || [])];
  } else {
    technician.name = account.name || technician.name;
    technician.phone = account.phone || technician.phone || "";
    technician.tradeId = account.tradeId || technician.tradeId || "";
    technician.tradeName = account.tradeName || technician.tradeName || "";
    technician.officialOpenId = account.officialOpenId || technician.officialOpenId || "";
    technician.rating = Number(account.rating || technician.rating || 4.8);
    technician.status = account.status || technician.status || "在岗";
  }

  return technician;
}

function applyPassword(account, payload = {}) {
  const plainPassword = normalizeText(payload.password);
  if (plainPassword) {
    account.passwordHash = sha256(plainPassword);
    return;
  }

  if (!account.passwordHash) {
    account.passwordHash = sha256(deriveDefaultPassword(account));
  }
}

function applyAccountFields(account, payload = {}, draft) {
  account.name = normalizeText(payload.name, account.name || "未命名账号");
  account.department = normalizeText(payload.department, account.department);
  account.appRole = payload.appRole === "technician" ? "technician" : "reporter";
  account.note = normalizeText(payload.note, account.note);
  account.enabled = normalizeBoolean(payload.enabled, account.enabled ?? true);
  account.status = normalizeText(payload.status, account.status || "在岗") || "在岗";
  account.rating = Number(payload.rating ?? account.rating ?? 4.8) || 4.8;
  account.tradeId = normalizeText(payload.tradeId, account.tradeId);
  account.tradeName = account.tradeId ? findTradeName(draft, account.tradeId) : "";
  account.officialOpenId = normalizeText(payload.officialOpenId, account.officialOpenId);

  if (account.appRole === "technician") {
    account.phone = normalizeText(payload.phone, account.phone);
    account.studentNo = "";
    account.userType = "staff";
  } else {
    account.studentNo = normalizeText(payload.studentNo, account.studentNo);
    account.phone = normalizeText(payload.phone, account.phone);
    account.userType = normalizeText(payload.userType, account.userType || "teacher") || "teacher";
    account.tradeId = "";
    account.tradeName = "";
    account.officialOpenId = "";
  }

  applyPassword(account, payload);
  account.updatedAt = now();
  if (!account.createdAt) {
    account.createdAt = account.updatedAt;
  }
  return account;
}

function upsertAccount(draft, payload = {}, accountId = "") {
  draft.accounts = Array.isArray(draft.accounts) ? draft.accounts : [];
  let account = accountId ? draft.accounts.find((item) => item.id === accountId) : null;
  const isNew = !account;

  if (!account) {
    account = {
      id: createId("acct"),
      name: "",
      studentNo: "",
      phone: "",
      passwordHash: "",
      department: "",
      appRole: "reporter",
      userType: "teacher",
      userId: "",
      technicianId: "",
      enabled: true,
      note: "",
      status: "在岗",
      rating: 4.8,
      tradeId: "",
      tradeName: "",
      officialOpenId: "",
      createdAt: now(),
      updatedAt: now()
    };
    draft.accounts.unshift(account);
  }

  applyAccountFields(account, payload, draft);

  if (account.appRole === "technician") {
    const technician = ensureTechnicianProfile(draft, account);
    account.technicianId = technician.id;
    account.userId = "";
  } else {
    const user = ensureUserProfile(draft, account);
    account.userId = user.id;
    account.technicianId = "";
  }

  if (isNew) {
    draft.accounts = [account, ...draft.accounts.filter((item) => item.id !== account.id)];
  }

  return account;
}

function serializeAccount(account, db) {
  const user = account.userId ? (db.users || []).find((item) => item.id === account.userId) || null : null;
  const technician = account.technicianId ? (db.technicians || []).find((item) => item.id === account.technicianId) || null : null;
  const loginAccount = getLoginAccount(account);

  return {
    ...account,
    passwordHash: undefined,
    hasPassword: Boolean(account.passwordHash),
    user,
    technician,
    loginAccount,
    loginTypeLabel: getLoginTypeLabel(account),
    defaultPasswordHint: loginAccount ? loginAccount.slice(-6) : "123456",
    linkedRoleLabel: account.appRole === "technician" ? "师傅" : account.userType === "student" ? "学生" : "教师",
    linkedName: technician ? technician.name : user ? user.name : account.name
  };
}

module.exports = {
  normalizeList,
  normalizeBoolean,
  normalizeText,
  isValidStudentNo,
  isValidPhone,
  getLoginAccount,
  getLoginTypeLabel,
  deriveDefaultPassword,
  upsertAccount,
  serializeAccount
};
