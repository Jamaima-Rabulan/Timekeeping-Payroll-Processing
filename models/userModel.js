import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

export const User = sequelize.define("User", {
  username: { type: DataTypes.STRING(80), allowNull: false, unique: true },
  password_hash: { type: DataTypes.STRING(255), allowNull: false },
  role: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "HR Manager" }
}, { tableName: "users", timestamps: true, underscored: true });
