import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

export const PayrollPeriod = sequelize.define("PayrollPeriod", {
  period_name: { type: DataTypes.STRING, allowNull: false },
  start_date: { type: DataTypes.DATEONLY, allowNull: false },
  end_date: { type: DataTypes.DATEONLY, allowNull: false },
  pay_date: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM("Open", "Processed", "Paid"), allowNull: false, defaultValue: "Open" },
}, { tableName: "PayrollPeriod", underscored: true });

export { sequelize };
