import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {normalizeProductionPlan,validPlanScope} from '../../../shared/saba-production-settings.mjs'
import {saveProductionPlan} from '../../utils/saba-production-settings.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 if(getMethod(event)!=='PUT')throw createError({statusCode:405})
 const body=await readBody(event)
 if(!body||!validPlanScope(body.month,body.workshop)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>=1000000||!body.plan)throw createError({statusCode:400,statusMessage:'درخواست برنامه نامعتبر است.'})
 if(JSON.stringify(body).length>300000)throw createError({statusCode:413})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const {results}=await db.prepare(`SELECT g.code,g.name,g.group_name,g.unit,g.active,g.saleable,EXISTS(SELECT 1 FROM saba_sepidar_goods_snapshot s WHERE s.code=g.code) AS snapshot FROM goods_master g ORDER BY g.code`).all()
 if(!results?.length)throw createError({statusCode:503})
 let plan
 try{plan=normalizeProductionPlan(body.plan,body.month,body.workshop,plannerCatalog(results,sabaGoods,registrationSeed))}catch(e){throw createError({statusCode:400,statusMessage:e.message})}
 const saved=await saveProductionPlan(db,body.month,body.workshop,body.expectedRevision,plan)
 if(!saved)throw createError({statusCode:409,statusMessage:'نسخه برنامه تغییر کرده است. ابتدا داده‌ها را دوباره بارگیری کنید.'})
 return {month:body.month,workshop:body.workshop,savedPlan:saved}
})
