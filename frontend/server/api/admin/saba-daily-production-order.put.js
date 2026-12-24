import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {dailyOrderWorking,normalizeDailyOrderLines,saveDailyOrder} from '../../utils/saba-daily-production-orders.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 if(getMethod(event)!=='PUT')throw createError({statusCode:405})
 const body=await readBody(event)
 if(!body||typeof body.date!=='string'||!['1','2'].includes(body.workshop)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>=1000000||JSON.stringify(body).length>100000)throw createError({statusCode:400,statusMessage:'درخواست سفارش نامعتبر است.'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const monthly=await savedProductionPlan(db,body.date.slice(0,7),body.workshop)
 if(!dailyOrderWorking(body.date,body.workshop,tehranToday(),monthly?.plan?.closed??[]))throw createError({statusCode:400,statusMessage:'برای روز تعطیل یا گذشته سفارش ثبت نمی‌شود.'})
 const {results}=await db.prepare(`SELECT g.code,g.name,g.group_name,g.unit,g.active,g.saleable,EXISTS(SELECT 1 FROM saba_sepidar_goods_snapshot s WHERE s.code=g.code) AS snapshot FROM goods_master g ORDER BY g.code`).all()
 if(!results?.length)throw createError({statusCode:503})
 let lines
 try{lines=normalizeDailyOrderLines(body.lines,body.workshop,plannerCatalog(results,sabaGoods,registrationSeed))}catch(e){throw createError({statusCode:400,statusMessage:e.message})}
 const order=await saveDailyOrder(db,body.date,body.workshop,body.expectedRevision,lines)
 if(!order)throw createError({statusCode:409,statusMessage:'سفارش تغییر کرده؛ دوباره بارگیری کنید.'})
 return {date:body.date,workshop:body.workshop,order}
})
