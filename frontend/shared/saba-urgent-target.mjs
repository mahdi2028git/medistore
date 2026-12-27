import {manualTargetCatalog} from './saba-product-targets.mjs'
import {monthCalendar,quantity} from './saba-order-plan.mjs'
import {solar} from './saba-survey.mjs'
import {isSetComponent} from './saba-production-settings.mjs'

export function urgentDayEditable(day,today,closed=[]){
 if(typeof day!=='string'||solar(day)!==day||day<today)return false
 const calendar=monthCalendar(day.slice(0,7)+'/01',[...new Set([...closed,...(day.startsWith('1405/10/')?['1405/10/01']:[])])])
 return calendar.known&&calendar.all.includes(day)
}
// The day-entry picker is deliberately wider than the fixed monthly goal.
// Only active mapped production models, including explicit component operations,
// are selectable. Components are never commercial finished-product demand.
export function dailySpecialCatalog(catalog,shop){
 const final=manualTargetCatalog(catalog,shop).map(g=>({...g,stage:'finished'})),keys=new Set(final.map(g=>g.code+'|'+g.basis))
 const operations=catalog.filter(g=>String(g.shop)===String(shop)&&g.active===true&&g.kind==='محصول تولیدی'&&g.basis==='عدد'&&isSetComponent(shop,g.code)&&!keys.has(g.code+'|'+g.basis))
  .map(g=>({code:String(g.code),name:g.name,group:g.group,kind:g.kind,shop:String(g.shop),active:true,unit:g.unit,model:g.model??null,alternate:g.alternate??null,basis:g.basis,eligible:true,stage:'intermediate'}))
 return [...final,...operations].sort((a,b)=>a.code.localeCompare(b.code))
}
export function partitionDailySpecialTargets(rows,catalog,shop){
 const goods=new Map(dailySpecialCatalog(catalog,shop).map(g=>[g.code+'|'+g.basis,g.stage]))
 const valid=rows.filter(r=>goods.get(r.code+'|'+r.unit)===(r.stage??'finished'))
 return {valid,held:rows.filter(r=>!valid.includes(r))}
}
export function normalizeUrgentTargets(rows,catalog,shop,day,today,closed=[]){
 if(!urgentDayEditable(day,today,closed))throw Error('فقط روز کاری جاری یا آینده با تقویم تأییدشده قابل ویرایش است.')
 if(!Array.isArray(rows)||rows.length>500)throw Error('فهرست هدف معتبر نیست.')
 const out=[],seen=new Set(),goods=new Map(dailySpecialCatalog(catalog,shop).map(g=>[g.code+'|'+g.basis,g]))
 for(const row of rows){
  const g=goods.get(row?.code+'|'+row?.unit),stage=row?.stage??'finished'
  if(!g||g.stage!==stage)throw Error('کالا یا مرحله برای این کارگاه مجاز نیست.')
  const n=quantity(row.quantity);if(n===null)throw Error('تعداد هدف باید عدد صحیح از صفر تا یک میلیون باشد.')
  const r={code:g.code,name:g.name,unit:g.basis,quantity:n}
  const category=row.category??'urgent',priority=row.priority??'urgent',covered=row.covered==null||String(row.covered).trim()===''?null:quantity(row.covered)
  if(stage==='intermediate'&&(category!=='custom'||priority!=='normal'||covered!==null))throw Error('عملیات میانی فقط برنامه اختصاصی روز است؛ سفارش یا پوشش فروش نیست.')
  if(!['urgent','custom','website'].includes(category)||!['urgent','normal'].includes(priority)||(row.covered!=null&&String(row.covered).trim()!==''&&covered===null)||covered!==null&&covered>r.quantity)throw Error('دسته، اولویت یا پوشش هدف نامعتبر است.')
  const k=r.code+'|'+category;if(seen.has(k))throw Error('کالا و دسته تکراری است.');seen.add(k)
  if(r.quantity>0)out.push({...r,category,priority,covered,...(stage==='intermediate'?{stage}: {})})
 }
 return out.sort((a,b)=>a.code.localeCompare(b.code)||a.category.localeCompare(b.category))
}
// Gross accepted quantities are not necessarily outstanding. Only exact
// saved final-product assignments count toward that day's urgent production.
// A proposed reserve never adds demand or promises additional capacity.
export function urgentDaySummary(rows,orders,assignments,day,current){
 const key=r=>r.code+'|'+r.unit,map=new Map()
 const add=r=>{const k=key(r);if(!map.has(k))map.set(k,{code:r.code,name:r.name||r.code,unit:r.unit,manual:0,acceptedDue:0,assigned:current?0:null});return map.get(k)}
 for(const r of rows)if(r.stage!=='intermediate')add(r).manual+=r.quantity
 const urgent=new Map(orders.filter(o=>o.urgent===true&&o.confirmed===true).map(o=>[o.id,o]))
 for(const o of urgent.values())if(o.dueDate<=day)add(o).acceptedDue+=o.quantity
 for(const a of assignments){const o=urgent.get(a.purpose);if(current&&o&&a.date===day&&a.code===o.code&&a.unit===o.unit&&a.stage!=='برش'&&Number.isSafeInteger(a.quantity)&&a.quantity>0)add(o).assigned+=a.quantity}
 return [...map.values()].map(r=>({...r,priority:Math.max(r.manual,r.assigned??0),unallocated:r.assigned===null?null:Math.max(0,r.manual-r.assigned)}))
}

