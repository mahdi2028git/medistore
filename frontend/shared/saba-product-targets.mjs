import {observedPeriodCapacityAt,observedCapacityAt} from './saba-observed-daily-capacity.mjs'
import {finalPlannerGoods,validPlanScope,isSetComponent} from './saba-production-settings.mjs'
import {sabaWeekday} from './saba-period.mjs'
import {quantity,monthCalendar,spread} from './saba-order-plan.mjs'
// A target is a finished production-plan SKU, not a purchased input or an
// arbitrary count-based catalog item. Cut/component stock is managed by BOM/stages.
export function manualTargetGoods(catalog,shop){
 return finalPlannerGoods(catalog,shop).filter(g=>g.active===true&&g.kind==='محصول تولیدی'&&/^[34]\d{6}$/.test(String(g.code)))
}
// All verified production models may have a planning target; parts are stage goals, not additional finished sets.
export function allTargetGoods(catalog,shop){return catalog.filter(g=>String(g.shop)===String(shop)&&g.active===true&&g.kind==='محصول تولیدی'&&/^[34]\d{6}$/.test(String(g.code))&&['عدد','ست'].includes(g.basis))}
export function partitionManualTargets(rows,catalog,shop){
 const keys=new Set(allTargetGoods(catalog,shop).map(g=>String(g.code)+'|'+g.basis))
 return {valid:rows.filter(r=>keys.has(String(r.code)+'|'+r.unit)),held:rows.filter(r=>!keys.has(String(r.code)+'|'+r.unit))}
}
export function manualTargetCatalog(catalog,shop){
 const eligible=allTargetGoods(catalog,shop),finalCodes=new Set(manualTargetGoods(catalog,shop).map(g=>String(g.code)))
 return eligible.map(g=>({code:String(g.code),name:g.name,group:g.group,kind:g.kind,shop:g.shop==null?null:String(g.shop),active:g.active===true,unit:g.unit,model:g.model??null,alternate:g.alternate??null,basis:g.basis,component:isSetComponent(shop,g.code)&&!finalCodes.has(String(g.code)),eligible:true}))
}
export function normalizeManualTargets(rows,catalog,month,shop){
 if(!validPlanScope(month,shop)||!Array.isArray(rows)||rows.length>500)throw Error('فهرست هدف معتبر نیست.')
 const goods=new Map(allTargetGoods(catalog,shop).map(g=>[String(g.code),g]))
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
 const calendar=monthCalendar(month+'/01',[...new Set([...closed])],month+'/01'),days=calendar.all??[]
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

// Derive every period from the same integer daily allocation. Week is Saturday–Friday,
// clipped to the selected month; a closed date has no scheduled quantity.
export function targetPeriods(row,month,day,calendarKnown){
 const wd=sabaWeekday(month.replace('/','-'),Number(day?.slice(-2))),index=Number(day?.slice(-2));
 const sameMonth=day?.slice(0,7)===month&&wd!==null;
 const weekStart=sameMonth?index-(wd+1)%7:null;
 const sum=(from,to)=>calendarKnown&&Array.isArray(row.byDay)?row.byDay.filter(d=>{const n=Number(d.date.slice(-2));return d.date.slice(0,7)===month&&n>=from&&n<=to}).reduce((n,d)=>n+d.qty,0):null;
 return {monthly:row.quantity,week:sameMonth?sum(weekStart,weekStart+6):null,decades:[sum(1,10),sum(11,20),sum(21,31)],day:sameMonth?sum(index,index):null};
}
export function heldTargetRows(rows){return rows.map(({code,name,unit,quantity})=>({code,name,unit,quantity,reason:'کد کالا در فهرست فعال و قابل‌تولید این کارگاه تأیید نشده است'}))}

// Curated model equivalence from private formula snapshot 1405/10/02 and
// catalog review. Different sizes/customer variants are only approximate;
// no transfer between families, units, workshops, or materially different recipes.
const peerGroups=[
 {shop:'2',unit:'عدد',codes:['4100006','4100007','4100008','4100009','4100012','4110007','4110008','4110011','4110012','4110013','4110015','4110016'],label:'لباس مردانه فیروزه، فرمول هم‌خانواده'},
 {shop:'2',unit:'عدد',codes:['4100002','4100003','4100004','4100005','4100013','4110002','4110003','4110004','4110005','4110014'],label:'لباس زنانه بهاره، فرمول هم‌خانواده'},
 {shop:'2',unit:'عدد',codes:['4100001','4110001'],label:'لباس شیردهی هم‌مدل'},
 {shop:'1',unit:'عدد',codes:['3010026','3010002'],label:'گان بیمار ۳۸ گرم، رنگ متفاوت'},
 {shop:'1',unit:'ست',codes:['4010025','4010002'],label:'ست گان و کلاه با ترکیب مشابه'}
];
export function capacityPeerCodes(g,shop){return peerGroups.find(x=>x.shop===String(shop)&&x.unit===g.basis&&x.codes.includes(String(g.code)))?.codes??[]}
export function productCapacityEvidence(g,shop,month,today,ranges){
 const stages=g.basis==='ست'?['set']:String(shop)==='1'?['intermediate','finished']:['finished'];
 const rangeFor=code=>{const days=new Map();for(const r of ranges??[])if(r.code===code&&r.unit===g.basis&&stages.includes(r.stage))for(const d of r.days??[])if(d.date<month+'/01'&&d.date<=today)days.set(d.date,(days.get(d.date)??0)+d.quantity);return {days:[...days].map(([date,quantity])=>({date,quantity}))}};
 const own=rangeFor(String(g.code)),exact=observedCapacityAt(own,month+'/01',today),eligible=peerGroups.find(x=>x.shop===String(shop)&&x.unit===g.basis&&x.codes.includes(String(g.code)));
 const peers=(eligible?.codes??[]).filter(code=>code!==String(g.code)).map(code=>({code,days:rangeFor(code).days})).filter(x=>x.days.length);
 // Do not sum simultaneous peer outputs or claim shared capacity. Lowest
 // observed peer day is the conservative provisional estimate, not a guarantee.
 const sample=peers.flatMap(p=>p.days.map(d=>d.quantity)),peer=sample.length?{daily:Math.floor(Math.min(...sample)),sourceCodes:peers.map(p=>p.code),observations:sample.length,reason:eligible.label,source:'فرمول ساخت ۱۴۰۵/۱۰/۰۲ و رسید تولید مدل مشابه'}:null;
 return {kind:exact?.minimum!=null?'observed':peer?'similar':own.days.length?'single':'unknown', daily:exact?.minimum!=null?Math.floor(exact.minimum):peer?.daily??null,exactObservations:own.days.length,exactSingle:own.days.length===1?own.days[0].quantity:null,peer,minimum:exact?.minimum??null,maximum:exact?.maximum??null};
}

// User-approved planning-only peer definitions. These never authorize a held
// master code for orders, actuals, edits or BOM allocation.
const heldPeers={
 '3040021':{shop:'1',unit:'عدد',codes:['3040005','3040006'],label:'شان دولایه ساده ۳۸ گرم، ابعاد بزرگ‌تر'},
 '4100014':{shop:'2',unit:'عدد',codes:['4100008','4110011'],label:'لباس مردانه فیروزه، سایز XXL مشابه'},
 '4100015':{shop:'2',unit:'عدد',codes:['4110004'],label:'لباس زنانه بهاره، سایز XXL مشابه'},
 '3030004':{shop:'1',unit:'عدد',codes:['4010006'],label:'کلاه بیمار صورتی ۳۸ گرم، جزء ست',component:true}
}
export function heldProgramCapacityCodes(row,shop){const p=heldPeers[row.code];return p?.shop===String(shop)&&p.unit===row.unit?p.codes:[]}
export function heldProgramCapacityEvidence(row,shop,month,today,ranges,recordedRanges=[]){
 const p=heldPeers[row.code];if(p?.shop!==String(shop)||p.unit!==row.unit)return {kind:'unknown',daily:null}
 const read=(code,input,offPlan=false)=>{
  const unit=p.component?'ست':row.unit,stages=p.component?['set']:String(shop)==='1'?['intermediate','finished']:['finished'],days=new Map()
  for(const r of input??[])if(r.code===code&&r.unit===unit&&stages.includes(r.stage))for(const d of r.days??[])if(d.date<month+'/01'&&d.date<=today)days.set(d.date,(days.get(d.date)??0)+d.quantity)
  const ds=[...days].map(([date,quantity])=>({date,quantity})),cap=observedCapacityAt({days:ds},month+'/01',today)
  return {code,offPlan,observations:ds.length,daily:cap?.minimum!=null?Math.floor(cap.minimum):ds.length===1?Math.floor(ds[0].quantity):null}
 }
 let observed=p.codes.map(code=>read(code,ranges)).filter(r=>r.daily!==null);if(!observed.length)observed=p.codes.map(code=>read(code,recordedRanges,true)).filter(r=>r.daily!==null);if(!observed.length)return {kind:'unknown',daily:null,reason:p.label}
 const low=Math.min(...observed.map(r=>r.daily)),observations=observed.reduce((n,r)=>n+r.observations,0),sourceCodes=observed.map(r=>r.code)
 // Formula snapshot 1405/10/02: 4010006 whole-product batch100 uses100
 // cap cut 2070004. A completed set therefore contains one equivalent cap;
 // it does not evidence standalone cap manufacturing throughput.
 if(p.component)return {kind:'component-equivalent',daily:null,componentEquivalent:low,sourceCodes,observations,reason:p.label,source:'فرمول ساخت ۱۴۰۵/۱۰/۰۲، یک برش کلاه در هر ست و رسید نهایی ست'}
 return {kind:'similar',daily:low,sourceCodes,observations,reason:p.label,source:observed.some(r=>r.offPlan)?'تنها سابقه موجود در روز غیرکاری؛ شاهد محدود و غیرقطعی':'حد پایین میانگین نیمه پایین سوابق مدل مشابه؛ تک مشاهده اگر فقط یک روز ثبت شده'}
}
