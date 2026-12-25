import {readHourlyCustomerEstimate,readNormalDay} from './saba-hourly-capacity.mjs'
import {registeredCatalog} from './registered-catalog.js'
import {plannerCatalog,productionCodeForCatalogId} from '../saba/planner-catalog.mjs'
import {registrationSeed} from './registration-seed.js'
import {sabaGoods} from './saba-goods.js'
import {customerOrderUnit} from '../../shared/saba-customer-production-order.mjs'
import {previousMonths,monthCalendar} from '../../shared/saba-order-plan.mjs'
import {tehranToday,solar,monthDates} from '../../shared/saba-survey.mjs'
import {validatePlanningContext,jointCapacityToPromise,contextsIndependent} from '../../shared/saba-commercial-capacity.mjs'
import {receiptDaySummary,hypotheticalHours} from '../../shared/saba-hourly-capacity.mjs'
import {selectedBomIsVerified} from './saba-commercial-bom-verification.mjs'
// Convert a Persian month boundary to UTC timestamp without guessing Iran's offset.
export function tehranMonthWindow(month){
 if(typeof month!=='string'||solar(month+'/01')!==month+'/01')return null
 const [y,m]=month.split('/').map(Number),next=m===12?(y+1)+'/01':y+'/'+String(m+1).padStart(2,'0')
 const fmt=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'})
 const persian=seconds=>{const parts=fmt.formatToParts(new Date(seconds*1000));return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('/')}
 function boundary(date){
  const year=Number(date.slice(0,4))
  let lo=Date.UTC(year+621,0,1)/1000,hi=Date.UTC(year+622,6,1)/1000
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(persian(mid)<date)lo=mid+1;else hi=mid}
  return new Date(lo*1000).toISOString().slice(0,19).replace('T',' ')
 }
 return [boundary(month+'/01'),boundary(next+'/01')]
}
export function storefrontLines(rows,goods){
 const production=plannerCatalog(goods,sabaGoods,registrationSeed),byCode=new Map(production.filter(g=>g.kind==='محصول تولیدی'&&g.active&&g.shop).map(g=>[g.code,g]))
 const saleable=new Set(goods.filter(g=>g.saleable===1||g.saleable===true).map(g=>String(g.code)))
 const lines=[],unmatched=[],seen=new Set()
 for(const r of rows){
  const id='store:'+r.order_id+':'+r.product_id,code=productionCodeForCatalogId(r.product_id),g=byCode.get(code),unit=customerOrderUnit({id:r.product_id,name:r.name,orderable:true})
  if(seen.has(id)||!['pending','approved'].includes(r.status)||!Number.isSafeInteger(r.quantity)||r.quantity<=0||!g||!saleable.has(code)||unit!==g.basis){unmatched.push({id});continue}
  seen.add(id);lines.push({id,shop:String(g.shop),code,name:g.name,unit,quantity:r.quantity,confirmed:false,status:r.status})
 }
 return {lines,unmatched:unmatched.length}
}
async function mapRows(db,rows){
 if(!rows.length)return {lines:[],unmatched:0}
 const codes=[...new Set(rows.map(r=>productionCodeForCatalogId(r.product_id)).filter(Boolean))]
 const goods=codes.length?(await db.prepare("SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code IN ("+codes.map(()=>'?').join(',')+")").bind(...codes).all()).results:[] 
 return storefrontLines(rows,goods||[])
}
export function mergeReviewTargets(confirmed,storefront){
 const out=new Map()
 for(const [kind,rows] of [['confirmed',confirmed],['storefront',storefront]])for(const r of rows){const key=r.code+'|'+r.unit,item=out.get(key)||{code:r.code,name:r.name,unit:r.unit,confirmed:0,storefront:0,quantity:0};item[kind]+=r.quantity;item.quantity+=r.quantity;out.set(key,item)}
 return [...out.values()].sort((a,b)=>a.code.localeCompare(b.code))
}
export async function storefrontMonthDemand(db,shop,month,confirmed){
 const dates=tehranMonthWindow(month)
 if(!dates)return {known:false,reason:'invalid-month',targets:[],combined:[],lines:[]}
 // A quote is not production approval. Exclude cancelled orders and any exact
 // order ID already linked to the confirmed commercial demand ledger.
 const {results}=await db.prepare("SELECT o.id AS order_id,o.status,i.product_id,i.quantity,p.name FROM orders o JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id WHERE o.status IN ('pending','approved') AND o.created_at>=? AND o.created_at<? AND NOT EXISTS(SELECT 1 FROM saba_commercial_demand_v1 d WHERE d.request_id=o.id) ORDER BY o.created_at,o.id,i.product_id LIMIT 1001").bind(...dates).all()
 if(!results||results.length>1000)return {known:false,reason:'scope-too-large',targets:[],combined:[],lines:[]}
 const mapped=await mapRows(db,results),lines=mapped.lines.filter(l=>l.shop===shop),combined=mergeReviewTargets(confirmed,lines)
 return {known:true,unmatched:mapped.unmatched,lines,targets:combined.filter(r=>r.storefront>0).map(r=>({code:r.code,name:r.name,unit:r.unit,quantity:r.storefront})),combined}
}
// Model-specific observed healthy working-day quantities, not plant availability.
// Never combine independent historical rates for different SKUs into an ETA.
export function historicalWorkdayEstimate(rows,line,month){
 if(!line||!Number.isSafeInteger(line.quantity)||line.quantity<1)return null
 const prior=previousMonths(month,3),working=new Set(prior.flatMap(m=>monthCalendar(m+'/01',m==='1405/10'?['1405/10/01']:[]).all||[]))
 const amounts=rows.filter(r=>working.has(r.date)&&Number.isSafeInteger(r.quantity)&&r.quantity>0).map(r=>r.quantity).sort((a,b)=>a-b)
 const low=amounts.slice(0,Math.floor(amounts.length/2))
 if(!amounts.length)return null
 if(amounts.length===1)return {workdays:Math.ceil(line.quantity/amounts[0]),sampleDays:1,hours:null,confidence:'single-observation'}
 const avg=low.reduce((a,b)=>a+b,0)/low.length
 return {workdays:Math.ceil(line.quantity/avg),sampleDays:amounts.length,hours:null}
}
async function exactHistoricalReadiness(db,line,month){
 const prior=previousMonths(month,3)
 if(!prior.length)return null
 try{
  const {results}=await db.prepare("SELECT receipt_date AS date,SUM(receipt_quantity) AS quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<? AND product_code=? AND display_unit=? AND final_equivalent=1 GROUP BY receipt_date ORDER BY receipt_date LIMIT 100").bind(line.shop,prior.slice().sort()[0]+'/01',month+'/01',line.code,line.unit).all()
  const daily=historicalWorkdayEstimate(results||[],line,month)
  const hourly=await readHourlyCustomerEstimate(db,line.shop,month,line.code,line.unit,line.quantity)
  if(!daily)return null
  if(hourly)return {...daily,hours:hourly.hours,hourSampleDays:hourly.sampleDays,hourMethod:'matched-productive-minutes'}
  // Normal productive day is manager-confirmed planning input, not a measured
  // duration for the historical receipts. Never call this actual measured rate.
  const day=await readNormalDay(db,line.shop).catch(()=>null)
  const mean=receiptDaySummary(results||[],month).mean
  const estimate=day?hypotheticalHours(line.quantity,mean,day.minutes):null
  return estimate?{...daily,hours:Math.max(1,Math.round(estimate.hours*60))/60,hourMethod:'usual-day-estimate'}:daily
 }catch{return null}
}
// Public registered label for the two-piece plain sheet set identifies both
// exact component models, dimensions and count. Verify the current master
// codes and matching plain/white 25g scope before using any partial proxy.
// This is NOT a complete set recipe or assembly/packing time.
const normalizeLabel=x=>String(x??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[×xX]/g,'*').replace(/\s+/g,' ').trim()
async function knownPlainSheetComponents(db,line){
 if(line.shop!=='1'||line.code!=='4020001'||line.unit!=='ست')return null
 const label=normalizeLabel(registeredCatalog.find(p=>p.id===2078923)?.label)
 if(!/ملحفه ساده 120\*220/.test(label)||!/روبالشتی 50\*70/.test(label)||!/عدد 2/.test(label))return null
 const codes=['4020001','3060005','3050001']
 if(productionCodeForCatalogId(2078923)!==codes[0]||productionCodeForCatalogId(2078929)!==codes[1]||productionCodeForCatalogId(2078798)!==codes[2])return null
 const {results}=await db.prepare("SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code IN (?,?,?)").bind(...codes).all()
 if(!results||results.length!==3||results.some(g=>!g.active||!g.saleable))return null
 const catalog=plannerCatalog(results,sabaGoods,registrationSeed)
 if(codes.some((c,i)=>!catalog.some(g=>g.code===c&&String(g.shop)==='1'&&g.kind==='محصول تولیدی'&&g.basis===(i===0?'ست':'عدد'))))return null
 const names=codes.map(c=>normalizeLabel(results.find(g=>String(g.code)===c)?.name))
 const common=n=>/سفید/.test(n)&&/25\s*گرم/.test(n)
 const sheet=n=>/(120\*220|220\*120)/.test(n),pillow=n=>/(50\*70|70\*50)/.test(n)
 if(!names.every(common)||!sheet(names[0])||!pillow(names[0])||!/ساده/.test(names[0])||!sheet(names[1])||!/(بدون کش|ساده)/.test(names[1])||!pillow(names[2])||!/روبالشتی/.test(names[2]))return null
 return [{code:codes[1],name:'ملحفه ساده',shop:'1',unit:'عدد',quantity:line.quantity},{code:codes[2],name:'روبالشتی',shop:'1',unit:'عدد',quantity:line.quantity}]
}
async function historicalLineReadiness(db,line,month){
 const exact=await exactHistoricalReadiness(db,line,month)
 if(exact)return exact
 try{
  const components=await knownPlainSheetComponents(db,line)
  if(!components)return null
  const estimates=[]
  for(const component of components){
   const evidence=await exactHistoricalReadiness(db,component,month)
   if(evidence?.hours==null)return null
   estimates.push({name:component.name,quantity:component.quantity,hours:evidence.hours,sampleDays:evidence.sampleDays})
  }
  const componentHours=estimates.reduce((sum,c)=>sum+c.hours,0)
  // Final packaging is a manager-reported operation per single set, not a
  // measured historical rate or a mother-pack duration. Apply only to this
  // exact verified component proxy; exact finished receipt estimates already
  // include the finished output and must never receive this added duration.
  let packingSecondsPerUnit=null
  try{
   const hint=await db.prepare("SELECT seconds_per_unit FROM saba_product_final_pack_hint_v1 WHERE shop=? AND code=? AND unit=?").bind(line.shop,line.code,line.unit).first()
   if(Number.isSafeInteger(hint?.seconds_per_unit)&&hint.seconds_per_unit>=1&&hint.seconds_per_unit<=86400)packingSecondsPerUnit=hint.seconds_per_unit
  }catch{}
  const packingHours=packingSecondsPerUnit===null?null:packingSecondsPerUnit*line.quantity/3600
  return {kind:'component-only',hours:componentHours+(packingHours??0),confidence:estimates.some(c=>c.sampleDays===1)?'single-observation':'multi-day',components:estimates,...(packingHours===null?{}:{componentHours,packingSecondsPerUnit,packingHours,packingMethod:'manager-reported-provisional'})}
 }catch{return null}
}
export const pendingReadiness=()=>({status:'assessment-pending',earliestDate:null,calendarDays:null})
export async function storefrontReadiness(db,userId,orderId,today=tehranToday()){
 // This query is both ownership and order identity check; no customer details.
 const order=await db.prepare("SELECT id,status FROM orders WHERE id=? AND user_id=?").bind(orderId,userId).first()
 if(!order)return null
 if(order.status==='cancelled')return {status:'cancelled',earliestDate:null,calendarDays:null}
 if(!['pending','approved'].includes(order.status))return pendingReadiness()
 const month=today.slice(0,7),last=monthDates(month+'/01').at(-1)
 if(!last)return pendingReadiness()
 // Never double-simulate a storefront order that is already explicitly linked.
 const linked=await db.prepare("SELECT 1 AS linked FROM saba_commercial_demand_v1 WHERE request_id=? LIMIT 1").bind(orderId).first()
 if(linked)return pendingReadiness()
 const {results}=await db.prepare("SELECT o.id AS order_id,o.status,i.product_id,i.quantity,p.name FROM order_items i JOIN orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id WHERE o.id=? AND o.user_id=? ORDER BY i.product_id LIMIT 13").bind(orderId,userId).all()
 if(!results?.length||results.length>12)return pendingReadiness()
 const mapped=await mapRows(db,results)
 if(mapped.unmatched||mapped.lines.length!==results.length)return pendingReadiness()
 const candidates=mapped.lines.map(l=>({...l,dueDate:last})),shops=[...new Set(candidates.map(l=>l.shop))]
 const pending=async()=>{
  if(candidates.length===1){const historical=await historicalLineReadiness(db,candidates[0],month);return historical?{...pendingReadiness(),historical}:pendingReadiness()}
  // Individual observations are not a shared-resource schedule. Bound the
  // extra history queries and mark missing evidence per line explicitly.
  if(candidates.length>4)return pendingReadiness()
  const historicalLines=[]
  for(const [i,c] of candidates.entries()){
   const estimate=await historicalLineReadiness(db,c,month)
   historicalLines.push({name:String(results[i].name||'').slice(0,200),quantity:c.quantity,unit:c.unit,estimate})
  }
  const known=historicalLines.filter(x=>Number.isFinite(x.estimate?.hours))
  const sequentialHours=shops.length===1&&known.length===historicalLines.length&&known.every(x=>x.estimate.kind!=='component-only')?known.reduce((a,x)=>a+x.estimate.hours,0):null
  const partialWorkHours=shops.length===1&&sequentialHours===null&&known.length?known.reduce((a,x)=>a+x.estimate.hours,0):null
  return {...pendingReadiness(),historicalLines,sequentialHours,...(partialWorkHours!==null?{partialWorkHours}:{})}
 }
 const states=[]
 for(const shop of shops){
  const state=await db.prepare("SELECT context,assignments FROM saba_commercial_plan_state_v1 WHERE shop=? AND month=?").bind(shop,month).first()
  if(!state)return pending()
  const context=JSON.parse(state.context),previousAssignments=JSON.parse(state.assignments)
  if(!Array.isArray(previousAssignments)||!validatePlanningContext(context,{shop,asOf:today}))return pending()
  states.push({shop,month,asOf:today,context,previousAssignments})
 }
 const bomRow=await db.prepare("SELECT payload FROM saba_operator_bom_snapshot WHERE id=1").first(),bom=JSON.parse(bomRow?.payload||'null')
 if(!contextsIndependent(states.map(s=>s.context))||states.some(s=>!selectedBomIsVerified(s.context,bom)))return pending()
 const estimates=[]
 for(const input of states){
  const {results}=await db.prepare("SELECT request_id,line_number,product_code,product_name,unit,quantity,due_date,urgent FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=? ORDER BY due_date LIMIT 151").bind(input.shop,last).all()
  if(!results||results.length>150)return pending()
  const orders=results.map(r=>({id:r.request_id+':'+r.line_number,shop:input.shop,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date,urgent:r.urgent===1,confirmed:true}))
  const result=jointCapacityToPromise({...input,orders},candidates.filter(l=>l.shop===input.shop))
  if(result.unknown||!result.fullCartFeasible||!result.earliestFeasibleDate)return pending()
  estimates.push(result.earliestFeasibleDate)
 }
 const earliestDate=estimates.sort().at(-1)
 // Return only customer-relevant readiness, not private recipes, warehouse,
 // other customer orders, individual resource rates or stock.
 return {status:'estimated',earliestDate,calendarDays:Number(earliestDate.slice(-2))-Number(today.slice(-2))}
}
