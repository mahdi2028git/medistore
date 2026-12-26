import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {readEligibleManualProductionTargets} from '../../utils/saba-product-targets.js'
import {observedDailyCapacity} from '../../utils/saba-observed-daily-capacity.js'
import {previousCapacityMonths} from '../../../shared/saba-observed-daily-capacity.mjs'
import {capacityDashboardRows,dashboardReceiptStage,recordedDashboardStages,recordedDashboardProducts} from '../../../shared/saba-dashboard-summary.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {officialCalendarKnown} from '../../../shared/saba-period.mjs'
const columns='event_id,workshop,receipt_date,source_as_of,product_code,product_name,center_code,final_equivalent,source_unit,display_unit,receipt_quantity'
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
  return {shop,receiptState:receiptState(table,truncated,observed.invalid||recorded.invalid),rows:capacityDashboardRows(observed.ranges,manual.rows,month,recorded.ranges),stages:recordedDashboardStages(recorded.ranges,month),products:recordedDashboardProducts(recorded.ranges,names,month),monthlyRanges:recorded.ranges,overallState:receiptState(table,allTruncated,overall.invalid),overallRanges:overall.ranges,availableMonths:allMonths}
 }))
 const monthly={rows:summaryOnly(recordedDashboardStages(data.flatMap(w=>w.monthlyRanges),month)),partial:data.some(w=>w.receiptState!=='available')}
 const overallRows=summaryOnly(recordedDashboardStages(data.flatMap(w=>w.overallRanges)))
 const overall={rows:overallRows,partial:data.some(w=>w.overallState!=='available'),workshops:data.map(w=>({shop:w.shop,receiptState:w.overallState,rows:summaryOnly(recordedDashboardStages(w.overallRanges))}))}
 const availableMonths=[...new Set([today.slice(0,7),month,...data.flatMap(w=>w.availableMonths)])].filter(m=>officialCalendarKnown(m.replace('/','-'))&&m<=today.slice(0,7)).sort().reverse()
 return {month,today,prior,admin:scope.admin,availableMonths,monthly,overall,workshops:data.map(({monthlyRanges,overallRanges,overallState,availableMonths,...w})=>w)}
})
