
import crypto from "node:crypto";
import {
    SyncedEmployee,
    Attendance,
    EmployeeSchedule,
    PayrollPeriod,
    PayrollRecord
} from "../models/index.js";

function combineDateAndTime(workDate, time) {
    if (!time) return null;

    const dateTime = new Date(`${workDate}T${time}`);

    if (Number.isNaN(dateTime.getTime())) {
        throw new Error(`Invalid attendance time: ${time}`);
    }

    return dateTime;
}


function getWorkedMinutes(start, end) {
    if (!start || !end) return 0;

    const toMinutes = (value) => {
        const parts = String(value).split(":");
        return Number(parts[0]) * 60 + Number(parts[1]);
    };

    let difference = toMinutes(end) - toMinutes(start);

    if (difference < 0) difference += 24 * 60;

    return difference;
}


function calculateAttendance(payload) {
    const segments = [
        [payload.morning_in, payload.morning_out],
        [payload.afternoon_in, payload.afternoon_out],
        [payload.night_in, payload.night_out]
    ];

    const validSegments = segments.filter(
        ([start, end]) => start && end
    );

    let totalMinutes = 0;
    let timeIn = null;
    let timeOut = null;

    for (const [start, end] of validSegments) {
        totalMinutes += getWorkedMinutes(start, end);

        if (!timeIn) timeIn = start;
        timeOut = end;
    }

    if (validSegments.length === 0) {
        timeIn = payload.check_in || null;
        timeOut = payload.check_out || null;

        if (timeIn && timeOut) {
            totalMinutes = getWorkedMinutes(timeIn, timeOut);
        }
    }

    const breakMinutes = Number(payload.break_minutes || 0)
        + Number(payload.lunch_break_minutes || 0)
        + Number(payload.dinner_break_minutes || 0);

    totalMinutes = Math.max(0, totalMinutes - breakMinutes);

    const hoursWorked = Number((totalMinutes / 60).toFixed(2));

    return {
        time_in: timeIn,
        time_out: timeOut,
        hours_worked: hoursWorked,
        overtime_hours: Number(
            Math.max(0, hoursWorked - 8).toFixed(2)
        )
    };
}

