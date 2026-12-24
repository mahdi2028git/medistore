import {identity} from '../../utils/planning-team.js'
import {currentImedAdmin} from '../../utils/imed-integration.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {stationAccess} from '../../../shared/saba-cutting.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {orderWorking,orderCapabilityWorkshop,orderCatalog,parseWorkshopOrder} from '../../../shared/saba-workshop-order.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const schema="CREATE TABLE IF NOT EXISTS saba_workshop_order_requests_v1 (request_id TEXT PRIMARY KEY, workshop TEXT NOT NULL, planned_date TEXT NOT NULL, received INTEGER NOT NULL, submitter_scope TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')), revision INTEGER NOT NULL DEFAULT 1, payload TEXT NOT NULL)"
const idx="CREATE INDEX IF NOT EXISTS saba_workshop_order_requests_scope ON saba_workshop_order_requests_v1(submitter_scope,received)"
const monthIdx="CREATE INDEX IF NOT EXISTS saba_workshop_order_requests_workshop ON saba_workshop_order_requests_v1(workshop,planned_date)"
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 if(method==='POST'&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ درخواست معتبر نیست.')
 const env=event.context.cloudflare?.env,db=env?.DB,query=getQuery(event),shop=query.shop,date=query.date
 if(!['1','2'].includes(shop)||typeof date!=='string')fail(400,'کارگاه و تاریخ معتبر لازم است.')
 const key=getRequestHeader(event,'x-saba-order-key'),keyShop=getRequestHeader(event,'x-saba-workshop')
 let scope,actorId=null,source
 if(key||keyShop){if(await orderCapabilityWorkshop(keyShop,key,env)!==shop)fail(403,'لینک اختصاصی کارگاه معتبر نیست.');scope='order-link-'+shop;source='workshop-link'}
 else if(await currentImedAdmin(event)){scope='admin-'+shop;source='admin'}
 else{
  const actor=await identity(event,method==='POST');if(!actor.user?.id||!actor.db)fail(403,'دسترسی ثبت سفارش کارگاه لازم است.')
  actorId=actor.user.id
  const role=(await actor.db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(actorId).first())?.role
  const affiliation=(await actor.db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(actorId).first())?.affiliation
  if(!stationAccess(actor,role,affiliation).allowed.includes(shop))fail(403,'کارگاه برای این حساب مجاز نیست.')
  scope='order-account-'+actorId;source='account'
 }
 if(!db)fail(503,'ثبت سفارش موقتاً در دسترس نیست.')
 const today=tehranToday()
 // Validate date before touching scoped monthly plan data.
 if(!orderWorking(date,shop,today))fail(409,'سفارش فقط برای روز کاری جاری یا آینده ثبت می‌شود.')
 const saved=await savedProductionPlan(db,date.slice(0,7),shop),closed=saved?.plan?.closed??[]
 if(!orderWorking(date,shop,today,closed))fail(409,'این روز کاری نیست.')
 const goods=await readPlannerGoods(db)
 if(!goods?.length)fail(503,'فهرست محصولات موقتاً در دسترس نیست.')
 const products=orderCatalog(plannerCatalog(goods,sabaGoods,registrationSeed),shop)
 if(!products.length)fail(503,'فهرست محصول کارگاه آماده نیست.')
 if(method==='GET')return {shop,date,products}
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست.')
 const declared=getRequestHeader(event,'content-length')
 if(declared&&(!/^\d+$/.test(declared)||Number(declared)>40960))fail(413,'درخواست بیش از حد بزرگ است.')
 const raw=await readRawBody(event,false);if(!raw||raw.length<2||raw.length>40960||declared&&Number(declared)!==raw.length)fail(413,'اندازه درخواست معتبر نیست.')
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'درخواست معتبر نیست.')}
 if(body?.date!==date)fail(400,'تاریخ درخواست با فرم یکسان نیست.')
 const order=parseWorkshopOrder(body,{shop,today,closed,catalog:products})
 if(!order)fail(400,'محصول، مقدار و موعد سفارش را بررسی کنید.')
 const {id,...rest}=order,payload=JSON.stringify({...rest,source})
 try{
  await db.prepare(schema).run();await db.prepare(idx).run();await db.prepare(monthIdx).run()
  let prior=await db.prepare('SELECT status,submitter_scope,payload FROM saba_workshop_order_requests_v1 WHERE request_id=?').bind(id).first()
  if(prior){if(prior.submitter_scope!==scope||prior.payload!==payload)fail(409,'شناسه سفارش قبلاً استفاده شده است.');return {ok:true,receipt:id,status:prior.status}}
  const now=Math.floor(Date.now()/1000),gate="EXISTS(SELECT 1 FROM planning_team_members WHERE user_id=? AND state='active') AND (EXISTS(SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='planning_manager') OR EXISTS(SELECT 1 FROM planning_daily_profiles WHERE user_id=? AND affiliation=?))"
  const sql="INSERT INTO saba_workshop_order_requests_v1(request_id,workshop,planned_date,received,submitter_scope,status,revision,payload) SELECT ?,?,?,?,?,'pending',1,? WHERE "+(source==='account'?gate:'1=1')+" AND (SELECT count(*) FROM saba_workshop_order_requests_v1 WHERE submitter_scope=? AND received>?)<30 ON CONFLICT(request_id) DO NOTHING"
  const args=source==='account'?[actorId,actorId,actorId,'workshop'+shop]:[]
  const result=await db.prepare(sql).bind(id,shop,date,now,scope,payload,...args,scope,now-86400).run()
  if(result?.meta?.changes!==1){prior=await db.prepare('SELECT status,submitter_scope,payload FROM saba_workshop_order_requests_v1 WHERE request_id=?').bind(id).first();if(prior?.submitter_scope===scope&&prior.payload===payload)return {ok:true,receipt:id,status:prior.status};fail(409,'درخواست ثبت نشد؛ دسترسی یا سقف ثبت را بررسی کنید.')}
  setResponseStatus(event,202);return {ok:true,receipt:id,status:'pending'}
 }catch(error){if(error?.statusCode===409)throw error;fail(503,'ذخیره سفارش تأیید نشد؛ همین سفارش را دوباره امتحان کنید.')}
})
