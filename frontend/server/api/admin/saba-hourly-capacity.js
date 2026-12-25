import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {hourlyScope} from '../../../shared/saba-hourly-capacity.mjs'
import {readHourlyEvidence,saveHourlyObservation,saveHourlyScenario,readNormalDay,saveNormalDay} from '../../utils/saba-hourly-capacity.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event)
 if(!['GET','POST'].includes(method))throw createError({statusCode:405})
 await requireCatalogAdmin(event,method==='POST')
 const {workshop:shop,month,code,unit,stage}=getQuery(event),scope={shop,month,code,unit,stage}
 if(!hourlyScope(shop,month,code,unit,stage))throw createError({statusCode:400,statusMessage:'کارگاه، ماه، کد، واحد و مرحله معتبر لازم است.'})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 if(method==='POST'){
  const body=await readBody(event)
  if(!body||JSON.stringify(body).length>4096)throw createError({statusCode:400})
  const ok=body.action==='observation'?await saveHourlyObservation(db,scope,body):body.action==='scenario'?await saveHourlyScenario(db,scope,body):body.action==='normal-day'?await saveNormalDay(db,shop,body):false
  if(!ok)throw createError({statusCode:422,statusMessage:'اطلاعات یا تأیید مدیر معتبر نیست. مقدار رسید و منبع زمان را بررسی کنید.'})
 }
 const evidence=await readHourlyEvidence(db,scope)
 let scenario=null
 try{const row=await db.prepare("SELECT scenario,source,updated_at FROM saba_hourly_scenario_v1 WHERE shop=? AND code=? AND unit=?").bind(shop,code,unit).first();if(row)scenario={...JSON.parse(row.scenario),source:row.source,updatedAt:row.updated_at}}catch{}
 const normalDay=await readNormalDay(db,shop)
 return {scope,evidence,scenario,normalDay}
})
