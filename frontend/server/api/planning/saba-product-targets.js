import {drapeGroupEvidence} from '../../../shared/saba-drape-priority.mjs'
import {previousCapacityMonths} from '../../../shared/saba-observed-daily-capacity.mjs'
import {unifiedProductionReports} from '../../utils/saba-unified-production-reports.js'
import {nextRecurringForecast,proposedCutBuffer,reconciledRollingEvents,outsideRecurringForecasts} from '../../../shared/saba-rolling-targets.mjs'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {readTargetDailyCapacity} from '../../utils/saba-workshop-capacity-summary.js'
import {observedDailyCapacity} from '../../utils/saba-observed-daily-capacity.js'
import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../../shared/saba-internal-access.mjs'
import {validPlanScope} from '../../../shared/saba-production-settings.mjs'
import {manualTargetCatalog,normalizeManualTargets,observedMonthlyTarget,partitionManualTargets,heldTargetRows,capacityPeerCodes,productCapacityEvidence,heldProgramCapacityCodes,heldProgramCapacityEvidence} from '../../../shared/saba-product-targets.mjs'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {readManualProductionTargets,saveManualProductionTargets,effectiveManualProductionTargets} from '../../utils/saba-product-targets.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event),scope=await requireInternalProduction(event),q=getQuery(event),shop=scopedWorkshop(scope,q.workshop),month=q.month
 if(!['GET','PUT'].includes(method))fail(405,'درخواست نامعتبر')
 if(!shop||!validPlanScope(month,shop))fail(400,'ماه یا کارگاه معتبر لازم است')
 if((method==='PUT'||q.catalog!==undefined||q.capacity!==undefined)&&!scope.manager)fail(403,'دسترسی مدیر تولید لازم است')
 if(method==='PUT'&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ نامعتبر است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست')
 if(method==='GET'&&q.capacity==='1'&&q.catalog===undefined)return {month,shop,dailyCapacity:await readTargetDailyCapacity(db,shop,month)}
 const stored=await readManualProductionTargets(db,shop,month)
 const closed=(await savedProductionPlan(db,month,shop))?.plan?.closed??[]
 if(method==='GET'&&q.catalog===undefined&&q.periodCapacity!=='1'&&!stored.rows.length)return {month,shop,...stored,closed,canManage:scope.manager,effective:[],heldTargets:[]}
 const raw=await readPlannerGoods(db)
 if(!raw?.length)fail(503,'فهرست کالا در دسترس نیست')
 const goods=plannerCatalog(raw,sabaGoods,registrationSeed)
 const {valid,held}=partitionManualTargets(stored.rows,goods,shop)
 const initial={month,shop,...stored,rows:valid,heldTargets:heldTargetRows(held),closed,canManage:scope.manager,...(scope.manager?{heldCount:held.length}:{})}
 if(method==='GET'&&q.catalog===undefined){
  const effective=await effectiveManualProductionTargets(db,shop,month,{...stored,rows:valid})
  if(q.periodCapacity!=='1')return {...initial,effective}
  // Scoped target SKUs + curated peers only, no unrelated catalog or customer information.
  const targetCatalog=manualTargetCatalog(goods,shop)
  const today=tehranToday(),nextMonthForecasts=[];let recurringOutsideTargets=[];
  try{const h=(await db.prepare('SELECT month,workshop,product_code,unit,ordered_quantity,source_as_of FROM saba_production_order_history WHERE workshop=? AND month<? ORDER BY month DESC LIMIT 1000').bind(shop,month).all()).results;for(const r of valid)nextMonthForecasts.push({code:r.code,unit:r.unit,...nextRecurringForecast({...r,manual:r.quantity},shop,month,today,h)});recurringOutsideTargets=outsideRecurringForecasts(targetCatalog,stored.rows,shop,month,today,h)}catch{for(const r of valid)nextMonthForecasts.push({code:r.code,unit:r.unit,...nextRecurringForecast({...r,manual:r.quantity},shop,month,today,[])})}
  const proposedBaseline=!stored.rows.length?recurringOutsideTargets.map(r=>({...r,month,provisional:true})):[],planRows=valid.length?valid:proposedBaseline
  const selected=targetCatalog.filter(g=>planRows.some(r=>r.code===g.code&&r.unit===g.basis))
  if(q.cutBuffer==='1'){
   if(shop!=='1')return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,cutBuffer:[]}
   try{const bom=await readOperatorBom(db);return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,cutBuffer:[...valid.map(r=>({code:r.code,unit:r.unit,...proposedCutBuffer(r,nextMonthForecasts.find(f=>f.code===r.code&&f.unit===r.unit),bom)})),...recurringOutsideTargets.map(r=>({code:r.code,unit:r.unit,...proposedCutBuffer(r,r,bom)}))]}}catch{return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,cutBuffer:[],cutBufferUnavailable:true}}
  }
  if(!planRows.length&&!held.length)return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,proposedBaseline,capacityEvidence:[],progressEvents:[]}
  const codes=[...new Set([...selected.flatMap(g=>[g.code,...capacityPeerCodes(g,shop)]),...held.flatMap(r=>heldProgramCapacityCodes(r,shop))])]
  if(!codes.length||codes.length>90)return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,capacityEvidence:[],capacityPartial:true,progressPartial:true}
  try{
   const receipts=(await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND receipt_date<=? AND final_equivalent=1 AND (product_code IN ("+codes.map(()=>'?').join(',')+")"+(shop==='1'&&stored.revision>0&&month===today.slice(0,7)?" OR product_code LIKE '304%'":"")+") ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,previousCapacityMonths(month)[0]+'/01',month+'/31',today,...codes).all()).results
   const capacity=receipts.length>5000?{truncated:true,ranges:[]}:observedDailyCapacity(receipts,[...new Set(receipts.map(r=>r.receipt_date.slice(0,7)))],shop)
   const drapeRows=shop==='1'&&!capacity.truncated?receipts.filter(r=>/^304\d{4}$/.test(String(r.product_code))):[],drapeRanges=observedDailyCapacity(drapeRows,[...new Set(drapeRows.map(r=>r.receipt_date.slice(0,7)))],shop),drapeEvidence=drapeRanges.invalid?null:drapeGroupEvidence(drapeRanges.ranges,month,today)
   const recorded=capacity.truncated||!held.length?{ranges:[]}:observedDailyCapacity(receipts,[...new Set(receipts.map(r=>r.receipt_date.slice(0,7)))],shop,{includeClosedDays:true})
   const current=receipts.length>5000?[]:receipts.filter(r=>r.receipt_date?.slice(0,7)===month&&r.receipt_date<=today&&solar(r.receipt_date)===r.receipt_date&&solar(r.source_as_of)===r.source_as_of&&r.source_as_of>=r.receipt_date&&String(r.workshop)===shop)
   let received={reports:[],truncated:false,invalid:false},progressPartial=capacity.truncated||capacity.invalid
   if(month<=today.slice(0,7))try{const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(r=>r.name));received=await receivedWorkshopReports(db,names,month,shop,today)}catch{progressPartial=true}
   const unified=unifiedProductionReports({receipts:current},received,month,shop)
   const reconciled=reconciledRollingEvents(unified.rows.filter(e=>planRows.some(r=>r.code===e.code&&r.unit===e.unit)),shop,month,today)
   const progressEvents=reconciled.events
   return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,proposedBaseline,drapeEvidence,progressEvents,progressPartial:progressPartial||unified.truncated||unified.invalid||reconciled.partial,heldCapacityEvidence:capacity.truncated?[]:held.map(r=>({code:r.code,unit:r.unit,...heldProgramCapacityEvidence(r,shop,month,today,capacity.ranges,recorded.ranges)})),capacityEvidence:capacity.truncated?[]:selected.map(g=>({code:g.code,unit:g.basis,...productCapacityEvidence(g,shop,month,today,capacity.ranges)})),capacityPartial:capacity.truncated||capacity.invalid}
  }catch{return {...initial,effective,nextMonthForecasts,recurringOutsideTargets,capacityEvidence:[],capacityPartial:true,progressPartial:true}}
 }
 if(method==='GET'){
  const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_commercial_demand_v1')").all(),names=new Set(results.map(r=>r.name))
  const receipts=names.has('saba_sepidar_daily_receipts')?(await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date<? AND receipt_date<=? AND final_equivalent=1 ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,month+'/01',tehranToday()).all()).results:[]
  const capacity=receipts.length>5000?{truncated:true,ranges:[]}:observedDailyCapacity(receipts,[...new Set(receipts.map(r=>r.receipt_date.slice(0,7)))],shop)
  const demand=names.has('saba_commercial_demand_v1')?(await db.prepare("SELECT product_code AS code,unit,SUM(quantity) AS quantity FROM saba_commercial_demand_v1 WHERE shop=? AND due_date>=? AND due_date<=? GROUP BY product_code,unit").bind(shop,month+'/01',month+'/31').all()).results:null
  const catalog=manualTargetCatalog(goods,shop).map(g=>({...g,capacity:g.eligible&&!capacity.truncated?observedMonthlyTarget(g,shop,month,tehranToday(),capacity.ranges):null,evidence:g.eligible&&!capacity.truncated?productCapacityEvidence(g,shop,month,tehranToday(),capacity.ranges):null,confirmedDemand:g.eligible&&demand!==null?(demand.find(r=>r.code===g.code&&r.unit===g.basis)?.quantity??0):null}))
  const dailyCapacity=await readTargetDailyCapacity(db,shop,month).catch(()=>({asOf:null,records:[],error:true}))
  return {...initial,catalog,dailyCapacity}
 }
 if(month<tehranToday().slice(0,7))fail(400,'هدف ماه گذشته فقط خواندنی است')
 const body=await readBody(event)
 if(!body||JSON.stringify(body).length>200000||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)fail(400,'نسخه یا حجم درخواست نامعتبر است')
 let rows;try{rows=normalizeManualTargets(body.rows,goods,month,shop)}catch(e){fail(400,e.message)}
 const saved=await saveManualProductionTargets(db,shop,month,body.expectedRevision,[...rows,...held])
 if(!saved)fail(409,'هدف‌ها تغییر کرده‌اند؛ نسخه جدید را بارگیری کنید')
 return {...initial,...saved,rows}
})
