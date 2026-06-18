const fs = require("fs");
const path = require("path");
const { Worker } = require("worker_threads");

const DB_PATH = path.resolve(__dirname, "../../data/db.json");
const SCHEMA_PATH = path.resolve(__dirname, "../../mysql/schema.sql");
const WORKER_PATH = path.resolve(__dirname, "./mysql-worker.js");
const MYSQL_HOST = process.env.MYSQL_HOST || "127.0.0.1";
const MYSQL_PORT = Number(process.env.MYSQL_PORT || 3306);
const MYSQL_USER = process.env.MYSQL_USER || "root";
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || "";
const MYSQL_DATABASE = process.env.MYSQL_DATABASE || "mrs_system";
const STATE_TABLE = "app_state";

let initialized = false;
let initializing = false;

function now() {
  return new Date().toISOString();
}

function runRunner(payload) {
  const outputPath = path.resolve(__dirname, `../../.tmp-mysql-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  const signal = new Int32Array(new SharedArrayBuffer(4));

  const worker = new Worker(WORKER_PATH, {
    workerData: {
      outputPath,
      signalBuffer: signal.buffer,
      payload: {
        host: MYSQL_HOST,
        port: MYSQL_PORT,
        user: MYSQL_USER,
        password: MYSQL_PASSWORD,
        database: MYSQL_DATABASE,
        ...payload
      }
    }
  });

  try {
    while (Atomics.load(signal, 0) === 0) {
      Atomics.wait(signal, 0, 0, 10000);
    }

    const raw = fs.readFileSync(outputPath, "utf8");
    const parsed = JSON.parse(raw || "{}");
    if (parsed && parsed.error) {
      const error = new Error(parsed.error.message || "MySQL 操作失败");
      error.code = parsed.error.code || "MYSQL_ERROR";
      throw error;
    }
    return parsed.result;
  } finally {
    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath);
    }
    worker.terminate().catch(() => {});
  }
}

function query(sql, params = [], options = {}) {
  return runRunner({ sql, params, admin: Boolean(options.admin) });
}

function writeStateDirect(db) {
  const payload = JSON.stringify(db, null, 2);
  query(
    `
      INSERT INTO ${STATE_TABLE} (id, payload, updated_at)
      VALUES (1, ?, NOW())
      ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = NOW();
    `,
    [payload]
  );
  fs.writeFileSync(DB_PATH, payload, "utf8");
  return db;
}

function ensureSchema() {
  if (initialized || initializing) return;
  initializing = true;
  const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8").replace(/^\uFEFF/, "");
  query(schemaSql, [], { admin: true });
  const rows = query(`SELECT COUNT(*) AS total FROM ${STATE_TABLE} WHERE id = 1;`);
  const count = Number((rows && rows[0] && rows[0].total) || 0);
  if (!count) {
    const seed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    writeStateDirect(seed);
  }
  initialized = true;
  initializing = false;
}

function readState() {
  ensureSchema();
  const rows = query(`SELECT payload FROM ${STATE_TABLE} WHERE id = 1 LIMIT 1;`);
  const payload = rows && rows[0] ? rows[0].payload : "";
  if (!payload) {
    const backup = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    writeStateDirect(backup);
    return backup;
  }
  const db = JSON.parse(typeof payload === "string" ? payload : String(payload));
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
  return db;
}

function readDb() {
  return readState();
}

function writeDb(db) {
  ensureSchema();
  return writeStateDirect(db);
}

function updateDb(mutator) {
  const db = readDb();
  mutator(db);
  writeDb(db);
  return db;
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createOrderNo(db) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const count = (db.workOrders || []).filter((item) => item.orderNo.startsWith(`BX${stamp}`)).length + 1;
  return `BX${stamp}${String(count).padStart(3, "0")}`;
}

function appendOrderLog(order, type, actor, message, extra = {}) {
  if (!Array.isArray(order.logs)) {
    order.logs = [];
  }

  order.logs.unshift({
    id: createId("log"),
    type,
    actor,
    message,
    createdAt: now(),
    ...extra
  });
  order.updatedAt = now();
}

module.exports = {
  DB_PATH,
  SCHEMA_PATH,
  MYSQL_DATABASE,
  now,
  readDb,
  writeDb,
  updateDb,
  createId,
  createOrderNo,
  appendOrderLog
};