const fs = require("fs");
const mysql = require("mysql2/promise");
const { workerData } = require("worker_threads");

const signal = new Int32Array(workerData.signalBuffer);

async function main() {
  const input = workerData.payload || {};
  const connection = await mysql.createConnection({
    host: input.host || "127.0.0.1",
    port: Number(input.port || 3306),
    user: input.user || "root",
    password: input.password || "",
    database: input.admin ? undefined : (input.database || "mrs_system"),
    multipleStatements: true,
    charset: "utf8mb4"
  });

  try {
    const [rows] = await connection.query(input.sql || "SELECT 1", input.params || []);
    fs.writeFileSync(workerData.outputPath, JSON.stringify({ result: rows }), "utf8");
  } finally {
    await connection.end();
  }
}

main()
  .catch((error) => {
    fs.writeFileSync(workerData.outputPath, JSON.stringify({
      error: {
        message: error.message || "MySQL 操作失败",
        code: error.code || "MYSQL_ERROR"
      }
    }), "utf8");
  })
  .finally(() => {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0, 1);
  });