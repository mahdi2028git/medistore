import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {readManualProductionTargets} from '../../utils/saba-product-targets.js'
import {observedDailyCapacity} from '../../utils/saba-observed-daily-capacity.js'
import {previousCapacityMonths} from '../../../shared/saba-observed-daily-capacity.mjs'
import {capacityDashboardRows} from '../../../shared/saba-dashboard-summary.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {officialCalendarKnown} from '../../../shared/saba-period.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireSabaPlanningManager(event)
 if(getQuery(event).access==='1')return {manager:true,admin:scope.admin===true}
 const today=tehranToday(),month=getQuery(event).month??today.slice(0,7)
 if(typeof month!=='string'||!/^14\d{2}\/(0[1-9]|1[0-2])$/.test(month)||!officialCalendarKnown(month.replace('/','-'))||month>today.slice(0,7))throw createError({statusCode:400,statusMessage:'ماه معتبر لازم است'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503,statusMessage:'اطلاعات در دسترس نیست'})
 const prior=previousCapacityMonths(month),months=[...prior,month]
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_sepidar_daily_receipts'").first()
 const workshops=await Promise.all(scope.allowed.map(async shop=>{
  const manual=await readManualProductionTargets(db,shop,month)
  const receipts=table?(await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND receipt_date<=? AND final_equivalent=1 ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,prior[0]+'/01',month+'/31',today).all()).results:[]
  const truncated=receipts.length>5000
  const evidence=truncated?{ranges:[],invalid:false}:observedDailyCapacity(receipts,months,shop)
  return {shop,receiptState:!table?'missing':truncated?'truncated':evidence.invalid?'partial':'available',rows:capacityDashboardRows(evidence.ranges,manual.rows,month)}
 }))
 return {month,today,prior,admin:scope.admin,workshops}
})
