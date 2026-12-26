import {solar} from './saba-survey.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
const validDate=d=>typeof d==='string'&&solar(d)===d
const qty=n=>Number.isSafeInteger(n)&&n>=0
// Conservative block scheduler: a named shared resource serves one job per
// working day. Different independent resources may run concurrently. No
// assumed minutes, implied staffing, component-to-set conversions or SKU mix.
export function allocateProductionBlocks({asOf,workingDays,tasks,previousAssignments=[],coverageConfirmed=false}={}){
 const fail=reason=>({ready:false,reason,assignments:[],unallocated:[]})
 if(!coverageConfirmed)return fail('actual-coverage-required')
 if(!validDate(asOf)||!Array.isArray(workingDays)||!workingDays.every(validDate)||new Set(workingDays).size!==workingDays.length||!Array.isArray(tasks)||!Array.isArray(previousAssignments))return fail('invalid-input')
 const future=workingDays.filter(d=>d>asOf&&!isPlanningHoliday(d)).sort()
 const frozen=previousAssignments.filter(d=>validDate(d.date)&&d.date<=asOf).map(d=>({...d}))
 const seen=new Set()
 for(const t of tasks){
  if(typeof t?.id!=='string'||!t.id||seen.has(t.id)||!['1','2'].includes(t.shop)||typeof t.code!=='string'||!t.code||!['برش','محصول نیمه‌ساخته','ست','محصول تکی'].includes(t.stage)||!['عدد','ست','قطعه','برش'].includes(t.unit)||!qty(t.remaining)||!validDate(t.dueDate)||!Array.isArray(t.dependencies)||t.dependencies.some(x=>typeof x!=='string'))return fail('invalid-task')
  seen.add(t.id)
 }
 if(tasks.some(t=>t.dependencies.some(id=>id===t.id||!seen.has(id))))return fail('invalid-dependency')
 const todo=tasks.slice().sort((a,b)=>(validDate(a.priorityDate)?a.priorityDate:a.dueDate).localeCompare(validDate(b.priorityDate)?b.priorityDate:b.dueDate)||Number(b.urgent===true)-Number(a.urgent===true)||a.id.localeCompare(b.id))
 const completed=new Map(tasks.filter(t=>t.remaining===0).map(t=>[t.id,asOf])),reserved=new Set(),done=new Set(),assignments=[],unallocated=[]
 // Repeatedly resolve only tasks whose upstream requirements have completed.
 // A dependency release is after the upstream last workday; no same-day
 // handoff is assumed without measured process-level scheduling.
 while(done.size<todo.length){
  const next=todo.find(t=>!done.has(t.id)&&(t.remaining===0||t.dependencies.every(id=>completed.has(id))))
  if(!next)break
  const t=next;done.add(t.id)
  if(t.remaining===0)continue
  if(typeof t.resource!=='string'||!t.resource||!qty(t.dailyCapacity)||t.dailyCapacity<=0){unallocated.push({id:t.id,quantity:t.remaining,reason:'capacity-or-resource-unknown'});continue}
  const earliest=[asOf,...t.dependencies.map(id=>completed.get(id))].sort().at(-1)
  let left=t.remaining,last=null
  for(const date of future){if(date<=earliest||left===0)continue;const key=t.shop+'|'+t.resource+'|'+date;if(reserved.has(key))continue
   const quantity=Math.min(t.dailyCapacity,left)
   assignments.push({id:t.id,shop:t.shop,code:t.code,stage:t.stage,unit:t.unit,resource:t.resource,date,quantity,dueDate:t.dueDate,late:date>t.dueDate,provisional:t.capacityConfirmed!==true})
   reserved.add(key);left-=quantity;last=date
  }
  if(left>0)unallocated.push({id:t.id,quantity:left,reason:'insufficient-working-days'})
  else completed.set(t.id,last)
 }
 for(const t of todo.filter(t=>!done.has(t.id)&&t.remaining>0))unallocated.push({id:t.id,quantity:t.remaining,reason:'dependency-incomplete'})
 assignments.sort((a,b)=>a.date.localeCompare(b.date)||a.shop.localeCompare(b.shop)||a.resource.localeCompare(b.resource)||a.id.localeCompare(b.id))
 const decades=[1,2,3].map(n=>({decade:n,assignments:assignments.filter(a=>Math.min(3,Math.ceil(Number(a.date.slice(-2))/10))===n)}))
 return {ready:true,frozen,assignments,decades,unallocated,late:assignments.filter(a=>a.late),requireManagerReview:true}
}
