import {specialMonthTotals,mergeSpecialProgramTargets} from '../../../shared/saba-urgent-target.mjs'
import {readUrgentMonth} from '../../utils/saba-urgent-targets.js'
import {readEligibleManualProductionTargets} from '../../utils/saba-product-targets.js'
import {combineManualProgramTargets} from '../../../shared/saba-product-targets.mjs'
import {storefrontMonthDemand} from '../../utils/saba-storefront-demand.mjs'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {selectedBomIsVerified} from '../../utils/saba-commercial-bom-verification.mjs'
import {requireSabaPlanningManager as requireCatalogAdmin} from '../../utils/saba-internal-access.js'
import {solar,tehranToday,monthDates} from '../../../shared/saba-survey.mjs'
import {computeCommercialCapacity,capacityToPromise,validatePlanningContext,commercialDemandVersion,commercialPlanStatus,periodRows} from '../../../shared/saba-commercial-capacity.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const date=v=>typeof v==='string'&&solar(v)===v
const maxLines=1000
// PR118 rows are created in the same transaction as approval; no reads of
// public pending payloads, and never query the unindexed historical warehouse.
export async function confirmedOrders(db,shop,last){
 const {results}=await db.prepare("SELECT request_id,line_number,product_code,product_name,unit,quantity,due_date,urgent,kind FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=? ORDER BY due_date LIMIT 1001").bind(shop,last).all()
 if(!results||results.length>maxLines)fail(409,'سفارش‌های باز نیازمند بستن و تخصیص‌اند؛ برنامه ناقص نمایش داده نمی‌شود.')
 return results.map(r=>({id:r.request_id+':'+r.line_number,shop,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date,urgent:r.urgent===1,kind:r.kind,confirmed:true}))
}
function capacityProducts(context){if(!Array.isArray(context?.capacityProducts)||!Array.isArray(context?.recipes))return [];return context.capacityProducts.map(p=>({...p,name:context.recipes.find(r=>r.code===p.code&&r.unit===p.unit)?.name||p.code}))}
function parseState(row){if(!row)return {revision:0,context:null,assignments:[]};try{const assignments=JSON.parse(row.assignments),context=JSON.parse(row.context);if(!Array.isArray(assignments))throw Error();return {revision:row.revision,context,assignments}}catch{fail(503,'نسخه ذخیره‌شده برنامه قابل خواندن نیست.')}}
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 await requireCatalogAdmin(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 const q=getQuery(event),shop=q.workshop,month=q.month
 if(!['1','2'].includes(shop)||typeof month!=='string'||month.length!==7||!date(month+'/01'))fail(400,'ماه یا کارگاه نامعتبر.')
 const today=tehranToday(),days=monthDates(month+'/01'),last=days.at(-1),orders=await confirmedOrders(db,shop,last)
 const urgentTargets=await readUrgentMonth(db,shop,month)
 let row;try{row=await db.prepare('SELECT revision,context,assignments FROM saba_commercial_plan_state_v1 WHERE shop=? AND month=?').bind(shop,month).first()}catch{if(method==='POST')fail(503,'ساختار ذخیره نسخه هنوز آماده نیست.')}
 const saved=parseState(row)
 let context=saved.context
 if(method==='POST'){
  const body=await readBody(event)
  if(!body||JSON.stringify(body).length>500000||body.revision!==saved.revision||!['preview','save','promise','headroom'].includes(body.action))fail(409,'نسخه برنامه تغییر کرده یا درخواست نامعتبر است.')
  context=body.context??saved.context
  if(!validatePlanningContext(context,{shop,asOf:today}))fail(422,'موجودی آزاد به تفکیک انبار، فرمول، ظرفیت مشترک و تخصیص واقعی همان تاریخ باید تأیید شوند.')
  const bomRow=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first()
  let bom;try{bom=JSON.parse(bomRow?.payload||'null')}catch{}
  if(!selectedBomIsVerified(context,bom))fail(422,'فرمول انتخابی با فایل خصوصی معتبر تطبیق ندارد.')
  if(body.action==='headroom'){
   if(orders.length>150||context.recipes.length>300)return {promise:{unknown:true,reason:'scope-too-large-for-preview',remainingCapacity:null}}
   const selected=capacityProducts(context).find(p=>p.code===body.code&&p.unit===body.unit)
   if(!selected)return {promise:{unknown:true,reason:'candidate-route-or-stock-unknown',remainingCapacity:null}}
   const raw=await readPlannerGoods(db),saleable=new Set(raw.filter(g=>g.saleable===true||g.saleable===1).map(g=>String(g.code)))
   const exact=plannerCatalog(raw,sabaGoods,registrationSeed).find(g=>g.code===selected.code&&g.active&&g.kind==='محصول تولیدی'&&String(g.shop)===shop&&g.basis===selected.unit&&saleable.has(g.code))
   if(!exact)return {promise:{unknown:true,reason:'candidate-route-or-stock-unknown',remainingCapacity:null}}
   const candidate={id:'headroom-'+selected.code+'-'+selected.unit,code:selected.code,name:selected.name,shop,unit:selected.unit,quantity:1,dueDate:last,confirmed:false}
   return {promise:capacityToPromise({shop,month,asOf:today,orders,context,previousAssignments:saved.assignments,urgentTargets},candidate)}
  }
  if(body.action==='promise'){
   const candidate={...body.candidate,confirmed:false}
   if(!candidate?.dueDate?.startsWith(month+'/')||orders.some(o=>o.id===candidate.id))fail(400,'سفارش موردی معتبر نیست.')
   return {promise:capacityToPromise({shop,month,asOf:today,orders,context,previousAssignments:saved.assignments,urgentTargets},candidate)}
  }
  const plan=computeCommercialCapacity({shop,month,asOf:today,orders,context,previousAssignments:saved.assignments,urgentTargets,traceRequirements:true})
  if(body.action==='preview')return {shop,month,asOf:today,revision:saved.revision,planStatus:'proposal',plan,capacityProducts:capacityProducts(context)}
  if(!plan.ready||!plan.finishable||body.managerConfirmed!==true)fail(422,'برنامه نیازمند رفع کسری و تأیید مدیر است.')
  const assignments=JSON.stringify([...plan.frozen,...plan.assignments]),raw=JSON.stringify({...context,demandVersion:commercialDemandVersion(orders),urgentVersion:JSON.stringify(urgentTargets)}),now=Math.floor(Date.now()/1000)
  if(assignments.length>1000000)fail(422,'حجم برنامه بیش از حد مجاز است.')
  // Refuse to save if confirmed demand changed during preview. D1 batch is
  // atomic, guard exact row count by indexed scope; quantities never update.
  const conditional=saved.revision===0?db.prepare("INSERT INTO saba_commercial_plan_state_v1(shop,month,revision,revised_at,context,assignments) SELECT ?,?,1,?,?,? WHERE (SELECT COUNT(*) FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=?)=? ON CONFLICT(shop,month) DO NOTHING").bind(shop,month,now,raw,assignments,shop,last,orders.length):db.prepare("UPDATE saba_commercial_plan_state_v1 SET revision=revision+1,revised_at=?,context=?,assignments=? WHERE shop=? AND month=? AND revision=? AND (SELECT COUNT(*) FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=?)=?").bind(now,raw,assignments,shop,month,saved.revision,shop,last,orders.length)
  const result=await conditional.run();if(result?.meta?.changes!==1)fail(409,'سفارش یا برنامه تغییر کرده؛ دوباره بررسی کنید.')
  return {shop,month,asOf:today,revision:saved.revision+1,planStatus:'current',plan,capacityProducts:capacityProducts(context)}
 }
 // No write on GET, no inference from a stale or missing snapshot. Preserve
 // frozen history in the state; current plan is a proposal until saved again.
 if(context?.asOf!==today)context=null
 else if(context){try{const source=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first();if(!selectedBomIsVerified(context,JSON.parse(source?.payload||'null')))context=null}catch{context=null}}
 const plan=computeCommercialCapacity({shop,month,asOf:today,orders,context,previousAssignments:saved.assignments,urgentTargets,traceRequirements:true})
 const storefront=await storefrontMonthDemand(db,shop,month,plan.targets).catch(()=>({known:false,targets:[],combined:[],lines:[]}))
 // Current-month order-intake simulation only; end of month is a horizon, not
 // an agreed delivery date. Never persist pending requests or change confirmed plan.
 let proposedPeriods=null
 if(storefront.known&&!storefront.unmatched&&storefront.lines.length&&storefront.lines.length<=12&&orders.length<=150&&context?.recipes?.length<=300&&month===today.slice(0,7)&&plan.ready&&plan.finishable){
  const candidates=storefront.lines.map(l=>({...l,dueDate:last}))
  const preview=computeCommercialCapacity({shop,month,asOf:today,orders,context,previousAssignments:saved.assignments,urgentTargets,candidates,conservative:true})
  if(preview.finishable)proposedPeriods=periodRows(preview.assignments.filter(a=>a.purpose?.startsWith('store:')),month)
 }
 const manualTargets=await readEligibleManualProductionTargets(db,shop,month)
 const programTargets=mergeSpecialProgramTargets(manualTargets.rows,plan.targets,storefront,specialMonthTotals(urgentTargets),combineManualProgramTargets)
 const {lines,...reviewDemand}=storefront
 return {shop,month,asOf:today,revision:saved.revision,manualTargets,programTargets,storefront:{...reviewDemand,proposedPeriods},planStatus:saved.revision&&(!context||(saved.context?.urgentVersion??'[]')!==JSON.stringify(urgentTargets))?'stale':commercialPlanStatus(saved,orders,today),plan,capacityProducts:capacityProducts(context),frozen:saved.assignments.filter(r=>r.date<=today),stateAvailable:!!row}
})
