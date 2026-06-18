const BASE_URL = "http://127.0.0.1:3007/api";
const TOKEN_KEY = "mrs_admin_token";

function getToken() {
  return window.localStorage.getItem(TOKEN_KEY) || "";
}

function setToken(token) {
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  }
}

function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

function toQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, value);
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function request(path, options = {}) {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: "请求失败" }));
    if (response.status === 401) {
      clearToken();
    }
    throw new Error(error.message || "请求失败");
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export function hasToken() {
  return Boolean(getToken());
}

export async function adminLogin(username, password) {
  const result = await request("/auth/admin-login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
  setToken(result.token);
  return result;
}

export async function logout() {
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    clearToken();
  }
}

export function getBootstrap() {
  return request("/bootstrap");
}

export function listOrders(params = {}) {
  return request(`/work-orders${toQuery(params)}`);
}

export function listPaymentOrders(params = {}) {
  return request(`/payment-orders${toQuery(params)}`);
}

export function getOrder(id) {
  return request(`/work-orders/${id}`);
}

export function listAccounts(params = {}) {
  return request(`/accounts${toQuery(params)}`);
}

export function createAccount(body) {
  return request("/accounts", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateAccount(id, body) {
  return request(`/accounts/${id}`, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function listTrades() {
  return request("/trades");
}

export function createTrade(body) {
  return request("/trades", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateTrade(id, body) {
  return request(`/trades/${id}`, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function listRegions() {
  return request("/regions");
}

export function createRegion(body) {
  return request("/regions", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateRegion(id, body) {
  return request(`/regions/${id}`, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function listAssignments() {
  return request("/region-assignments");
}

export function createAssignment(body) {
  return request("/region-assignments", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateAssignment(id, body) {
  return request(`/region-assignments/${id}`, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function deleteAssignment(id) {
  return request(`/region-assignments/${id}`, {
    method: "DELETE"
  });
}

export function createMaterial(body) {
  return request("/materials", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateMaterial(id, body) {
  return request(`/materials/${id}`, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function inboundMaterial(body) {
  return request("/materials/inbound", {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function updateSettings(body) {
  return request("/settings", {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function post(path, body) {
  return request(path, {
    method: "POST",
    body: JSON.stringify(body || {})
  });
}

export function put(path, body) {
  return request(path, {
    method: "PUT",
    body: JSON.stringify(body || {})
  });
}

export function del(path) {
  return request(path, {
    method: "DELETE"
  });
}

export function listRefundRequests(params = {}) {
  return request(`/refund-requests${toQuery(params)}`);
}

export function approveRefundRequest(outTradeNo) {
  return post(`/refund-requests/${outTradeNo}/approve`, {});
}

export function rejectRefundRequest(outTradeNo, reason) {
  return post(`/refund-requests/${outTradeNo}/reject`, { reason });
}

export { BASE_URL, TOKEN_KEY, clearToken, getToken, setToken, toQuery };
