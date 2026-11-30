import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

export const OvertimeRequest = sequelize.define("OvertimeRequest", {
  employee_id: { type: DataTypes.INTEGER, allowNull: false },
  employee_name: { type: DataTypes.STRING, allowNull: false },
  work_date: { type: DataTypes.DATEONLY, allowNull: false },
  requested_hours: { type: DataTypes.DECIMAL(8, 2), allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM("Pending", "Approved", "Rejected"), allowNull: false, defaultValue: "Pending" },
  approved_by: { type: DataTypes.STRING, allowNull: true },
  decision_note: { type: DataTypes.TEXT, allowNull: true },
}, { tableName: "OvertimeRequest", underscored: true });

export { sequelize };
