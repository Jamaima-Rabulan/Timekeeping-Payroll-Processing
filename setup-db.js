import "dotenv/config";
import mysql from "mysql2/promise";
import { sequelize, Attendance, EmployeeSchedule, OvertimeRequest, PayrollPeriod, PayrollRecord } from "./models/index.js";
import { localDateString } from "./utils/payroll.js";

// Usage: npm run setup-db   -> creates the database, the tables, and a little demo data (only if the tables are empty)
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
  console.log(`Database "${dbName}" is ready.`);
  await sequelize.authenticate();
 for (const model of [
    Attendance,
    EmployeeSchedule,
    OvertimeRequest,
    PayrollPeriod,
    PayrollRecord
]) {
    await model.sync();
}

const [columns] = await sequelize.query(
    "SHOW COLUMNS FROM AttendanceRecord LIKE 'night_differential_hours'"
);

if (columns.length === 0) {
    await sequelize.query(`
        ALTER TABLE AttendanceRecord
        ADD COLUMN night_differential_hours DECIMAL(8,2)
        NOT NULL DEFAULT 0
    `);

    console.log("Night differential column added successfully.");
} else {
    console.log("Night differential column already exists.");
}
  console.log("Tables synced successfully.");

  if ((await EmployeeSchedule.count()) === 0) {
    await EmployeeSchedule.bulkCreate([
      { employee_id: 1, employee_name: "Maria Santos", shift_name: "Morning", work_day: "Monday", start_time: "08:00:00", end_time: "17:00:00" },
      { employee_id: 2, employee_name: "Juan Dela Cruz", shift_name: "Night", work_day: "Monday", start_time: "20:00:00", end_time: "05:00:00" },
    ]);
    console.log("Demo schedules inserted.");
  }
  if ((await Attendance.count()) === 0) {
    const day = localDateString();
    await Attendance.bulkCreate([
      { employee_id: 1, employee_name: "Maria Santos", work_date: day, time_in: `${day} 08:00:00`, time_out: `${day} 17:00:00`, hours_worked: 8, overtime_hours: 1, status: "Present" },
    ]);
    console.log("Demo attendance inserted.");
  }
  console.log("Setup complete. Start the app with: npm run xian");
} catch (error) {
  console.error("Database setup failed:", error.message);
  process.exitCode = 1;
} finally {
  if (root) await root.end();
  await sequelize.close();
}
