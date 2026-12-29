import {monthCalendar,spread} from './saba-order-plan.mjs'
import {solar} from './saba-survey.mjs'
import {sabaWeekday} from './saba-period.mjs'
const units=['عدد','ست']
export const assignmentKey=r=>[r.code,r.unit,r.date].join('|')
export const targetKey=r=>[r.code,r.unit].join('|')
const validQuantity=n=>Number.isSafeInteger(n)&&n>0&&n<=1000000
const validTarget=r=>r&&typeof r.code==='string'&&/^[34]\d{6}$/.test(r.code)&&units.includes(r.unit)&&typeof r.name==='string'&&Number.isSafeInteger(r.quantity)&&r.quantity>=0&&r.quantity<=1000000
export function targetCalendarDays(month,closed,today){
 const stops=[...new Set([...(closed??[]),...(month==='1405/10'?['1405/10/01']:[])])]
 const calendar=monthCalendar(month+'/01',stops,month+'/01')
 return {known:calendar.known,dates:calendar.dates??[],open:calendar.known?(calendar.all??[]).filter(d=>d>=today):[],working:calendar.known?calendar.all??[]:[],closed:stops}
}
export function targetGrid(month,closed,today){
 const cal=targetCalendarDays(month,closed,today),first=sabaWeekday(month.replace('/','-'),1)
 if(first===null)return []
 const days=Array.from({length:(first+1)%7},(_,i)=>({key:'blank-'+i,blank:true}))
 for(const date of cal.dates)days.push({key:date,date,n:Number(date.slice(-2)),open:cal.open.includes(date),working:cal.working.includes(date),past:date<today,today:date===today,known:cal.known})
 while(days.length%7)days.push({key:'after-'+days.length,blank:true})
 return days
}
// Only exact, final-equivalent Sepidar receipt rows. Unknown or invalid is not zero.
// A reused event identity with inconsistent contents is withheld.
export function receiptActuals(receipts,targets,shop,month,today,truncated=false,heldKeys=new Set()){
 const lookup=new Map(targets.map(r=>[targetKey(r),r])),ids=new Map(),badIds=new Set()
 let partial=truncated
 if(!truncated)for(const r of receipts??[]){
  const unit=r.display_unit||r.source_unit,code=String(r.product_code),date=r.receipt_date
  if(!lookup.has(targetKey({code,unit})))continue
  if(String(r.workshop)!==shop||r.final_equivalent!==1||!r.event_id||solar(date)!==date||date.slice(0,7)!==month||date>today||solar(r.source_as_of)!==r.source_as_of||r.source_as_of<date||r.source_as_of>today||!Number.isSafeInteger(r.receipt_quantity)||r.receipt_quantity<0){partial=true;continue}
  const x={code,unit,date,quantity:r.receipt_quantity},k=String(r.event_id),prior=ids.get(k)
  if(prior&&JSON.stringify(prior)!==JSON.stringify(x)){badIds.add(k);partial=true}
  else ids.set(k,x)
 }
 const totals=new Map(),daily=new Map()
 for(const [id,r] of ids){if(badIds.has(id))continue;const key=targetKey(r);totals.set(key,(totals.get(key)??0)+r.quantity);const k=assignmentKey(r),prior=daily.get(k);daily.set(k,{...r,quantity:(prior?.quantity??0)+r.quantity})}
 return {targets:targets.filter(validTarget).map(r=>({...r,actual:totals.get(targetKey(r))??null,planningOnly:heldKeys.has(targetKey(r))})),actualEvents:[...daily.values()],partial:true,receiptIssue:partial}
}
export function targetBalance(target,rows,today){
 const match=rows.filter(r=>targetKey(r)===targetKey(target))
 const assigned=match.filter(r=>r.date>=today).reduce((n,r)=>n+r.quantity,0),pastAssigned=match.filter(r=>r.date<today).reduce((n,r)=>n+r.quantity,0)
 const ceiling=Math.max(0,target.quantity-(target.actual??0))
 return {assigned,pastAssigned,ceiling,unallocated:Math.max(0,ceiling-assigned),overAllocated:Math.max(0,assigned-ceiling),actualKnown:target.actual!==null&&target.actual!==undefined,provisional:true}
}
export function totalsByUnit(rows){
 return units.map(unit=>({unit,quantity:rows.filter(r=>r.unit===unit).reduce((n,r)=>n+r.quantity,0)})).filter(r=>r.quantity>0)
}
export function validateTargetAssignments(input,previous,targets,month,closed,today){
 if(!Array.isArray(input)||input.length>2000)throw Error('فهرست برنامه معتبر نیست.')
 const cal=targetCalendarDays(month,closed,today),open=new Set(cal.open),allowed=new Map(targets.filter(validTarget).map(t=>[targetKey(t),t])),past=new Map(previous.filter(r=>r.date<today).map(r=>[assignmentKey(r),r]))
 const seen=new Set(),out=[]
 for(const raw of input){
  if(!raw||typeof raw.code!=='string'||!units.includes(raw.unit)||typeof raw.date!=='string'||solar(raw.date)!==raw.date||raw.date.slice(0,7)!==month||!validQuantity(raw.quantity))throw Error('کالا، تاریخ یا تعداد معتبر نیست.')
  const r={code:raw.code,unit:raw.unit,date:raw.date,quantity:raw.quantity},key=assignmentKey(r)
  if(seen.has(key))throw Error('این کالا در همین روز برنامه دارد؛ مقدار قبلی را ویرایش کنید.')
  seen.add(key)
  if(r.date<today){const old=past.get(key);if(!old||old.quantity!==r.quantity)throw Error('برنامه روز گذشته قابل تغییر نیست.');past.delete(key)}
  else if(!allowed.has(targetKey(r))||!open.has(r.date))throw Error('روز کاری یا کالای هدف معتبر نیست.')
  out.push(r)
 }
 if(past.size)throw Error('برنامه روز گذشته قابل حذف نیست.')
 for(const target of allowed.values())if(targetBalance(target,out,today).overAllocated)throw Error('تعداد برنامه از مانده هدف بیشتر است: '+target.name)
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code)||a.unit.localeCompare(b.unit))
}
// Board interaction and server validation share the same invariants.
export function changeTargetAssignment(rows,{from=null,to=null,quantity},targets,month,closed,today){
 const next=rows.map(r=>({...r}));if(from){const i=next.findIndex(r=>assignmentKey(r)===assignmentKey(from));if(i<0||next[i].date<today)throw Error('این برنامه قابل تغییر نیست.');next.splice(i,1)}
 // A stale saved plan can have multiple independent issues; allow local removals
 // and moves that reduce an issue, then validate the whole revision at save.
 if(to){
  const t=targets.find(r=>targetKey(r)===targetKey(to))
  if(!t||!validQuantity(quantity)||!targetCalendarDays(month,closed,today).open.includes(to.date)||from&&targetKey(from)!==targetKey(to))throw Error('روز کاری، کالا یا تعداد معتبر نیست.')
  if(next.some(r=>assignmentKey(r)===assignmentKey(to)))throw Error('این کالا در همین روز برنامه دارد؛ مقدار قبلی را ویرایش کنید.')
  next.push({code:to.code,unit:to.unit,date:to.date,quantity})
  const after=targetBalance(t,next,today).overAllocated,before=targetBalance(t,rows,today).overAllocated
  if(after>0&&(!from||after>before))throw Error('تعداد برنامه از مانده هدف بیشتر است: '+t.name)
 }
 return next.sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code)||a.unit.localeCompare(b.unit))
}
// Existing automatic calendar may consume this: assignments reserve exact goal,
// never add to it. Past output and current upper bound remain separate;
// distribute only the still unassigned upper-bound across other future workdays.
export function assignmentAwareSchedule(target,dates,today,rows){
 const own=rows.filter(r=>targetKey(r)===targetKey(target)&&r.date>=today)
 if(!own.length)return null
 const bal=targetBalance(target,rows,today),fixed=new Map(own.map(r=>[r.date,r.quantity]))
 const vacant=dates.filter(d=>d>=today&&!fixed.has(d)),suggested=spread(bal.unallocated,vacant)??[]
 const fill=new Map(suggested.map(d=>[d.date,d.qty]))
 return {byDay:dates.filter(d=>d>=today).map(date=>({date,qty:fixed.get(date)??fill.get(date)??0,assigned:fixed.has(date)})),...bal,notPlaced:vacant.length?0:bal.unallocated}
}

