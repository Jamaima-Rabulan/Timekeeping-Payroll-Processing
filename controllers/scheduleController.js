import { EmployeeSchedule } from "../models/scheduleModel.js";
import { asyncHandler, pick } from "../utils/http.js";

const FIELDS = ["employee_id", "employee_name", "shift_name", "work_day", "start_time", "end_time", "effective_from", "effective_to"];

export const listSchedules = asyncHandler(async (_req, res) => {
  res.json(await EmployeeSchedule.findAll({ order: [["id", "DESC"]] }));
});

export const createSchedule = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (data.effective_from && data.effective_to && data.effective_to < data.effective_from) {
    return res.status(400).json({ error: "'Effective to' must be on or after 'Effective from'." });
  }
  res.status(201).json(await EmployeeSchedule.create(data));
});

export const updateSchedule = asyncHandler(async (req, res) => {
  const row = await EmployeeSchedule.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Schedule not found" });
  await row.update(pick(req.body, FIELDS));
  res.json(row);
});

export const deleteSchedule = asyncHandler(async (req, res) => {
  const row = await EmployeeSchedule.findByPk(req.params.id);
  if (!row) return res.status(404).json({ error: "Schedule not found" });
  await row.destroy();
  res.json({ message: "Schedule deleted" });
});