export const receiveHREvent = async (req, res) => {
    try {
        // Verify shared token
        const expectedToken = process.env.PAYROLL_SYNC_TOKEN;
        const authHeader = req.get("authorization") || "";

        const receivedToken = authHeader.startsWith("Bearer ")
            ? authHeader.slice(7)
            : "";

        if (!expectedToken) {
            return res.status(500).json({
                success: false,
                message: "PAYROLL_SYNC_TOKEN is not configured."
            });
        }

        const expected = Buffer.from(expectedToken);
        const received = Buffer.from(receivedToken);

        const validToken =
            expected.length === received.length &&
            crypto.timingSafeEqual(expected, received);

        if (!validToken) {
            return res.status(401).json({
                success: false,
                message: "Invalid integration token."
            });
        }

        const { source, payload } = req.body || {};
const event = String(req.body?.event || "").trim().toLowerCase();

        console.log("HR EVENT PAYLOAD:", JSON.stringify(payload, null, 2));

        if (!event || !payload || typeof payload !== "object") {
            return res.status(400).json({
                success: false,
                message: "Invalid event or payload."
            });
        }


        // PAYROLL HANDOFF FROM HR
        if (event === "hr.payroll.handoff") {
            const referenceCode = payload.reference_code;
            const employees = payload.employees;

            if (
                !referenceCode ||
                !Array.isArray(employees) ||
                employees.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid payroll handoff information."
                });
            }

            for (const item of employees) {
                const employeeId = Number(item.employee_id);

                if (!Number.isInteger(employeeId) || employeeId <= 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid employee ID in payroll handoff."
                    });
                }

                const employee = await SyncedEmployee.findOne({
                    where: { employee_id: employeeId }
                });

                if (!employee) {
                    return res.status(400).json({
                        success: false,
                        message: `Employee ID ${employeeId} must be synchronized first.`
                    });
                }

                if (item.daily_rate !== undefined) {
                    await employee.update({
                        daily_rate: Number(item.daily_rate)
                    });
                }
            }

            console.log("HR Payroll Handoff received:", {
                reference_code: referenceCode,
                employee_count: employees.length
            });

            return res.status(200).json({
                success: true,
                message: "Payroll handoff received successfully.",
                reference_code: referenceCode,
                employee_count: employees.length
            });
        }


        // PAYROLL PREPARED FROM HR
        if (event === "payroll.prepared") {
            const payroll = payload.payroll;

            if (
                !payroll ||
                !payroll.employee_id ||
                !payroll.pay_period_start ||
                !payroll.pay_period_end ||
                !payroll.reference_code
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid prepared payroll information."
                });
            }

            const employeeId = Number(payroll.employee_id);

            const employee = await SyncedEmployee.findOne({
                where: { employee_id: employeeId }
            });

            if (!employee) {
                return res.status(400).json({
                    success: false,
                    message: "Employee must be synchronized before payroll import."
                });
            }

            const startDate = payroll.pay_period_start;
            const endDate = payroll.pay_period_end;

            // Find or create payroll period
            const [period] = await PayrollPeriod.findOrCreate({
                where: {
                    start_date: startDate,
                    end_date: endDate
                },
                defaults: {
                    period_name: `${startDate} to ${endDate}`,
                    start_date: startDate,
                    end_date: endDate,
                    status: "Open"
                }
            });

            const dailyRate = Number(employee.daily_rate || 0);

            const payrollData = {
                payroll_period_id: period.id,
                employee_id: employeeId,
                employee_name: `${employee.first_name} ${employee.last_name}`,

                regular_hours: Number(payroll.regular_hours || 0),
                overtime_hours: Number(payroll.overtime_hours || 0),
                hourly_rate: Number((dailyRate / 8).toFixed(2)),

                basic_pay: Number(payroll.basic_pay || 0),
                overtime_pay: Number(payroll.overtime_pay || 0),
                allowances: Number(payroll.allowances || 0),
                night_differential: Number(payroll.night_differential || 0),
                holiday_pay: Number(payroll.holiday_pay || 0),
                weekend_pay: Number(payroll.weekend_pay || 0),

                sss_deduction: Number(payroll.sss_deduction || 0),
                philhealth_deduction: Number(payroll.philhealth_deduction || 0),
                pagibig_deduction: Number(payroll.pagibig_deduction || 0),
                withholding_tax: Number(payroll.withholding_tax || 0),

                employer_contributions: payroll.employer_contributions || {},

                gross_pay: Number(payroll.gross_pay || 0),
                deductions: Number(payroll.deductions || 0),
                net_pay: Number(payroll.net_pay || 0),

                reference_code: payroll.reference_code,
                status: "Prepared"
            };

            // Prevent duplicate payroll records
            let existingRecord = await PayrollRecord.findOne({
                where: {
                    reference_code: payroll.reference_code
                }
            });

            if (!existingRecord) {
                existingRecord = await PayrollRecord.findOne({
                    where: {
                        payroll_period_id: period.id,
                        employee_id: employeeId
                    }
                });
            }

            if (existingRecord) {
                await existingRecord.update(payrollData);
            } else {
                await PayrollRecord.create(payrollData);
            }

            console.log("Prepared payroll synchronized:", {
                employee_id: employeeId,
                reference_code: payroll.reference_code,
                net_pay: payrollData.net_pay
            });

            return res.status(200).json({
                success: true,
                message: "Prepared payroll imported successfully.",
                employee_id: employeeId,
                reference_code: payroll.reference_code
            });
        }




        // EMPLOYEE SYNCHRONIZATION
        const employeeEvents = [
            "employee.created",
            "employee.updated",
            "employee.archived",
            "employee.restored"
        ];

        if (employeeEvents.includes(event)) {
            const employeeId = Number(payload.id);

            if (
                !Number.isInteger(employeeId) ||
                employeeId <= 0 ||
                !payload.first_name ||
                !payload.last_name
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid employee information."
                });
            }

            const employeeData = {
    employee_id: employeeId,
    employee_code: payload.employee_code || null,
    first_name: payload.first_name,
    last_name: payload.last_name,
    email: payload.email || null,
    phone: payload.phone || null,
    department_id: payload.department_id || null,
    position_id: payload.position_id || null,
    daily_rate: Number(payload.daily_rate || 0),
    employment_status: payload.employment_status || null,
    employment_type: payload.employment_type || null,
    employment_category: payload.employment_category || null,
    hire_date: payload.hire_date || null,
    archived: event === "employee.archived"
        ? true
        : event === "employee.restored"
            ? false
            : Boolean(payload.archived)
};

            const existing = await SyncedEmployee.findOne({
                where: { employee_id: employeeId }
            });

            if (existing) {
                await existing.update(employeeData);
            } else {
                await SyncedEmployee.create(employeeData);
            }

            console.log("Employee synchronized:", employeeId);

            return res.status(200).json({
                success: true,
                message: "Employee synchronized successfully.",
                employee_id: employeeId
            });
        }

        // ATTENDANCE SYNCHRONIZATION
        const attendanceEvents = [
            "attendance.saved",
            "attendance.updated",
            "attendance.imported"
        ];

        if (attendanceEvents.includes(event)) {
            const employeeId = Number(payload.employee_id);
            const workDate = payload.attendance_date;

            if (
                !Number.isInteger(employeeId) ||
                employeeId <= 0 ||
                !workDate
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Attendance employee ID or date is missing."
                });
            }

            const employee = await SyncedEmployee.findOne({
                where: { employee_id: employeeId }
            });

            if (!employee) {
                return res.status(400).json({
                    success: false,
                    message: "Employee does not exist in Timekeeping. Sync employee first."
                });
            }

            const calculated = calculateAttendance(payload);

            
                const attendanceData = {
                employee_id: employeeId,
                employee_name: employee.first_name + " " + employee.last_name,
                 work_date: workDate,
                time_in: combineDateAndTime(workDate, calculated.time_in),
                 time_out: combineDateAndTime(workDate, calculated.time_out),
                  hours_worked: calculated.hours_worked,
                  overtime_hours: calculated.overtime_hours,
                  status: payload.status || "Present",
                 notes: payload.notes || null
                };


            const existingAttendance = await Attendance.findOne({
                where: {
                    employee_id: employeeId,
                    work_date: workDate
                }
            });

            if (existingAttendance) {
                await existingAttendance.update(attendanceData);
            } else {
                await Attendance.create(attendanceData);
            }

            console.log("Attendance synchronized:", {
                employee_id: employeeId,
                work_date: workDate,
                hours_worked: calculated.hours_worked
            });

            return res.status(200).json({
                success: true,
                message: "Attendance synchronized successfully.",
                employee_id: employeeId,
                work_date: workDate
            });
        }


