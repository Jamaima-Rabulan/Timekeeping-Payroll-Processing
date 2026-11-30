
import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

export const SyncedEmployee = sequelize.define("SyncedEmployee", {
    employee_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true
    },
    employee_code: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    first_name: {
        type: DataTypes.STRING(100),
        allowNull: false
    },
    last_name: {
        type: DataTypes.STRING(100),
        allowNull: false
    },
    email: {
        type: DataTypes.STRING(150),
        allowNull: true
    },
    phone: {
        type: DataTypes.STRING(30),
        allowNull: true
    },
    department_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    position_id: {
    type: DataTypes.INTEGER,
    allowNull: true
},
daily_rate: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
},
    employment_status: {
        type: DataTypes.STRING(30),
        allowNull: true
    },
    employment_type: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    employment_category: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    hire_date: {
        type: DataTypes.DATEONLY,
        allowNull: true
    },
    archived: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    }
}, {
    tableName: "SyncedEmployees",
    underscored: true
});
