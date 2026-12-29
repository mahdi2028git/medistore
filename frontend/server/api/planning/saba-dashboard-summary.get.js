import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {readEligibleManualProductionTargets} from '../../utils/saba-product-targets.js'
import {observedDailyCapacity} from '../../utils/saba-observed-daily-capacity.js'
import {previousCapacityMonths} from '../../../shared/saba-observed-daily-capacity.mjs'
import {capacityDashboardRows,dashboardReceiptStage,recordedDashboardStages,recordedDashboardProducts} from '../../../shared/saba-dashboard-summary.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {officialCalendarKnown} from '../../../shared/saba-period.mjs'
import {readRegisteredDashboardProducts} from '../../utils/saba-dashboard-production-union.js'
import {dashboardTrendSeries} from '../../../shared/saba-dashboard-trends.mjs'
const columns='event_id,workshop,order_id,order_number,fiscal_period,receipt_date,source_as_of,product_code,product_name,center_code,final_equivalent,source_unit,display_unit,receipt_quantity'
const summaryOnly=rows=>rows.map(({days,...r})=>r)
const receiptState=(table,truncated,invalid)=>!table?'missing':truncated?'truncated':invalid?'partial':'available'
export default defineEventHandler(async event=>{
 const scope=await requireSabaPlanningManager(event)
 if(getQuery(event).access==='1')return {manager:true,admin:scope.admin===true}
 const today=tehranToday(),month=getQuery(event).month??today.slice(0,7)
 if(typeof month!=='string'||!/^14\d{2}\/(0[1-9]|1[0-2])$/.test(month)||!officialCalendarKnown(month.replace('/','-'))||month>today.slice(0,7))throw createError({statusCode:400,statusMessage:'ماه معتبر لازم است'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503,statusMessage:'اطلاعات در دسترس نیست'})
 const prior=previousCapacityMonths(month),months=[...prior,month]
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_sepidar_daily_receipts'").first()
 const audit=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_operator_report_review_audit'").first()
 const inbox=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_daily_inbox'").first()
 const data=await Promise.all(scope.allowed.map(async shop=>{
  const manual=await readEligibleManualProductionTargets(db,shop,month)
  const all=table?(await db.prepare("SELECT "+columns+" FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date<=? ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,today).all()).results:[]
  const allTruncated=all.length>5000
  const window=allTruncated?(await db.prepare("SELECT "+columns+" FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND receipt_date<=? ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,prior[0]+'/01',month+'/31',today).all()).results:all.filter(r=>r.receipt_date>=prior[0]+'/01'&&r.receipt_date<=month+'/31')
  const truncated=window.length>5000
  const allMonths=[...new Set(all.map(r=>String(r.receipt_date).slice(0,7)))].sort()
  const observed=truncated?{ranges:[],invalid:false}:observedDailyCapacity(window,months,shop,{classifyStage:dashboardReceiptStage})
  const recorded=truncated?{ranges:[],invalid:false}:observedDailyCapacity(window,months,shop,{classifyStage:dashboardReceiptStage,includeClosedDays:true})
  const overall=allTruncated?{ranges:[],invalid:false}:observedDailyCapacity(all,allMonths,shop,{classifyStage:dashboardReceiptStage,includeClosedDays:true})
  const names=new Map(window.filter(r=>typeof r.product_name==='string'&&r.product_name.trim()).map(r=>[String(r.product_code),r.product_name.trim().slice(0,200)]))
  const trendNames=new Map((allTruncated?window:all).filter(r=>typeof r.product_name==='string'&&r.product_name.trim()).map(r=>[String(r.product_code),r.product_name.trim().slice(0,200)]))
  // Only an approved report matching its immutable approval audit is evidence of a reported interruption.
  const outageRows=audit&&inbox?(await db.prepare("SELECT json_extract(i.payload,'$.date') date,json_extract(i.payload,'$.power') minutes FROM saba_daily_inbox i JOIN saba_operator_report_review_audit a ON a.request_id=i.request_id AND a.original_payload=i.payload WHERE i.status='approved' AND a.decision='approved' AND a.reviewed>0 AND (a.reviewer_kind='catalog-admin' OR a.reviewer_kind GLOB 'planning-manager-[0-9]*') AND json_valid(i.payload) AND json_extract(i.payload,'$.version')='internal-report-v1' AND CAST(json_extract(i.payload,'$.shop') AS TEXT)=? AND json_extract(i.payload,'$.date')<=? LIMIT 5001").bind(shop,today).all()).results:[]
  const outagePartial=outageRows.length>5000
  let union=null;try{union=await readRegisteredDashboardProducts(db,scope,shop,today,month,all,allTruncated)}catch{}
  const trend=dashboardTrendSeries(union?.ranges??(allTruncated?recorded.ranges:overall.ranges),union?.names??trendNames,month,today,outagePartial?[]:outageRows)
  return {shop,trend,outagePartial,trendPartial:union?union.partial:allTruncated||overall.invalid||recorded.invalid,receiptState:receiptState(table,truncated,observed.invalid||recorded.invalid),rows:capacityDashboardRows(observed.ranges,manual.rows,month,recorded.ranges),stages:recordedDashboardStages(recorded.ranges,month),products:union?.monthly??recordedDashboardProducts(recorded.ranges,names,month),productionUnion:!!union,productionPartial:union?.partial??true,productionFirst:union?.first??null,productionLast:union?.last??null,monthlyRanges:recorded.ranges,overallState:receiptState(table,allTruncated,overall.invalid),overallRanges:overall.ranges,overallProducts:union?.overall??recordedDashboardProducts(overall.ranges,trendNames,null),availableMonths:[...new Set([...allMonths,...(union?.months??[])])]}
 }))
 const monthly={rows:summaryOnly(recordedDashboardStages(data.flatMap(w=>w.monthlyRanges),month)),partial:data.some(w=>w.receiptState!=='available')}
 const overallRows=summaryOnly(recordedDashboardStages(data.flatMap(w=>w.overallRanges)))
 const overall={rows:overallRows,first:data.map(w=>w.productionFirst).filter(Boolean).sort()[0]??null,last:data.map(w=>w.productionLast).filter(Boolean).sort().at(-1)??null,productionPartial:data.some(w=>w.productionPartial),partial:data.some(w=>w.overallState!=='available'),workshops:data.map(w=>({shop:w.shop,receiptState:w.overallState,rows:summaryOnly(recordedDashboardStages(w.overallRanges)),products:w.overallProducts}))}
 const availableMonths=[...new Set([today.slice(0,7),month,...data.flatMap(w=>w.availableMonths)])].filter(m=>officialCalendarKnown(m.replace('/','-'))&&m<=today.slice(0,7)).sort().reverse()
 return {month,today,prior,admin:scope.admin,availableMonths,monthly,overall,workshops:data.map(({monthlyRanges,overallRanges,overallProducts,overallState,availableMonths,...w})=>w)}
})
