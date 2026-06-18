const fs = require("fs");
const mysql = require("mysql2/promise");

async function main() {
  const raw = fs.readFileSync(0, "utf8");
  const input = JSON.parse(raw || "{}");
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
    process.stdout.write(JSON.stringify({ result: rows }));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  process.stdout.write(JSON.stringify({
    error: {
      message: error.message || "MySQL 操作失败",
      code: error.code || "MYSQL_ERROR"
    }
  }));
  process.exit(1);
});