// One row per product/unit on the selected date. A saved/draft allocation
// replaces the automatic suggestion; recorded actual is a separate measure.
export function selectedTargetDay(date,today,assigned,suggested,actual,targets,saved){
 if(!date||solar(date)!==date)return []
 const map=new Map(),names=new Map((targets??[]).map(r=>[targetKey(r),r]))
 const get=r=>{const key=targetKey(r);if(!map.has(key)){const t=names.get(key);map.set(key,{code:r.code,unit:r.unit,name:t?.name??r.name??r.code,planningOnly:t?.planningOnly??r.planningOnly??false,plan:null,actual:null,kind:null,assignment:null,proposal:null})}return map.get(key)}
 for(const r of assigned??[])if(r.date===date){const x=get(r);x.plan=r.quantity;x.assignment=r;x.kind=(saved??[]).some(a=>assignmentKey(a)===assignmentKey(r)&&a.quantity===r.quantity)?'saved':'draft'}
 if(date>=today)for(const r of suggested??[]){const x=get(r);if(x.plan===null){x.plan=r.quantity;x.kind='suggested';x.proposal=r}}
 if(date<=today)for(const r of actual??[])if(r.date===date&&Number.isSafeInteger(r.quantity)&&r.quantity>=0){const x=get(r);x.actual=(x.actual??0)+r.quantity}
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'fa')||a.code.localeCompare(b.code))
}

// Allocate a total across remaining working days without altering existing rows.
// A known per-day upper limit is a hard ceiling; absent evidence is an explicitly provisional equal spread.
export function distributeTargetTotal(rows,target,total,month,closed,today,{from=today,to=month+'/31',dailyLimit=null}={}){
 if(!validTarget(target)||!validQuantity(total)||total>targetBalance(target,rows,today).unallocated)throw Error('تعداد از مانده هدف بیشتر است یا معتبر نیست.')
 const taken=new Set(rows.filter(r=>targetKey(r)===targetKey(target)).map(r=>r.date))
 const dates=targetCalendarDays(month,closed,today).open.filter(d=>d>=from&&d<=to&&!taken.has(d))
 if(!dates.length)throw Error('روز کاری آزاد برای این کالا وجود ندارد.')
 if(dailyLimit!==null&&(!validQuantity(dailyLimit)||total>dates.length*dailyLimit))throw Error('تعداد در ظرفیت روزهای انتخابی جا نمی‌شود.')
 const proposed=spread(total,dates)??[]
 if(proposed.reduce((n,r)=>n+r.qty,0)!==total)throw Error('تخصیص کامل نشد.')
 let next=rows.map(r=>({...r}));for(const d of proposed)if(d.qty>0)next=changeTargetAssignment(next,{to:{code:target.code,unit:target.unit,date:d.date},quantity:d.qty},[target],month,closed,today)
 return next
}
