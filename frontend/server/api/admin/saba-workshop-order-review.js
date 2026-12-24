import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {solar} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 await requireCatalogAdmin(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 if(method==='GET'){
  const {shop,month}=getQuery(event)
  if(!['1','2'].includes(shop)||typeof month!=='string'||solar(month+'/01')!==month+'/01')fail(400,'ماه و کارگاه معتبر لازم است.')
  try{const {results}=await db.prepare("SELECT request_id,workshop,planned_date,status,revision,payload FROM saba_workshop_order_requests_v1 WHERE workshop=? AND planned_date>=? AND planned_date<=? ORDER BY planned_date,received LIMIT 100").bind(shop,month+'/01',month+'/31').all()
   return {shop,month,requests:results.map(r=>({id:r.request_id,date:r.planned_date,shop:r.workshop,status:r.status,revision:r.revision,order:JSON.parse(r.payload)}))}
  }catch(e){if(/no such table/i.test(String(e?.message)))return {shop,month,requests:[]};fail(503,'دریافت سفارش‌ها تأیید نشد.')}
 }
 const body=await readBody(event)
 if(typeof body?.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id)||!['approved','rejected'].includes(body.status)||!Number.isSafeInteger(body.revision)||body.revision<1||JSON.stringify(body).length>1024)fail(400,'درخواست بررسی نامعتبر است.')
 const result=await db.prepare("UPDATE saba_workshop_order_requests_v1 SET status=?,revision=revision+1 WHERE request_id=? AND status='pending' AND revision=?").bind(body.status,body.id,body.revision).run()
 if(result.meta?.changes!==1)fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 // Approval is review of workshop request only; never posts inventory or creates
 // confirmed commercial demand or automatically changes active production plan.
 return {ok:true,id:body.id,status:body.status,revision:body.revision+1}
})