export function urgentPriorityDate(order,rows,asOf){
 if(order.confirmed!==true||order.urgent!==true)return order.dueDate
 const earliest=rows.filter(r=>r.stage!=='intermediate'&&r.code===order.code&&r.unit===order.unit&&r.quantity>0&&(r.priority??'urgent')==='urgent'&&r.date>asOf&&r.date<order.dueDate).map(r=>r.date).sort()[0]
 return earliest??order.dueDate
}

export function specialMonthTotals(rows){
 const map=new Map()
 for(const r of rows){if(r.stage==='intermediate')continue;const k=r.code+'|'+r.unit,x=map.get(k)||{code:r.code,name:r.name,unit:r.unit,gross:0,net:0,unknown:0};x.gross+=r.quantity
 if(r.covered==null)x.unknown+=r.quantity
 else x.net+=Math.max(0,r.quantity-r.covered)
 map.set(k,x)}
 return [...map.values()]
}
// Coverage represents same demand already in monthly base/current stock/
// existing order target as explicitly checked by manager. Never infer it.
export function mergeSpecialProgramTargets(baseRows,confirmedRows,storefront,totals,combine){
 const byCode=new Map(baseRows.map(r=>[r.code+'|'+r.unit,{...r}]))
 for(const t of totals){const k=t.code+'|'+t.unit,b=byCode.get(k);if(b||t.net>0)byCode.set(k,{...(b??t),quantity:(b?.quantity??0)+t.net})}
 return combine([...byCode.values()],confirmedRows,storefront).map(r=>{const k=r.code+'|'+r.unit,t=totals.find(x=>x.code+'|'+x.unit===k);return {...r,base:baseRows.find(x=>x.code+'|'+x.unit===k)?.quantity??null,specialNet:t?.net??0,specialUnknown:t?.unknown??0}})
}

export function previewSpecialImport(rows,catalog,shop,date){
 const errors=[],out=[],seen=new Set(),map=new Map(catalog.map(g=>[g.code,g]))
 const categoryMap={'فوری':'urgent','اختصاصی':'custom','سفارشی':'custom','سایت':'website','وب‌سایت':'website','urgent':'urgent','custom':'custom','website':'website'}
 const priorityMap={'فوری':'urgent','عادی':'normal','urgent':'urgent','normal':'normal'}
 for(const [i,row] of (rows??[]).entries()){
  if(!Array.isArray(row)||!row.some(v=>v!=null&&String(v).trim()))continue
  if(i===0&&String(row[0]).includes('تاریخ'))continue
  const [d,c,p,k,q,cover]=row.map(v=>String(v??'').trim()),g=map.get(k),n=quantity(q),covered=cover===''?null:quantity(cover),category=categoryMap[c],priority=priorityMap[p],key=k+'|'+category
  if(solar(d)!==date||!g||String(g.shop)!==shop||!category||!priority||n===null||cover!==''&&covered===null||covered!==null&&covered>n||g?.stage==='intermediate'&&(category!=='custom'||priority!=='normal'||covered!==null)||seen.has(key)){errors.push('ردیف '+(i+1)+' معتبر نیست یا تکراری است.');continue}
  seen.add(key);out.push({code:k,name:g.name,unit:g.basis,quantity:n,covered,category,priority,...(g.stage==='intermediate'?{stage:g.stage}:{})})
 }
 if(out.length>500)errors.push('حداکثر ۵۰۰ ردیف در هر روز.')
 return {rows:out,errors}
}
