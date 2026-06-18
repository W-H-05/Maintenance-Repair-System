const app = getApp();

function redirectToLogin(message) {
  const pages = getCurrentPages();
  const currentRoute = pages.length ? pages[pages.length - 1].route : "";
  if (currentRoute !== "pages/login/index") {
    wx.reLaunch({ url: "/pages/login/index" });
  }
  if (message) {
    wx.showToast({ title: message, icon: "none" });
  }
}

function buildError(res, fallback) {
  const error = new Error((res.data && res.data.message) || fallback || "请求失败");
  error.statusCode = res.statusCode;
  error.data = res.data || null;
  return error;
}

function request(path, method = "GET", data) {
  const publicPaths = ["/auth/password-login"];
  const isPublic = publicPaths.includes(path);
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${app.globalData.baseUrl}${path}`,
      method,
      data,
      header: {
        "content-type": "application/json",
        ...(app.globalData.token ? { Authorization: `Bearer ${app.globalData.token}` } : {})
      },
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          if (app.globalData.token && typeof app.refreshMessageBadge === "function" && !String(path || "").startsWith("/messages")) {
            setTimeout(() => {
              const refreshTask = app.refreshMessageBadge();
              if (refreshTask && typeof refreshTask.catch === "function") {
                refreshTask.catch(() => {});
              }
            }, 0);
          }
          resolve(res.data);
          return;
        }

        if (res.statusCode === 401 && !isPublic) {
          app.clearSession();
          redirectToLogin((res.data && res.data.message) || "登录状态已失效，请重新登录");
        }

        reject(buildError(res, "请求失败"));
      },
      fail() {
        reject(new Error("无法连接后台服务，请先启动 mrs-server"));
      }
    });
  });
}

module.exports = {
  request,
  redirectToLogin
};
