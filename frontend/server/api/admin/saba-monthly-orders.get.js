import {readEligibleManualProductionTargets,effectiveManualProductionTargets} from '../../utils/saba-product-targets.js'
import {requireSabaPlanningManager as requireCatalogAdmin} from '../../utils/saba-internal-access.js'
import {priorMonth,previousMonths,monthCalendar} from '../../../shared/saba-order-plan.mjs'
import {monthStart} from '../../../shared/saba-monthly.mjs'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'

// Private history aggregates, not customer orders or stock postings.
// The snapshot is populated only from real Sepidar production-order requested
// quantities, with exact fiscal period+order ID and final SKU/unit deduplication.
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 const q=getQuery(event),month=typeof q.month==='string'?q.month:'',workshop=q.workshop
 const start=monthStart(month),previous=priorMonth(month),months=previousMonths(month,3)
 if(!start||start.slice(0,7)!==month||!previous||!['1','2'].includes(workshop))throw createError({statusCode:400,statusMessage:'ماه و کارگاه معتبر لازم است.'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const {results:tables}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_production_order_history','saba_cutting_daily','saba_production_plan_settings','saba_production_receipt_history')").all()
 const names=new Set(tables.map(t=>t.name))
 let history=[],receiptHistory=[],actual=[],actualHistory=[],truncated=false
 const workdays=(m,from,until)=>{const cal=monthCalendar(m+'/01');return cal.known?cal.all.filter(d=>(!from||d>=from)&&(!until||d<=until)).length:0}
 const placeholders=months.map(()=>'?').join(',')
 if(names.has('saba_production_order_history')){
  const {results}=await db.prepare("SELECT month,product_code AS code,unit,ordered_quantity AS quantity,order_count AS orderCount,source_as_of AS asOf FROM saba_production_order_history WHERE month IN ("+placeholders+") AND workshop=? ORDER BY month DESC,product_code LIMIT 1001").bind(...months,workshop).all()
  truncated=results.length>1000;history=truncated?[]:results.filter(x=>months.includes(x.month)&&['عدد','ست'].includes(x.unit)&&Number.isFinite(x.quantity)&&x.quantity>=0&&Number.isSafeInteger(x.orderCount)&&x.orderCount>0).map(x=>({...x,workdays:workdays(x.month,null,x.asOf?.slice(0,7)===x.month?x.asOf:null)}))
 }
 if(names.has('saba_production_receipt_history')){
  const {results}=await db.prepare("SELECT month,product_code AS code,unit,receipt_quantity AS quantity,receipt_count AS receiptCount,receipt_days AS receiptDays,source_as_of AS asOf,coverage_start AS coverageStart,coverage_end AS coverageEnd FROM saba_production_receipt_history WHERE month IN ("+placeholders+") AND workshop=? ORDER BY month DESC,product_code LIMIT 1001").bind(...months,workshop).all()
  if(results.length>1000)truncated=true
  else receiptHistory=results.filter(x=>months.includes(x.month)&&['عدد','ست'].includes(x.unit)&&Number.isFinite(x.quantity)&&x.quantity>=0&&Number.isSafeInteger(x.receiptCount)&&x.receiptCount>0).map(x=>({...x,workdays:workdays(x.month,x.coverageStart,x.coverageEnd)}))
 }
 if(names.has('saba_cutting_daily')){
  const e=k=>"json_extract(payload,'$."+k+"')"
  const group=['day',e('productCode'),e('station'),e('recordType'),e('unit')]
  // Keep actual cut/assembly/packing rows separate. Only final packing approvals
  // are finished production; stage handoffs are not ready-to-sew set equivalents.
  const amount="CASE "+e('recordType')+" WHEN 'packing-approval' THEN "+e('approvedCount')+" WHEN 'packing-report' THEN "+e('packedQuantity')+" WHEN 'handoff' THEN "+e('deliveredCount')+" END"
  const sql="SELECT day AS date, "+e('productCode')+" AS code, MAX("+e('productName')+") AS name, "+e('station')+" AS station, "+e('recordType')+" AS recordType, "+e('unit')+" AS unit, SUM("+amount+") AS quantity FROM saba_cutting_daily WHERE "+e('workshop')+"=? AND substr(day,1,7)=? AND "+e('recordType')+" IN ('packing-approval','packing-report','handoff') GROUP BY "+group.join(',')+" ORDER BY day,code,station LIMIT 5001"
  const {results}=await db.prepare(sql).bind(workshop,month).all()
  if(results.length>5000)truncated=true
  else actual=results.filter(r=>Number.isSafeInteger(r.quantity)&&r.quantity>=0)
  const priorSql="SELECT day AS date, "+e('productCode')+" AS code, "+e('unit')+" AS unit, SUM("+e('approvedCount')+") AS quantity FROM saba_cutting_daily WHERE "+e('workshop')+"=? AND substr(day,1,7)=? AND "+e('recordType')+"='packing-approval' GROUP BY day,"+e('productCode')+","+e('unit')+" ORDER BY day,code LIMIT 5001"
  const observations=await db.prepare(priorSql).bind(workshop,previous).all()
  if(observations.results.length>5000)truncated=true
  else actualHistory=observations.results.filter(r=>Number.isSafeInteger(r.quantity)&&r.quantity>=0)
 }
 const savedPlan=names.has('saba_production_plan_settings')?await savedProductionPlan(db,month,workshop,true):null
 const manualTargets=await readEligibleManualProductionTargets(db,workshop,month)
 manualTargets.effective=await effectiveManualProductionTargets(db,workshop,month,manualTargets)
 return {month,workshop,manualTargets,historyMonth:previous,historyMonths:months,history,receiptHistory,actual,actualHistory,savedPlan,historyAvailable:history.length>0,actualAvailable:actual.length>0,truncated}
})
