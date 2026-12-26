import {observedPeriodCapacityAt} from './saba-observed-daily-capacity.mjs'
import {finalPlannerGoods,validPlanScope} from './saba-production-settings.mjs'
import {quantity,monthCalendar,spread} from './saba-order-plan.mjs'
// A target is a finished production-plan SKU, not a purchased input or an
// arbitrary count-based catalog item. Cut/component stock is managed by BOM/stages.
export function manualTargetGoods(catalog,shop){
 return finalPlannerGoods(catalog,shop).filter(g=>g.active===true&&g.kind==='محصول تولیدی'&&/^[34]\d{6}$/.test(String(g.code)))
}
export function partitionManualTargets(rows,catalog,shop){
 const keys=new Set(manualTargetGoods(catalog,shop).map(g=>String(g.code)+'|'+g.basis))
 return {valid:rows.filter(r=>keys.has(String(r.code)+'|'+r.unit)),held:rows.filter(r=>!keys.has(String(r.code)+'|'+r.unit))}
}
export function manualTargetCatalog(catalog,shop){
 const eligible=manualTargetGoods(catalog,shop)
 return eligible.map(g=>({code:String(g.code),name:g.name,group:g.group,kind:g.kind,shop:g.shop==null?null:String(g.shop),active:g.active===true,unit:g.unit,model:g.model??null,alternate:g.alternate??null,basis:g.basis,eligible:true}))
}
export function normalizeManualTargets(rows,catalog,month,shop){
 if(!validPlanScope(month,shop)||!Array.isArray(rows)||rows.length>500)throw Error('فهرست هدف معتبر نیست.')
 const goods=new Map(manualTargetGoods(catalog,shop).map(g=>[String(g.code),g]))
 const seen=new Set(),out=[]
 for(const r of rows){
  const code=typeof r?.code==='string'?r.code:'',g=goods.get(code)
  if(!g||seen.has(code)||r.unit!==g.basis)throw Error('کالا یا واحد برای این کارگاه مجاز نیست.')
  const n=quantity(r.quantity);if(n===null)throw Error('تعداد هدف باید عدد صحیح از صفر تا یک میلیون باشد.')
  seen.add(code);out.push({code,name:g.name,unit:g.basis,quantity:n})
 }
 return out.sort((a,b)=>a.code.localeCompare(b.code))
}
// Exact manual objective supersedes a forecast, but never silently reduces known commercial need.
// No manual target or forecast is a customer order. Unknown demand is not assumed to be zero.
export function manualTargetDecision(manual,demand,forecast=null){
 const m=quantity(manual),d=quantity(demand,Number.MAX_SAFE_INTEGER),f=quantity(forecast,Number.MAX_SAFE_INTEGER)
 if(m===null)return {manual:null,demand:d,forecast:f,target:d??f,risk:false,source:d!==null?'demand':f!==null?'forecast':'unknown'}
 return {manual:m,demand:d,forecast:f,target:d===null?m:Math.max(m,d),risk:d!==null&&m<d,source:'manual'}
}
// Only an unallocated illustrative target distribution, not a confirmed feasible schedule.
export function manualTargetSchedule(rows,month,closed=[]){
 const calendar=monthCalendar(month+'/01',[...new Set([...closed,...(month==='1405/10'?['1405/10/01']:[])])],month+'/01'),days=calendar.all??[]
 return {known:calendar.known,days,rows:calendar.known&&days.length?rows.map(r=>({...r,byDay:spread(r.quantity,days)})):[]}
}

export function observedMonthlyTarget(g,shop,month,today,ranges){
 const stages=g.basis==='ست'?['set']:String(shop)==='1'?['intermediate','finished']:['finished']
 // Caller supplies only final-equivalent receipt rows; exact SKU/stage/unit daily groups can be combined.
 const days=new Map();for(const r of ranges??[])if(r.code===String(g.code)&&stages.includes(r.stage)&&r.unit===g.basis)for(const d of r.days??[])days.set(d.date,(days.get(d.date)??0)+d.quantity)
 const row={days:[...days].map(([date,quantity])=>({date,quantity}))}
 const cap=observedPeriodCapacityAt(row,month+'/01',today,month,'month')
 const min=cap?.minimum??null,max=cap?.maximum??null
 return {minimum:min,maximum:max,suggested:min!==null&&max!==null?Math.min(1000000,Math.round((min+max)/2)):null,observedMonths:cap?.observedMonths??[]}
}

export function combineManualProgramTargets(manualRows,confirmedRows,storefront){
 const map=new Map(),key=r=>r.code+'|'+r.unit
 function put(r){const k=key(r);if(!map.has(k))map.set(k,{code:r.code,name:r.name,unit:r.unit,confirmed:0,storefront:0,manual:null});return map.get(k)}
 for(const r of confirmedRows??[])if(Number.isSafeInteger(r.quantity)&&r.quantity>=0)put(r).confirmed=r.quantity
 if(storefront?.known)for(const r of storefront.combined??[]){const x=put(r);x.confirmed=r.confirmed;x.storefront=r.storefront}
 for(const r of manualRows??[])if(Number.isSafeInteger(r.quantity)&&r.quantity>=0)put(r).manual=r.quantity
 return [...map.values()].map(r=>{const demand=r.confirmed+r.storefront;const choice=manualTargetDecision(r.manual,demand);return {...r,quantity:choice.target,risk:choice.risk,demandComplete:storefront?.known===true&&!storefront.unmatched,capacityVerified:false}}).sort((a,b)=>a.code.localeCompare(b.code))
}
