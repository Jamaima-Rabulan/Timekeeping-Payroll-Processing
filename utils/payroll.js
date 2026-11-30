
// Payroll helpers shared by attendance and payroll processing.

export const REGULAR_DAILY_HOURS = 8;

export const round2 = (n) =>
    Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export const localDateString = (d = new Date()) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const payableOvertime = (recordedOt, approvedOt) =>
    round2(Math.min(Number(recordedOt || 0), Number(approvedOt || 0)));

function toMinutes(value) {
    const [h, m] = String(value).split(":").map(Number);
    return h * 60 + m;
}

export function scheduledShiftHours(schedule) {
    if (!schedule?.start_time || !schedule?.end_time) {
        return REGULAR_DAILY_HOURS;
    }

    let duration =
        toMinutes(schedule.end_time) - toMinutes(schedule.start_time);

    if (duration <= 0) duration += 1440;

    return round2(duration / 60);
}

// Calculates actual elapsed hours, including overnight shifts.
// Break deduction is currently zero until the company break policy is confirmed.
export function calculateWorkedHours(timeIn, timeOut, schedule) {
    const start = new Date(timeIn);
    const end = new Date(timeOut);

    if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        end <= start
    ) {
        return { total: 0, regular: 0, overtime: 0 };
    }

    const total = (end - start) / 3600000;
    const scheduled = scheduledShiftHours(schedule);

    return {
        total: round2(total),
        regular: round2(Math.min(total, scheduled)),
        overtime: round2(Math.max(0, total - scheduled))
    };
}

// Counts actual hours between 10 PM and 6 AM.
export function calculateNightDifferentialHours(timeIn, timeOut) {
    const start = new Date(timeIn);
    const end = new Date(timeOut);

    if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        end <= start
    ) {
        return 0;
    }

    let minutes = 0;

    const cursor = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate()
    );

    const last = new Date(
        end.getFullYear(),
        end.getMonth(),
        end.getDate()
    );

    while (cursor <= last) {
        const sixAm = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate(),
            6, 0
        );

        const tenPm = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate(),
            22, 0
        );

        const midnight = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate() + 1,
            0, 0
        );

        const nightPeriods = [
            [
                new Date(
                    cursor.getFullYear(),
                    cursor.getMonth(),
                    cursor.getDate(),
                    0, 0
                ),
                sixAm
            ],
            [tenPm, midnight]
        ];

        for (const [a, b] of nightPeriods) {
            const overlap = Math.max(
                0,
                Math.min(end.getTime(), b.getTime()) -
                Math.max(start.getTime(), a.getTime())
            );

            minutes += overlap / 60000;
        }

        cursor.setDate(cursor.getDate() + 1);
    }

    return round2(minutes / 60);
}

export function computePay({
    regularHours,
    overtimeHours,
    nightDifferentialHours = 0,
    rate,
    multiplier = 1.25,
    nightDifferentialRate = 0.10,
    deductions = 0
}) {
    const basic = round2(regularHours * rate);

    const overtime = round2(
        overtimeHours * rate * multiplier
    );

    const nightDifferential = round2(
        nightDifferentialHours * rate * nightDifferentialRate
    );

    const gross = round2(
        basic + overtime + nightDifferential
    );

    const deductionTotal = round2(deductions);

    return {
        basic_pay: basic,
        overtime_pay: overtime,
        night_differential: nightDifferential,
        night_differential_hours: round2(nightDifferentialHours),
        gross_pay: gross,
        deductions: deductionTotal,
        net_pay: round2(Math.max(0, gross - deductionTotal))
    };
}