# ApexStay ERP — Module 3: Timekeeping and Payroll Processing (XianFire)

Built on the XianFire structure (Express + Handlebars `.xian` views + Sequelize + MySQL), same layout as the ShopEase example.

## Project structure
```
bin/xian.js            XianFire CLI (xian dev, xian migrate, xian route:list ...)
controllers/           home, attendance, schedule, overtime, payroll
models/                one model per file + db.js (shared apexstay_erp database)
routes/index.js        all routes
views/                 dashboard.xian + partials/head.xian, footer.xian
public/css, public/js  module3.css, module3.js (no more inline CSS/JS in the view)
utils/                 payroll.js (pay math), http.js (helpers)
tests/                 npm test
create.js, list-routes.js, route-cache.js, migrate.js, setup-db.js
```

## Setup
1. Start MySQL (Laragon).
2. `copy .env.example .env` (the `.env` must be in the project root, next to package.json).
3. `npm install`
4. `npm run migrate`  (optional demo data: `npm run setup-db`)
5. `npm run xian` (or `npm start`) → http://localhost:3003

**Upgrading from the old version of this module?** Run `npm run migrate -- --alter` once.
The old `AttendanceRecord.time_in/time_out` columns were text; they are now DATETIME.
Only Module 3 tables are altered. The database is shared, so nothing is ever dropped (no `force:true`).

## XianFire commands
`npm run route:list`, `npm run create:model <Name>`, `npm run create:controller <Name>`, `npm test`

## Features
- Clock in / clock out (one record per employee per day, enforced by a unique index)
- Attendance monitoring and manual entry (hours auto-computed when both times are given)
- Shift scheduling
- Overtime requests with approve / reject (a request can only be decided once)
- Payroll periods (overlapping periods are rejected)
- Payroll generation: one payslip per employee per period, inside a database transaction
- Payslips with mark-as-paid; the period becomes `Paid` when every payslip is paid

## Payroll calculation
- Regular hours: up to 8 per day, the rest is overtime
- Basic pay = regular hours × hourly rate
- **Overtime is paid only if approved**: paid OT hours = min(recorded OT, approved OT in the period)
- Overtime pay = OT hours × hourly rate × multiplier (default 1.25)
- Gross = basic + overtime; Net = gross − deductions (never below 0)

## API
| Method | Endpoint | Purpose |
|---|---|---|
| GET, POST | `/api/attendance` | List / create attendance |
| PUT | `/api/attendance/:id` | Update attendance |
| POST | `/api/attendance/clock` | `action: in` or `out` |
| GET, POST | `/api/schedules` | List / create shifts |
| PUT, DELETE | `/api/schedules/:id` | Update / delete shift |
| GET, POST | `/api/overtime` | List / submit request |
| PATCH | `/api/overtime/:id/decision` | Approve / reject |
| GET, POST | `/api/payroll/periods` | List / create period |
| POST | `/api/payroll/periods/:id/generate` | Generate payroll |
| GET | `/api/payroll/records` | Payslips |
| PATCH | `/api/payroll/records/:id/paid` | Mark paid |

## Not included yet
Login and roles (`middleware/auth.js`, `role.js` via `npm run create:add-middleware`), employee-master integration with the other ApexStay modules, and statutory deductions. Until login is added, anyone who can open the app can approve overtime and generate payroll.

## UI improvements in this version
- Refreshed responsive dashboard with summary cards and clearer module headings.
- Improved mobile navigation, form focus states, tables, and spacing.
- Attendance search by employee name, ID, date, or status.
- Export attendance records to CSV for spreadsheet use.
- Displays the current local date in the dashboard.

## Important security note
The current project still does **not** enforce authentication or role-based access on its API routes. Do not expose it to the public internet or use it with real employee/payroll data until login, authorization, CSRF protection, and audit logging are properly implemented and tested. The included `.env` file from the uploaded archive was intentionally not copied into this improved package; create your own `.env` from `.env.example` and use your local database credentials.


## Dashboard UI refinement
- The dashboard uses one visible ApexStay logo in the top header.
- On desktop, the dashboard is fitted to the viewport without page-level scrolling; long tables and module content scroll inside their own panels.
- On mobile and narrow screens, normal page scrolling is enabled for accessibility and to avoid clipping forms.
- Attendance, schedules, overtime, payroll periods, salary/OT calculations, deductions, net pay, and payslip history remain in the existing workflow.
