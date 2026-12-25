import {requireSabaPlanningManager as requireCatalogAdmin} from '../../utils/saba-internal-access.js'
import {validPlanScope} from '../../../shared/saba-production-settings.mjs'
import {historicalWorkshopTimeline} from '../../utils/saba-production-history.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {unifiedProductionReports} from '../../utils/saba-unified-production-reports.js'
import {historicalCapacityRanges} from '../../utils/saba-observed-daily-capacity.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 const q=getQuery(event),month=q.month,workshop=q.workshop
 if(!validPlanScope(month,workshop))throw createError({statusCode:400,statusMessage:'ماه و کارگاه معتبر لازم است.'})
 const env=event.context.cloudflare?.env,db=env?.DB
 if(!db)throw createError({statusCode:503})
 const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_orders','saba_sepidar_daily_receipts','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()
 const names=new Set(results.map(r=>r.name))
 const [historical,received,observedCapacity]=await Promise.all([historicalWorkshopTimeline(db,names,month,workshop),receivedWorkshopReports(db,names,month,workshop),historicalCapacityRanges(db,names,month,workshop)])
 return {month,workshop,historical,received,observedCapacity,productionReports:unifiedProductionReports(historical,received,month,workshop),googleSyncEnabled:!!env.SABA_GOOGLE_SYNC_TOKEN}
})
