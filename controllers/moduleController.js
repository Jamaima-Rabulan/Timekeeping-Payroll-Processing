import { Op } from "sequelize";
import { Attendance, EmployeeSchedule, OvertimeRequest, PayrollPeriod, PayrollRecord } from "../models/index.js";

const asyncHandler = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const clean = value => value === "" ? null : value;
const pick = (body, keys) => Object.fromEntries(keys.filter(k=>body[k]!==undefined).map(k=>[k,clean(body[k])]));
const attendanceFields=["employee_id","employee_name","work_date","time_in","time_out","hours_worked","overtime_hours","status","notes"];

export default {
 dashboard: asyncHandler(async(req,res)=>res.render("dashboard")),
 attendance: asyncHandler(async(req,res)=>res.json(await Attendance.findAll({order:[["work_date","DESC"],["id","DESC"]]}))),
 createAttendance: asyncHandler(async(req,res)=>{
   const data=pick(req.body,attendanceFields);
   if(!data.employee_id||!data.employee_name||!data.work_date) return res.status(400).json({error:"Employee ID, employee name and work date are required."});
   res.status(201).json(await Attendance.create(data));
 }),
 updateAttendance: asyncHandler(async(req,res)=>{
   const row=await Attendance.findByPk(req.params.id); if(!row)return res.status(404).json({error:"Attendance not found"});
   await row.update(pick(req.body,attendanceFields)); res.json(row);
 }),
 clock: asyncHandler(async(req,res)=>{
   const {employee_id,employee_name,action}=req.body;
   if(!employee_id||!employee_name||!["in","out"].includes(action))return res.status(400).json({error:"employee_id, employee_name and action (in/out) are required"});
   const now=new Date(), date=now.toISOString().slice(0,10);
   let row=await Attendance.findOne({where:{employee_id,work_date:date}});
   if(action==="in"){
     if(row?.time_in)return res.status(409).json({error:"Clock-in already recorded for today."});
     row=row?await row.update({time_in:now,employee_name,status:"Present"}):await Attendance.create({employee_id,employee_name,work_date:date,time_in:now,status:"Present"});
   }else{
     if(!row?.time_in)return res.status(400).json({error:"Please clock in first."});
     if(row.time_out)return res.status(409).json({error:"Clock-out already recorded."});
     const hours=Math.max(0,(now-new Date(row.time_in))/3600000);
     const regular=Math.min(hours,8), overtime=Math.max(0,hours-8);
     row=await row.update({time_out:now,hours_worked:regular,overtime_hours:overtime,status:"Present"});
   }
   res.json(row);
 }),
 schedules: asyncHandler(async(req,res)=>res.json(await EmployeeSchedule.findAll({order:[["id","DESC"]]}))),
 createSchedule: asyncHandler(async(req,res)=>res.status(201).json(await EmployeeSchedule.create(pick(req.body,["employee_id","employee_name","shift_name","work_day","start_time","end_time","effective_from","effective_to"])))),
 updateSchedule: asyncHandler(async(req,res)=>{const x=await EmployeeSchedule.findByPk(req.params.id);if(!x)return res.status(404).json({error:"Schedule not found"});await x.update(pick(req.body,["employee_id","employee_name","shift_name","work_day","start_time","end_time","effective_from","effective_to"]));res.json(x)}),
 deleteSchedule: asyncHandler(async(req,res)=>{const x=await EmployeeSchedule.findByPk(req.params.id);if(!x)return res.status(404).json({error:"Schedule not found"});await x.destroy();res.json({message:"Schedule deleted"})}),
 overtime: asyncHandler(async(req,res)=>res.json(await OvertimeRequest.findAll({order:[["id","DESC"]]}))),
 createOvertime: asyncHandler(async(req,res)=>res.status(201).json(await OvertimeRequest.create(pick(req.body,["employee_id","employee_name","work_date","requested_hours","reason"])))),
 decideOvertime: asyncHandler(async(req,res)=>{const x=await OvertimeRequest.findByPk(req.params.id);if(!x)return res.status(404).json({error:"Request not found"});const {status,approved_by,decision_note}=req.body;if(!["Approved","Rejected"].includes(status))return res.status(400).json({error:"Status must be Approved or Rejected"});await x.update({status,approved_by,decision_note});res.json(x)}),
 periods: asyncHandler(async(req,res)=>res.json(await PayrollPeriod.findAll({order:[["start_date","DESC"]]}))),
 createPeriod: asyncHandler(async(req,res)=>{if(new Date(req.body.end_date)<new Date(req.body.start_date))return res.status(400).json({error:"End date must be on or after start date"});res.status(201).json(await PayrollPeriod.create(pick(req.body,["period_name","start_date","end_date","pay_date"])))}),
 generatePayroll: asyncHandler(async(req,res)=>{
   const period=await PayrollPeriod.findByPk(req.params.id);if(!period)return res.status(404).json({error:"Payroll period not found"});
   const existing=await PayrollRecord.count({where:{payroll_period_id:period.id}});
   if(existing)return res.status(409).json({error:"Payroll has already been generated for this period. Create a new period or remove the existing payslips before regenerating."});
   const rows=await Attendance.findAll({where:{work_date:{[Op.between]:[period.start_date,period.end_date]}}});
   const approved=await OvertimeRequest.findAll({where:{work_date:{[Op.between]:[period.start_date,period.end_date]},status:"Approved"}});
   const groups={}; for(const a of rows){const k=a.employee_id;groups[k]??={name:a.employee_name,regular:0,ot:0};groups[k].regular+=Number(a.hours_worked||0);groups[k].ot+=Number(a.overtime_hours||0)}
   // Approved requests are authoritative for requested overtime; use the larger of approved vs recorded hours per employee.
   const approvedByEmployee={}; for(const request of approved){const k=request.employee_id;approvedByEmployee[k]=(approvedByEmployee[k]||0)+Number(request.requested_hours||0)}
   for(const [id,hours] of Object.entries(approvedByEmployee)){groups[id]??={name:approved.find(x=>String(x.employee_id)===id)?.employee_name||"Employee",regular:0,ot:0};groups[id].ot=Math.max(groups[id].ot,hours)}
   const rate=Number(req.body.hourly_rate||0), deductions=Number(req.body.deductions||0), multiplier=Number(req.body.overtime_multiplier||1.25);
   if(rate<=0)return res.status(400).json({error:"Provide a valid hourly_rate greater than zero."});
   const generated=[];
   for(const [id,g] of Object.entries(groups)){const basic=g.regular*rate,ot=g.ot*rate*multiplier,gross=basic+ot;generated.push(await PayrollRecord.create({payroll_period_id:period.id,employee_id:Number(id),employee_name:g.name,regular_hours:g.regular,overtime_hours:g.ot,hourly_rate:rate,basic_pay:basic,overtime_pay:ot,gross_pay:gross,deductions,net_pay:Math.max(0,gross-deductions)}))}
   await period.update({status:"Processed"});res.status(201).json({message:"Payroll generated",count:generated.length,records:generated});
 }),
 payrollRecords: asyncHandler(async(req,res)=>res.json(await PayrollRecord.findAll({where:req.query.period_id?{payroll_period_id:req.query.period_id}:{},order:[["id","DESC"]]}))),
 markPaid: asyncHandler(async(req,res)=>{const x=await PayrollRecord.findByPk(req.params.id);if(!x)return res.status(404).json({error:"Payslip not found"});await x.update({status:"Paid"});res.json(x)})
};
