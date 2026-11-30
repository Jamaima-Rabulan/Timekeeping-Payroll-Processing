
import { OvertimeRequest } from "../models/overtimeModel.js";
import { Attendance } from "../models/attendanceModel.js";
import { asyncHandler, pick, num } from "../utils/http.js";

export const listOvertime = asyncHandler(async (_req, res) => {
    res.json(
        await OvertimeRequest.findAll({
            order: [["id", "DESC"]]
        })
    );
});

export const createOvertime = asyncHandler(async (req, res) => {
    const data = pick(req.body, [
        "employee_id",
        "employee_name",
        "work_date",
        "reason"
    ]);

    if (
        !data.employee_id ||
        !data.employee_name ||
        !data.work_date
    ) {
        return res.status(400).json({
            error: "Employee ID, employee name and work date are required."
        });
    }

    const attendance = await Attendance.findOne({
        where: {
            employee_id: Number(data.employee_id),
            work_date: data.work_date
        }
    });

    if (!attendance || !attendance.time_in || !attendance.time_out) {
        return res.status(400).json({
            error: "Completed attendance record is required before requesting overtime."
        });
    }

    const availableOvertime = num(attendance.overtime_hours);

    if (availableOvertime <= 0) {
        return res.status(400).json({
            error: "No computed overtime hours found in attendance."
        });
    }

    const existing = await OvertimeRequest.findOne({
        where: {
            employee_id: Number(data.employee_id),
            work_date: data.work_date,
            status: "Pending"
        }
    });

    if (existing) {
        return res.status(409).json({
            error: "A pending overtime request already exists for this attendance."
        });
    }

    const requestedHours = availableOvertime;

    const row = await OvertimeRequest.create({
        ...data,
        employee_id: Number(data.employee_id),
        requested_hours: requestedHours,
        status: "Pending"
    });

    return res.status(201).json({
        ...row.toJSON(),
        attendance_overtime_hours: availableOvertime
    });
});


export const decideOvertime = asyncHandler(async (req, res) => {
    const row = await OvertimeRequest.findByPk(req.params.id);

    if (!row) {
        return res.status(404).json({
            error: "Request not found"
        });
    }

    const { status, approved_by, decision_note } = req.body;

    if (!["Approved", "Rejected"].includes(status)) {
        return res.status(400).json({
            error: "Status must be Approved or Rejected"
        });
    }

    if (row.status !== "Pending") {
        return res.status(409).json({
            error: `This request was already ${row.status.toLowerCase()}.`
        });
    }

    const attendance = await Attendance.findOne({
        where: {
            employee_id: row.employee_id,
            work_date: row.work_date
        }
    });

    if (!attendance) {
        return res.status(404).json({
            error: "Attendance record not found."
        });
    }

    if (status === "Approved") {
        const availableOvertime = num(attendance.overtime_hours);

        if (num(row.requested_hours) > availableOvertime) {
            return res.status(400).json({
                error: "Requested overtime exceeds the recorded attendance overtime."
            });
        }
    }

    await row.update({
        status,
        approved_by,
        decision_note
    });

    // Send approved overtime to HR
    if (status === "Approved") {
        const hrUrl = process.env.HR_API_URL;
        const token = process.env.PAYROLL_SYNC_TOKEN;

        if (!hrUrl || !token) {
            return res.status(200).json({
                ...row.toJSON(),
                hr_sync_success: false,
                hr_sync_message: "HR_API_URL or PAYROLL_SYNC_TOKEN is missing."
            });
        }

        try {
            const response = await fetch(
                hrUrl.replace(/\/$/, "") + "/api/integrations/timekeeping/events",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        source: "ApexStay Timekeeping",
                        event: "overtime.approved",
                        payload: {
                            overtime_request_id: row.id,
                            employee_id: row.employee_id,
                            employee_name: row.employee_name,
                            work_date: row.work_date,
                            approved_hours: num(row.requested_hours),
                            approved_by: approved_by || null,
                            decision_note: decision_note || null
                        },
                        occurred_at: new Date().toISOString()
                    })
                }
            );

            const responseText = await response.text();

            if (!response.ok) {
                console.error("HR overtime sync rejected:", response.status, responseText);

                return res.status(200).json({
                    ...row.toJSON(),
                    hr_sync_success: false,
                    hr_sync_message: responseText
                });
            }

            return res.status(200).json({
                ...row.toJSON(),
                hr_sync_success: true,
                hr_sync_message: "Approved overtime successfully sent to HR."
            });

        } catch (error) {
            console.error("HR overtime sync failed:", error.message);

            return res.status(200).json({
                ...row.toJSON(),
                hr_sync_success: false,
                hr_sync_message: error.message
            });
        }
    }

    return res.json(row);
});


export const deleteOvertime = asyncHandler(async (req, res) => {
    const row = await OvertimeRequest.findByPk(req.params.id);

    if (!row) {
        return res.status(404).json({
            error: "Overtime request not found"
        });
    }

    await row.destroy();

    return res.json({
        message: "Overtime request deleted"
    });
});
