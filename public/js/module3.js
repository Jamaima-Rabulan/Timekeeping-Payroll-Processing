const $=id=>document.getElementById(id), money=n=>'₱'+Number(n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});let d={};try{d=await r.json()}catch(_){}if(!r.ok)throw Error(d.error||'Request failed ('+r.status+')');return d}
const data=form=>Object.fromEntries(new FormData(form).entries());
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function msg(id,s){$(id).textContent=s}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));['attendance','schedules','overtime','payroll'].forEach(x=>$(x).classList.toggle('hidden',x!==b.dataset.tab))});
async function loadAttendance(){let a=await api('/api/attendance');$('attendanceCount').textContent=a.length;$('attendanceRows').innerHTML=a.map(x=>`<tr><td>${esc(x.work_date)}</td><td>${esc(x.employee_name)} (#${x.employee_id})</td><td>${esc(x.time_in?new Date(x.time_in).toLocaleTimeString(): '—')}</td><td>${esc(x.time_out?new Date(x.time_out).toLocaleTimeString():'—')}</td><td>${esc(x.hours_worked)}</td><td>${esc(x.overtime_hours)}</td><td>${esc(x.status)}</td><td><button class="danger" onclick="deleteAttendance(${x.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="8">No attendance records.</td></tr>'}
async function loadSchedules(){let a=await api('/api/schedules');$('scheduleRows').innerHTML=a.map(x=>`<tr><td>${esc(x.employee_name)} (#${x.employee_id})</td><td>${esc(x.shift_name)}</td><td>${esc(x.work_day)}</td><td>${esc(x.start_time)}–${esc(x.end_time)}</td><td>${esc(x.effective_from||'—')} to ${esc(x.effective_to||'—')}</td><td><button class="danger" onclick="deleteSchedule(${x.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="6">No schedules.</td></tr>'}
async function deleteSchedule(id){if(!confirm('Delete this schedule?'))return;try{await api('/api/schedules/'+id,{method:'DELETE'});loadSchedules()}catch(x){msg('globalMsg',x.message)}}
async function loadOT(){let a=await api('/api/overtime');$('pendingCount').textContent=a.filter(x=>x.status==='Pending').length;$('otRows').innerHTML=a.map(x=>`<tr><td>${esc(x.employee_name)} (#${x.employee_id})</td><td>${esc(x.work_date)}</td><td>${esc(x.requested_hours)}</td><td>${esc(x.reason)}</td><td>${esc(x.status)}</td><td>${x.status==='Pending'?`<button onclick="decideOT(${x.id},'Approved')">Approve</button><button class="danger" onclick="decideOT(${x.id},'Rejected')">Reject</button>`:'—'}</td><td><button class="danger" onclick="deleteOvertime(${x.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="7">No overtime requests.</td></tr>'}
async function decideOT(id,status){try{await api('/api/overtime/'+id+'/decision',{method:'PATCH',body:JSON.stringify({status,approved_by:'Administrator'})});msg('globalMsg','Request '+status.toLowerCase()+'.')}catch(x){msg('globalMsg',x.message)}loadOT()}
async function loadPayroll(){let periods=await api('/api/payroll/periods'), rows=await api('/api/payroll/records');$('periodCount').textContent=periods.length;$('periodRows').innerHTML=periods.map(p=>`<tr><td>${esc(p.period_name)}</td><td>${esc(p.start_date)} – ${esc(p.end_date)}</td><td>${esc(p.pay_date||'—')}</td><td>${esc(p.status)}</td><td><button class="danger" onclick="deletePayrollPeriod(${p.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="5">No payroll periods.</td></tr>';$('payslipCount').textContent=rows.length;$('periodSelect').innerHTML=periods.map(p=>`<option value="${p.id}">${esc(p.period_name)} (${p.status})</option>`).join('');$('payRows').innerHTML=rows.map(x=>{let p=periods.find(p=>p.id===x.payroll_period_id);return `<tr><td>${esc(x.employee_name)} (#${x.employee_id})</td><td>${esc(p?.period_name||x.payroll_period_id)}</td><td>${x.regular_hours}</td><td>${x.overtime_hours}</td><td>${money(x.basic_pay)}</td><td>${money(x.overtime_pay)}</td><td>${money(x.night_differential)}</td><td>${money(x.gross_pay)}</td><td>${money(x.deductions)}</td><td><b>${money(x.net_pay)}</b></td><td>${x.status}</td><td>${x.status!=='Paid'?`<button onclick="markPaid(${x.id})">Mark paid</button>`:'—'} <button class="danger" onclick="deletePayrollRecord(${x.id})">Delete</button></td></tr>`}).join('')||'<tr><td colspan="11">No payslips generated.</td></tr>'}
async function markPaid(id){try{await api('/api/payroll/records/'+id+'/paid',{method:'PATCH'})}catch(x){msg('globalMsg',x.message)}loadPayroll()}
$('clockForm').addEventListener('submit',async e=>{e.preventDefault();let action=e.submitter?.value||'in';try{let d=data(e.target);d.action=action;await api('/api/attendance/clock',{method:'POST',body:JSON.stringify(d)});msg('clockMsg','Clock '+action+' recorded.');loadAttendance()}catch(err){msg('clockMsg',err.message)}});
$('attendanceForm').onsubmit=async e=>{e.preventDefault();try{let d=data(e.target);const date=d.work_date;d.time_in=d.time_in?new Date(date+'T'+d.time_in).toISOString():null;d.time_out=d.time_out?new Date(date+'T'+d.time_out).toISOString():null;await api('/api/attendance',{method:'POST',body:JSON.stringify(d)});e.target.reset();msg('globalMsg','Attendance saved.');loadAttendance()}catch(x){msg('globalMsg',x.message)}};
$('scheduleForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/schedules',{method:'POST',body:JSON.stringify(data(e.target))});e.target.reset();msg('globalMsg','Schedule saved.');loadSchedules()}catch(x){msg('globalMsg',x.message)}};
$('otForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/overtime',{method:'POST',body:JSON.stringify(data(e.target))});e.target.reset();msg('globalMsg','Overtime request submitted.');loadOT()}catch(x){msg('globalMsg',x.message)}};
$('periodForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/payroll/periods',{method:'POST',body:JSON.stringify(data(e.target))});e.target.reset();msg('globalMsg','Payroll period created.');loadPayroll()}catch(x){msg('globalMsg',x.message)}};
$('generateForm').onsubmit=async e=>{e.preventDefault();try{let d=data(e.target),id=d.period_id;d.night_differential_rate=Number(d.night_differential_rate||10)/100;await api('/api/payroll/periods/'+id+'/generate',{method:'POST',body:JSON.stringify(d)});msg('globalMsg','Payroll generated successfully.');loadPayroll()}catch(x){msg('globalMsg',x.message)}};

