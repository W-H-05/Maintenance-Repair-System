const crypto = require("crypto");
const https = require("https");

const WECHAT_PAY_APP_ID = process.env.WECHAT_PAY_APP_ID || "";
const WECHAT_PAY_MCH_ID = process.env.WECHAT_PAY_MCH_ID || "";
const WECHAT_PAY_API_V3_KEY = process.env.WECHAT_PAY_API_V3_KEY || "";
const WECHAT_PAY_SERIAL_NO = process.env.WECHAT_PAY_SERIAL_NO || "";
const WECHAT_PAY_PRIVATE_KEY = process.env.WECHAT_PAY_PRIVATE_KEY || "";
const WECHAT_PAY_NOTIFY_URL = process.env.WECHAT_PAY_NOTIFY_URL || "";
const WECHAT_PAY_REFUND_NOTIFY_URL = process.env.WECHAT_PAY_REFUND_NOTIFY_URL || "";

const API_HOST = "api.mch.weixin.qq.com";

function createNonceStr(length = 32) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function buildAuthorization(method, path, body) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonceStr = createNonceStr();
  const signString = [method, path, timestamp, nonceStr, body || "", ""].join("\n");
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(signString);
  const signature = sign.sign(WECHAT_PAY_PRIVATE_KEY, "base64");
  return {
    authorization: `WECHATPAY2-SHA256-RSA2048 mchid="${WECHAT_PAY_MCH_ID}",nonce_str="${nonceStr}",timestamp="${timestamp}",serial_no="${WECHAT_PAY_SERIAL_NO}",signature="${signature}"`,
    timestamp,
    nonceStr
  };
}

function requestV3(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : "";
    const { authorization } = buildAuthorization(method, path, bodyStr);

    const options = {
      hostname: API_HOST,
      path,
      method,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": authorization,
        "User-Agent": "MRS-Campus/1.0"
      }
    };

    const req = https.request(options, (res) => {
      let raw = "";
      res.on("data", (chunk) => { raw += chunk; });
      res.on("end", () => {
        const result = { status: res.statusCode, headers: res.headers };
        try {
          result.data = raw ? JSON.parse(raw) : {};
        } catch (e) {
          result.data = { raw };
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(result);
        } else {
          const err = new Error((result.data && result.data.message) || `微信支付请求失败 (${res.statusCode})`);
          err.status = res.statusCode;
          err.data = result.data;
          reject(err);
        }
      });
    });

    req.on("error", (e) => reject(new Error("微信支付接口请求失败: " + e.message)));
    if (bodyStr) {
      req.write(bodyStr);
    }
    req.end();
  });
}

function decryptCallbackResource(resource) {
  const { algorithm, ciphertext, associated_data, nonce } = resource;
  if (algorithm !== "AEAD_AES_256_GCM") {
    throw new Error("不支持的加密算法: " + algorithm);
  }
  const ciphertextBuffer = Buffer.from(ciphertext, "base64");
  const authTag = ciphertextBuffer.subarray(ciphertextBuffer.length - 16);
  const data = ciphertextBuffer.subarray(0, ciphertextBuffer.length - 16);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    Buffer.from(WECHAT_PAY_API_V3_KEY),
    Buffer.from(nonce)
  );
  decipher.setAuthTag(authTag);
  decipher.setAAD(Buffer.from(associated_data || ""));
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function verifyCallbackSignature(headers, body) {
  const timestamp = headers["wechatpay-timestamp"];
  const nonce = headers["wechatpay-nonce"];
  const signature = headers["wechatpay-signature"];
  const serial = headers["wechatpay-serial"];
  if (!timestamp || !nonce || !signature || !serial) {
    return false;
  }
  const signString = [timestamp, nonce, body || "", ""].join("\n");
  const verify = crypto.createVerify("RSA-SHA256");
  verify.update(signString);
  return verify.verify(WECHAT_PAY_PRIVATE_KEY, signature, "base64");
}

function jsapiPrepay(order) {
  const path = "/v3/pay/transactions/jsapi";
  const body = {
    appid: WECHAT_PAY_APP_ID,
    mchid: WECHAT_PAY_MCH_ID,
    description: order.description || "校园维修工单",
    out_trade_no: order.outTradeNo,
    notify_url: WECHAT_PAY_NOTIFY_URL,
    amount: {
      total: Math.round((order.amount || 0) * 100),
      currency: "CNY"
    },
    payer: {
      openid: order.openid
    }
  };
  if (order.timeExpire) {
    body.time_expire = order.timeExpire;
  }
  if (order.attach) {
    body.attach = order.attach;
  }
  return requestV3("POST", path, body);
}

function buildJsapiSign(prepayId) {
  const appId = WECHAT_PAY_APP_ID;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonceStr = createNonceStr();
  const packageStr = `prepay_id=${prepayId}`;
  const signString = [appId, timestamp, nonceStr, packageStr, ""].join("\n");
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(signString);
  const paySign = sign.sign(WECHAT_PAY_PRIVATE_KEY, "base64");
  return {
    appId,
    timeStamp: timestamp,
    nonceStr,
    package: packageStr,
    signType: "RSA",
    paySign
  };
}

function queryOrderByOutTradeNo(outTradeNo) {
  const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${WECHAT_PAY_MCH_ID}`;
  return requestV3("GET", path);
}

function closeOrder(outTradeNo) {
  const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}/close`;
  return requestV3("POST", path, { mchid: WECHAT_PAY_MCH_ID });
}

function applyRefund(refund) {
  const path = "/v3/refund/domestic/refunds";
  const body = {
    out_trade_no: refund.outTradeNo,
    out_refund_no: refund.outRefundNo,
    reason: refund.reason || "用户取消工单退款",
    notify_url: WECHAT_PAY_REFUND_NOTIFY_URL || WECHAT_PAY_NOTIFY_URL,
    amount: {
      refund: Math.round((refund.amount || 0) * 100),
      total: Math.round((refund.total || 0) * 100),
      currency: "CNY"
    }
  };
  if (refund.fundsAccount) {
    body.funds_account = refund.fundsAccount;
  }
  return requestV3("POST", path, body);
}

function queryRefund(outRefundNo) {
  const path = `/v3/refund/domestic/refunds/${encodeURIComponent(outRefundNo)}`;
  return requestV3("GET", path);
}

function isConfigured() {
  return Boolean(WECHAT_PAY_MCH_ID && WECHAT_PAY_SERIAL_NO && WECHAT_PAY_PRIVATE_KEY && WECHAT_PAY_API_V3_KEY);
}

module.exports = {
  WECHAT_PAY_APP_ID,
  WECHAT_PAY_MCH_ID,
  WECHAT_PAY_NOTIFY_URL,
  applyRefund,
  buildJsapiSign,
  closeOrder,
  createNonceStr,
  decryptCallbackResource,
  isConfigured,
  jsapiPrepay,
  queryOrderByOutTradeNo,
  queryRefund,
  requestV3,
  verifyCallbackSignature
};