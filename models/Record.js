import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

// Module-owned table. Other ApexStay modules use the same database and refer to shared records by ID.
export const Record = sequelize.define("AttendanceRecord", {
  employee_id: { type: DataTypes.INTEGER, allowNull: true },
  employee_name: { type: DataTypes.STRING, allowNull: false },
  work_date: { type: DataTypes.DATEONLY, allowNull: true },
  time_in: { type: DataTypes.STRING, allowNull: true },
  time_out: { type: DataTypes.STRING, allowNull: true },
  hours_worked: { type: DataTypes.DECIMAL(12,2), allowNull: true },
  overtime_hours: { type: DataTypes.DECIMAL(12,2), allowNull: true },
  payroll_period: { type: DataTypes.STRING, allowNull: true },
  gross_pay: { type: DataTypes.DECIMAL(12,2), allowNull: true },
  status: { type: DataTypes.STRING, allowNull: true }
}, { tableName: "AttendanceRecord", timestamps: true, underscored: true });
