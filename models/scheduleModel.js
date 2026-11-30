import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

export const EmployeeSchedule = sequelize.define("EmployeeSchedule", {
  employee_id: { type: DataTypes.INTEGER, allowNull: false },
  employee_name: { type: DataTypes.STRING, allowNull: false },
  shift_name: { type: DataTypes.STRING, allowNull: false },
  work_day: { type: DataTypes.ENUM("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"), allowNull: false },
  start_time: { type: DataTypes.TIME, allowNull: false },
  end_time: { type: DataTypes.TIME, allowNull: false },
  effective_from: { type: DataTypes.DATEONLY, allowNull: true },
  effective_to: { type: DataTypes.DATEONLY, allowNull: true },
}, { tableName: "EmployeeSchedule", underscored: true });

export { sequelize };