// Dashboard enhancements: local date, attendance search, and CSV export.
let attendanceCache=[];
function renderAttendance(rows){
  const q=($('attendanceSearch')?.value||'').trim().toLowerCase();
  const filtered=rows.filter(x=>[x.employee_name,x.employee_id,x.work_date,x.status].some(v=>String(v??'').toLowerCase().includes(q)));
  $('attendanceRows').innerHTML=filtered.map(x=>`<tr><td>${esc(x.work_date)}</td><td>${esc(x.employee_name)} (#${esc(x.employee_id)})</td><td>${esc(x.time_in?new Date(x.time_in).toLocaleTimeString(): '—')}</td><td>${esc(x.time_out?new Date(x.time_out).toLocaleTimeString():'—')}</td><td>${esc(x.hours_worked)}</td><td>${esc(x.overtime_hours)}</td><td>${esc(x.status)}</td><td><button class="danger" onclick="deleteAttendance(${x.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="8">No matching attendance records.</td></tr>';
  const count=$('attendanceResultCount'); if(count) count.textContent=`Showing ${filtered.length} of ${rows.length} records`;
}
// Replace the initial renderer with the searchable renderer while preserving the API behavior.
loadAttendance=async function(){
  const a=await api('/api/attendance'); attendanceCache=a;
  $('attendanceCount').textContent=a.length; renderAttendance(a);
};
$('attendanceSearch')?.addEventListener('input',()=>renderAttendance(attendanceCache));
$('exportAttendance')?.addEventListener('click',()=>{
  if(!attendanceCache.length){msg('globalMsg','There are no attendance records to export.');return;}
  const columns=['work_date','employee_id','employee_name','time_in','time_out','hours_worked','overtime_hours','status','notes'];
  const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csv=[columns.join(','),...attendanceCache.map(row=>columns.map(k=>quote(row[k])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}));
  const a=document.createElement('a');a.href=url;a.download=`apexstay-attendance-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url);
  msg('globalMsg','Attendance CSV exported.');
});
const today=new Date();
if($('todayDate')) $('todayDate').textContent=today.toLocaleDateString('en-PH',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
if($('todayLabel')) $('todayLabel').textContent=today.toLocaleDateString('en-PH',{month:'short',day:'2-digit',year:'numeric'}).toUpperCase();

Promise.all([loadAttendance(),loadSchedules(),loadOT(),loadPayroll()]).catch(e=>msg('globalMsg',e.message));

async function deleteAttendance(id){
  if(!confirm('Delete this attendance record? This action cannot be undone.')) return;
  try{await api('/api/attendance/'+id,{method:'DELETE'});msg('globalMsg','Attendance record deleted.');await loadAttendance();}
  catch(e){msg('globalMsg',e.message);}
}
async function deleteOvertime(id){
  if(!confirm('Delete this overtime request? This action cannot be undone.')) return;
  try{await api('/api/overtime/'+id,{method:'DELETE'});msg('globalMsg','Overtime request deleted.');await loadOT();}
  catch(e){msg('globalMsg',e.message);}
}
async function deletePayrollRecord(id){
  if(!confirm('Delete this payroll record / payslip? This action cannot be undone.')) return;
  try{await api('/api/payroll/records/'+id,{method:'DELETE'});msg('globalMsg','Payroll record deleted.');await loadPayroll();}
  catch(e){msg('globalMsg',e.message);}
}
async function deletePayrollPeriod(id){
  if(!confirm('Delete this payroll period? Only periods without payroll records can be deleted.')) return;
  try{await api('/api/payroll/periods/'+id,{method:'DELETE'});msg('globalMsg','Payroll period deleted.');await loadPayroll();}
  catch(e){msg('globalMsg',e.message);}
}
