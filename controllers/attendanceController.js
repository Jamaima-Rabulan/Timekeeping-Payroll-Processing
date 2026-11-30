import { Op } from "sequelize";
import { Attendance } from "../models/attendanceModel.js";
import { EmployeeSchedule } from "../models/scheduleModel.js";
import { asyncHandler, pick, num } from "../utils/http.js";
import {
    localDateString,
    calculateWorkedHours,
    calculateNightDifferentialHours
} from "../utils/payroll.js";

const FIELDS = ["employee_id", "employee_name", "work_date", "time_in", "time_out", "hours_worked", "overtime_hours", "status", "notes"];

function weekdayName(dateString) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
}

async function findSchedule(employeeId, workDate) {
  const schedules = await EmployeeSchedule.findAll({ where: { employee_id: employeeId } });
  const day = weekdayName(workDate);
  return schedules.find(s =>
    s.work_day === day &&
    (!s.effective_from || s.effective_from <= workDate) &&
    (!s.effective_to || s.effective_to >= workDate)
  ) || null;
}

async function calculateAttendance(data) {
  if (!data.time_in || !data.time_out || !data.work_date) return data;
  const schedule = await findSchedule(data.employee_id, data.work_date);
  const result = calculateWorkedHours(data.time_in, data.time_out, schedule);
  data.hours_worked = result.regular;
  data.overtime_hours = result.overtime;
  return data;
}

export const listAttendance = asyncHandler(async (_req, res) => {
  res.json(await Attendance.findAll({ order: [["work_date", "DESC"], ["id", "DESC"]] }));
});

export const createAttendance = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (!data.employee_id || !data.employee_name || !data.work_date) {
    return res.status(400).json({ error: "Employee ID, employee name and work date are required." });
  }
  data.employee_id = Number(data.employee_id);
  if (data.hours_worked !== undefined) data.hours_worked = num(data.hours_worked);
  if (data.overtime_hours !== undefined) data.overtime_hours = num(data.overtime_hours);
  if (data.time_in && data.time_out && new Date(data.time_out) <= new Date(data.time_in)) {
    return res.status(400).json({ error: "Time out must be later than time in." });
  }
  if (data.time_in && data.time_out) await calculateAttendance(data);
  if (Number(data.hours_worked || 0) < 0 || Number(data.overtime_hours || 0) < 0) {
    return res.status(400).json({ error: "Hours cannot be negative." });
  }
  const exists = await Attendance.findOne({ where: { employee_id: data.employee_id, work_date: data.work_date } });
  if (exists) return res.status(409).json({ error: "An attendance record already exists for that employee on that date. Edit it instead." });
  res.status(201).json(await Attendance.create(data));
});

export const updateAttendance = asyncHandler(async (req, res) => {
  const row = await Attendance.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Attendance not found" });
  const data = pick(req.body, FIELDS);
  const merged = { ...row.toJSON(), ...data };
  if (merged.time_in && merged.time_out && new Date(merged.time_out) <= new Date(merged.time_in)) {
    return res.status(400).json({ error: "Time out must be later than time in." });
  }
  if (merged.time_in && merged.time_out) {
    const computed = await calculateAttendance(merged);
    data.hours_worked = computed.hours_worked;
    data.overtime_hours = computed.overtime_hours;
  }
  await row.update(data);
  res.json(row);
});


export const clock = asyncHandler(async (req, res) => {
    const { employee_id, employee_name, action } = req.body;

    if (
        !employee_id ||
        !employee_name ||
        !["in", "out"].includes(action)
    ) {
        return res.status(400).json({
            error: "employee_id, employee_name and action (in/out) are required"
        });
    }

    const employeeId = Number(employee_id);
    const now = new Date();
    const today = localDateString(now);

    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = localDateString(yesterdayDate);

    if (action === "in") {
        const unfinished = await Attendance.findOne({
            where: {
                employee_id: employeeId,
                work_date: { [Op.in]: [today, yesterday] },
                time_in: { [Op.ne]: null },
                time_out: null
            },
            order: [["work_date", "DESC"]]
        });

        if (unfinished) {
            return res.status(409).json({
                error: "You already have an unfinished attendance. Please clock out first."
            });
        }

        const existingToday = await Attendance.findOne({
            where: {
                employee_id: employeeId,
                work_date: today
            }
        });

        if (existingToday?.time_in) {
            return res.status(409).json({
                error: "Clock-in already recorded for today."
            });
        }

        const row = existingToday
            ? await existingToday.update({
                employee_name,
                time_in: now,
                time_out: null,
                hours_worked: 0,
                overtime_hours: 0,
                night_differential_hours: 0,
                status: "Present"
            })
            : await Attendance.create({
                employee_id: employeeId,
                employee_name,
                work_date: today,
                time_in: now,
                time_out: null,
                hours_worked: 0,
                overtime_hours: 0,
                night_differential_hours: 0,
                status: "Present"
            });

        return res.json(row);
    }

    const row = await Attendance.findOne({
        where: {
            employee_id: employeeId,
            work_date: { [Op.in]: [today, yesterday] },
            time_in: { [Op.ne]: null },
            time_out: null
        },
        order: [["work_date", "DESC"]]
    });

    if (!row) {
        return res.status(400).json({
            error: "No unfinished clock-in record found. Please clock in first."
        });
    }

    const originalWorkDate = String(row.work_date).slice(0, 10);

    const schedule = await findSchedule(
        employeeId,
        originalWorkDate
    );

    const hours = calculateWorkedHours(
        row.time_in,
        now,
        schedule
    );

    const nightHours = calculateNightDifferentialHours(
        row.time_in,
        now
    );

    await row.update({
        time_out: now,
        hours_worked: hours.regular,
        overtime_hours: hours.overtime,
        night_differential_hours: nightHours,
        status: "Present"
    });

    return res.json({
        ...row.toJSON(),
        total_hours: hours.total,
        night_differential_hours: nightHours
    });
});


export const deleteAttendance = asyncHandler(async (req, res) => {
  const row = await Attendance.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Attendance record not found" });
  await row.destroy();
  res.json({ message: "Attendance record deleted" });
});
