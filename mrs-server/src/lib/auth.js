const crypto = require("crypto");
const https = require("https");

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function sha256(text = "") {
  return crypto.createHash("sha256").update(String(text)).digest("hex");
}

function createToken() {
  return crypto.randomBytes(24).toString("hex");
}

function readBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function pruneSessions(db) {
  const current = Date.now();
  db.sessions = (db.sessions || []).filter((item) => new Date(item.expiresAt).getTime() > current);
}

function createSession(draft, payload) {
  pruneSessions(draft);
  const ttl = payload.role === "admin" ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS;
  const session = {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    token: createToken(),
    role: payload.role,
    subjectType: payload.subjectType,
    subjectId: payload.subjectId,
    userId: payload.userId || "",
    technicianId: payload.technicianId || "",
    accountId: payload.accountId || "",
    clientType: payload.clientType || "",
    displayName: payload.displayName || "",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + ttl).toISOString()
  };

  draft.sessions = (draft.sessions || []).filter((item) => item.subjectId !== session.subjectId || item.role !== session.role);
  draft.sessions.unshift(session);
  return session;
}

function findSession(db, token) {
  pruneSessions(db);
  return (db.sessions || []).find((item) => item.token === token) || null;
}

function clearSession(draft, token) {
  draft.sessions = (draft.sessions || []).filter((item) => item.token !== token);
}

function getWechatCredential(clientType) {
  if (clientType === "technician") {
    return {
      appId: process.env.WECHAT_TECH_APP_ID || "",
      secret: process.env.WECHAT_TECH_SECRET || ""
    };
  }

  return {
    appId: process.env.WECHAT_USER_APP_ID || "",
    secret: process.env.WECHAT_USER_SECRET || ""
  };
}

function exchangeWechatCode(clientType, code) {
  const { appId, secret } = getWechatCredential(clientType);
  if (!appId || !secret) {
    return Promise.resolve(null);
  }

  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(secret)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;

  return new Promise((resolve, reject) => {
    https
      .get(url, (response) => {
        let raw = "";
        response.on("data", (chunk) => {
          raw += chunk;
        });
        response.on("end", () => {
          try {
            const parsed = JSON.parse(raw || "{}");
            if (parsed.openid) {
              resolve({ openId: parsed.openid, sessionKey: parsed.session_key, mode: "official" });
              return;
            }

            reject(new Error(parsed.errmsg || "微信登录失败"));
          } catch (error) {
            reject(new Error("微信登录响应解析失败"));
          }
        });
      })
      .on("error", () => {
        reject(new Error("微信登录请求失败"));
      });
  });
}

function sanitizeAdmin(admin) {
  return {
    id: admin.id,
    username: admin.username,
    name: admin.name,
    role: admin.role,
    enabled: admin.enabled
  };
}

module.exports = {
  sha256,
  createSession,
  readBearerToken,
  findSession,
  clearSession,
  exchangeWechatCode,
  sanitizeAdmin
};