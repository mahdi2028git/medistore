import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {dailyOrderScope,dailyOrderWorking,savedDailyOrder} from '../../utils/saba-daily-production-orders.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {tehranToday} from '../../../shared/saba-survey.mjs'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 const {date,workshop}=getQuery(event)
 if(!dailyOrderScope(date,workshop))throw createError({statusCode:400,statusMessage:'تاریخ و کارگاه معتبر لازم است.'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const monthly=await savedProductionPlan(db,date.slice(0,7),workshop)
 return {date,workshop,editable:dailyOrderWorking(date,workshop,tehranToday(),monthly?.plan?.closed??[]),order:await savedDailyOrder(db,date,workshop)}
})
