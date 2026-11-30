
import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";

// One attendance entry per employee per day.
export const Attendance = sequelize.define("AttendanceRecord", {
    employee_id: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    employee_name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    work_date: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    time_in: {
        type: DataTypes.DATE,
        allowNull: true
    },
    time_out: {
        type: DataTypes.DATE,
        allowNull: true
    },
    hours_worked: {
        type: DataTypes.DECIMAL(8, 2),
        allowNull: false,
        defaultValue: 0
    },
    overtime_hours: {
        type: DataTypes.DECIMAL(8, 2),
        allowNull: false,
        defaultValue: 0
    },
    night_differential_hours: {
        type: DataTypes.DECIMAL(8, 2),
        allowNull: false,
        defaultValue: 0
    },
    status: {
        type: DataTypes.ENUM("Present", "Late", "Absent", "Incomplete"),
        allowNull: false,
        defaultValue: "Present"
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    }
}, {
    tableName: "AttendanceRecord",
    underscored: true,
    indexes: [
        {
            unique: true,
            name: "uniq_attendance_employee_day",
            fields: ["employee_id", "work_date"]
        }
    ]
});

export { sequelize };
