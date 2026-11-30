
import express from "express";

import { dashboard } from "../controllers/homeController.js";
import { loginPage, login, logout } from "../controllers/authController.js";
import { receiveHREvent } from "../controllers/hrIntegrationController.js";

import {
    listAttendance,
    createAttendance,
    updateAttendance,
    deleteAttendance,
    clock
} from "../controllers/attendanceController.js";

import {
    listSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule
} from "../controllers/scheduleController.js";

import {
    listOvertime,
    createOvertime,
    decideOvertime,
    deleteOvertime
} from "../controllers/overtimeController.js";

import {
    listPeriods,
    createPeriod,
    generatePayroll,
    listPayrollRecords,
    markPaid,
    deletePayrollRecord,
    deletePayrollPeriod
} from "../controllers/payrollController.js";

import {
    requireHRAuth,
    redirectIfAuthenticated
} from "../middleware/auth.js";

const router = express.Router();

// ========================================
// PUBLIC AUTHENTICATION ROUTES
// ========================================

router.get("/login", redirectIfAuthenticated, loginPage);
router.post("/login", login);
router.post("/logout", logout);

// ========================================
// PROTECTED ROUTES
// All routes below require a valid HR JWT.
// ========================================

router.post("/api/integrations/hr/events", receiveHREvent);

router.use(requireHRAuth);

// Dashboard
router.get("/", dashboard);

// Attendance
router.get("/api/attendance", listAttendance);
router.post("/api/attendance", createAttendance);
router.post("/api/attendance/clock", clock);
router.put("/api/attendance/:id", updateAttendance);
router.delete("/api/attendance/:id", deleteAttendance);

// Schedules
router.get("/api/schedules", listSchedules);
router.post("/api/schedules", createSchedule);
router.put("/api/schedules/:id", updateSchedule);
router.delete("/api/schedules/:id", deleteSchedule);

// Overtime
router.get("/api/overtime", listOvertime);
router.post("/api/overtime", createOvertime);
router.patch("/api/overtime/:id/decision", decideOvertime);
router.delete("/api/overtime/:id", deleteOvertime);

// Payroll periods
router.get("/api/payroll/periods", listPeriods);
router.post("/api/payroll/periods", createPeriod);
router.post("/api/payroll/periods/:id/generate", generatePayroll);

// Payroll records
router.get("/api/payroll/records", listPayrollRecords);
router.patch("/api/payroll/records/:id/paid", markPaid);
router.delete("/api/payroll/records/:id", deletePayrollRecord);
router.delete("/api/payroll/periods/:id", deletePayrollPeriod);

export default router;
