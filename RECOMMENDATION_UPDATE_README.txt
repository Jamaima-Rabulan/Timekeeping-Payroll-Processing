APEXSTAY TIMEKEEPING & PAYROLL - RECOMMENDATION UPDATE

Applied improvements
1. Automatic overtime recording:
   - When an employee clocks out, the system finds the employee's active schedule for the work date and weekday.
   - It calculates worked duration against the scheduled shift duration.
   - Time beyond the scheduled duration is stored as overtime_hours.
   - If no matching schedule exists, the system uses an 8-hour regular-day fallback.
   - Payroll only pays the lesser of recorded overtime and approved overtime requests.

2. Night differential:
   - The system counts actual attendance minutes between 10:00 PM and 6:00 AM, including overnight shifts.
   - Payroll adds a configurable night differential amount.
   - Default rate in the payroll form is 10%; HR can change it before generating payroll.
   - The calculation is based on eligible clocked hours, not merely the shift label.

3. Payroll summary:
   - Payroll records now store night_differential_hours and night_differential amount.
   - Night differential is included in gross pay and net pay.

IMPORTANT SETUP
Because a new payroll field was added, back up the database first, then run this once from the project folder:
    npm run migrate -- --alter

Then start the module:
    npm start

NOTES
- Ensure each employee has an active schedule with the correct weekday, start time, end time, and effective dates.
- For overnight schedules (for example 10:00 PM to 6:00 AM), set the work day to the day the shift starts.
- If no schedule is found, the module uses 8 hours as the regular-hours fallback.
- Overtime is automatically recorded but remains payable only up to approved overtime hours.
- The 10% night differential is a configurable default for this implementation. Confirm the correct company policy and applicable labor rules with HR/payroll before using live payroll.
- Test with sample employee records before processing real payroll.
