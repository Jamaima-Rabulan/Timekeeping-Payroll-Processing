import "dotenv/config";
import mysql from "mysql2/promise";
import {sequelize,Attendance,EmployeeSchedule,OvertimeRequest,PayrollPeriod,PayrollRecord,SyncedEmployee} from "./models/index.js";

// Usage:  npm run migrate            -> creates missing tables (never drops anything)
//         npm run migrate -- --alter -> also updates existing Module 3 tables to match the models
//                                        (needed once if you ran the older version of this module)
const alter = process.argv.includes("--alter");
const dbName = process.env.DB_NAME || "apexstay_erp";

let root;
try {
  root = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
  });
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  console.log(`✅ Database "${dbName}" is ready`);

  await sequelize.authenticate();
  console.log("✅ Connected to MySQL database!");

  // Only Module 3 tables are touched. Never force:true — the database is shared with the other ApexStay modules.
  for (const model of [Attendance,EmployeeSchedule, OvertimeRequest,PayrollPeriod,PayrollRecord,SyncedEmployee]) {
    await model.sync(alter ? { alter: true } : {});
  }
  console.log(`✅ Module 3 tables ${alter ? "synchronized (alter)" : "created if missing"}: ${dbName}`);
} catch (err) {
  console.error("❌ Migration failed:", err.message);
  process.exitCode = 1;
} finally {
  if (root) await root.end();
  await sequelize.close();
}
