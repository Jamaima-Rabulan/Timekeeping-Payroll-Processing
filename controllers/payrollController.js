import { Op } from "sequelize";
import { sequelize } from "../models/db.js";
import { Attendance } from "../models/attendanceModel.js";
import { OvertimeRequest } from "../models/overtimeModel.js";
import { PayrollPeriod } from "../models/payrollPeriodModel.js";
import { PayrollRecord } from "../models/payrollRecordModel.js";
import { asyncHandler, pick, num } from "../utils/http.js";
import { computePay, payableOvertime, round2, calculateNightDifferentialHours } from "../utils/payroll.js";
import { SyncedEmployee } from "../models/syncedEmployeeModel.js";

export const listPeriods = asyncHandler(async (_req, res) => {
  res.json(await PayrollPeriod.findAll({ order: [["start_date", "DESC"]] }));
});

export const createPeriod = asyncHandler(async (req, res) => {
  const data = pick(req.body, ["period_name", "start_date", "end_date", "pay_date"]);
  if (!data.period_name || !data.start_date || !data.end_date) {
    return res.status(400).json({ error: "Period name, start date and end date are required." });
  }
  if (data.end_date < data.start_date) return res.status(400).json({ error: "End date must be on or after start date" });
  const overlap = await PayrollPeriod.findOne({
    where: { start_date: { [Op.lte]: data.end_date }, end_date: { [Op.gte]: data.start_date } },
  });
  if (overlap) return res.status(409).json({ error: `This range overlaps with "${overlap.period_name}". Employees would be paid twice for the same days.` });
  res.status(201).json(await PayrollPeriod.create(data));
});


export const generatePayroll = asyncHandler(async (req, res) => {
  const period = await PayrollPeriod.findByPk(req.params.id);
  if (!period) return res.status(404).json({ error: "Payroll period not found" });

  const deductions = num(req.body.deductions);
  const multiplier = num(req.body.overtime_multiplier, 1.25);
  const nightDifferentialRate = num(req.body.night_differential_rate, 0.10);
  if (deductions < 0) return res.status(400).json({ error: "Deductions cannot be negative." });
  if (multiplier < 1) return res.status(400).json({ error: "Overtime multiplier cannot be less than 1." });
  if (nightDifferentialRate < 0 || nightDifferentialRate > 1) {
    return res.status(400).json({ error: "Night differential rate must be between 0 and 1 (0% to 100%)." });
  }

  const range = { [Op.between]: [period.start_date, period.end_date] };
  const [attendance, approved] = await Promise.all([
    Attendance.findAll({ where: { work_date: range } }),
    OvertimeRequest.findAll({ where: { work_date: range, status: "Approved" } })
  ]);

  const totals = {};
  for (const a of attendance) {
    const t = (totals[a.employee_id] ??= {
      name: a.employee_name, regular: 0, recordedOt: 0, approvedOt: 0, nightHours: 0
    });
    const worked = Number(a.hours_worked || 0);
    const recordedOt = Number(a.overtime_hours || 0);
    t.regular += Math.max(0, worked);
    t.recordedOt += recordedOt;
    if (a.time_in && a.time_out) {
      t.nightHours += calculateNightDifferentialHours(a.time_in, a.time_out);
    }
  }
  for (const request of approved) {
    if (totals[request.employee_id]) {
      totals[request.employee_id].approvedOt += Number(request.requested_hours || 0);
    }
  }

  const employeeIds = Object.keys(totals).map(Number);
  const employees = await SyncedEmployee.findAll({ where: { employee_id: { [Op.in]: employeeIds } } });
  const employeeMap = new Map(employees.map(employee => [Number(employee.employee_id), employee]));

  const rows = Object.entries(totals).map(([id, t]) => {
    const employee = employeeMap.get(Number(id));
    if (!employee) {
      const err = new Error(`Employee ID ${id} is not synchronized from HR.`);
      err.status = 400; throw err;
    }
    const dailyRate = Number(employee.daily_rate || 0);
    if (dailyRate <= 0) {
      const err = new Error(`Employee ${t.name} has no valid daily rate.`);
      err.status = 400; throw err;
    }
    const hourlyRate = round2(dailyRate / 8);
    const overtimeHours = payableOvertime(t.recordedOt, t.approvedOt);
    const pay = computePay({
      regularHours: round2(t.regular),
      overtimeHours,
      nightDifferentialHours: round2(t.nightHours),
      rate: hourlyRate,
      multiplier,
      nightDifferentialRate,
      deductions
    });
    return {
      payroll_period_id: period.id,
      employee_id: Number(id),
      employee_name: t.name,
      regular_hours: round2(t.regular),
      overtime_hours: overtimeHours,
      hourly_rate: hourlyRate,
      ...pay
    };
  });

  if (!rows.length) return res.status(400).json({ error: "No attendance records found inside this payroll period." });

  const records = await sequelize.transaction(async transaction => {
    const locked = await PayrollPeriod.findByPk(period.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (locked.status !== "Open" || (await PayrollRecord.count({ where: { payroll_period_id: period.id }, transaction }))) {
      const err = new Error("Payroll has already been generated for this period.");
      err.status = 409; throw err;
    }
    const created = await PayrollRecord.bulkCreate(rows, { transaction });
    await locked.update({ status: "Processed" }, { transaction });
    return created;
  });

  res.status(201).json({ message: "Payroll generated", count: records.length, records });
});

export const listPayrollRecords = asyncHandler(async (req, res) => {
    const where = req.query.period_id
        ? { payroll_period_id: req.query.period_id }
        : {};

    res.json(
        await PayrollRecord.findAll({
            where,
            order: [["id", "DESC"]]
        })
    );
});

export const markPaid = asyncHandler(async (req, res) => {
  const row = await PayrollRecord.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Payslip not found" });
  await row.update({ status: "Paid" });
  const unpaid = await PayrollRecord.count({ where: { payroll_period_id: row.payroll_period_id, status: { [Op.ne]: "Paid" } } });
  if (!unpaid) await PayrollPeriod.update({ status: "Paid" }, { where: { id: row.payroll_period_id } });
  res.json(row);
});


export const deletePayrollRecord = asyncHandler(async (req, res) => {
  const row = await PayrollRecord.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Payroll record not found" });
  const periodId = row.payroll_period_id;
  await sequelize.transaction(async (transaction) => {
    await row.destroy({ transaction });
    const remaining = await PayrollRecord.count({ where: { payroll_period_id: periodId }, transaction });
    const period = await PayrollPeriod.findByPk(periodId, { transaction });
    if (period && remaining === 0 && period.status !== "Paid") {
      await period.update({ status: "Open" }, { transaction });
    }
  });
  res.json({ message: "Payroll record deleted" });
});

export const deletePayrollPeriod = asyncHandler(async (req, res) => {
  const period = await PayrollPeriod.findByPk(req.params.id);
  if (!period) return res.status(404).json({ error: "Payroll period not found" });
  const records = await PayrollRecord.count({ where: { payroll_period_id: period.id } });
  if (records > 0) {
    return res.status(409).json({ error: "Delete the payroll records in this period first. This protects generated or paid payslips from accidental deletion." });
  }
  await period.destroy();
  res.json({ message: "Payroll period deleted" });
});