// SCHEDULE SYNCHRONIZATION
const scheduleEvents = [
    "schedule.assigned",
    "schedule.updated",
    "schedule.deleted"
];

if (scheduleEvents.includes(event)) {
    const scheduleId = Number(payload.id);
    const employeeId = Number(payload.employee_id);

    if (
        !Number.isInteger(scheduleId) ||
        scheduleId <= 0 ||
        !Number.isInteger(employeeId) ||
        employeeId <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid schedule or employee ID."
        });
    }

    if (event === "schedule.deleted") {
        const existing = await EmployeeSchedule.findByPk(scheduleId);

        if (existing) {
            await existing.destroy();
        }

        return res.status(200).json({
            success: true,
            message: "Schedule deleted successfully."
        });
    }

    const employee = await SyncedEmployee.findOne({
        where: { employee_id: employeeId }
    });

    if (!employee) {
        return res.status(400).json({
            success: false,
            message: "Employee must be synchronized first."
        });
    }

    const workDate = payload.work_date;

    if (!workDate || Number.isNaN(Date.parse(workDate))) {
        return res.status(400).json({
            success: false,
            message: "Invalid schedule work date."
        });
    }

    const workDay = new Date(workDate + "T12:00:00").toLocaleDateString(
        "en-US",
        { weekday: "long" }
    );

    const scheduleData = {
        employee_id: employeeId,
        employee_name: employee.first_name + " " + employee.last_name,
        shift_name: payload.shift_type || payload.shift_name || "Regular",
        work_day: workDay,
        start_time: payload.shift_start || payload.start_time,
        end_time: payload.shift_end || payload.end_time,
        effective_from: payload.effective_from || workDate,
        effective_to: payload.effective_to || null
    };

    if (!scheduleData.start_time || !scheduleData.end_time) {
        return res.status(400).json({
            success: false,
            message: "Schedule start or end time is missing."
        });
    }

    const existing = await EmployeeSchedule.findByPk(scheduleId);

    if (existing) {
        await existing.update(scheduleData);
    } else {
        await EmployeeSchedule.create({
            id: scheduleId,
            ...scheduleData
        });
    }

    console.log("Schedule synchronized:", scheduleId);

    return res.status(200).json({
        success: true,
        message: "Schedule synchronized successfully.",
        schedule_id: scheduleId
    });
}


        console.log("HR event received:", event);

        return res.status(200).json({
        success: true,
        message: "Event received. No handler configured yet.",
        event
});

    } catch (error) {
        console.error("HR integration error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to synchronize HR data.",
            error: error.message
        });
    }
};
