import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog,publicCatalog} from '../../utils/catalog-control'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog,productionCodeForCatalogId} from '../../saba/planner-catalog.mjs'
import {commercialDemandLines} from '../../../shared/saba-customer-production-order.mjs'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const keyPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 await requireCatalogAdmin(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 if(method==='GET'){
  const q=getQuery(event),status=q.status??'pending'
  if(!['pending','approved','rejected'].includes(status))fail(400,'وضعیت نامعتبر.')
  const before=Number(q.before??Number.MAX_SAFE_INTEGER)
  if(!Number.isSafeInteger(before)||before<=0)fail(400,'صفحه نامعتبر.')
  const {results}=await db.prepare("SELECT request_id,received,received_date,status,revision,payload FROM saba_customer_order_requests_v1 WHERE status=? AND received<=? ORDER BY received DESC,request_id LIMIT 100").bind(status,before).all()
  return {requests:results.map(r=>({id:r.request_id,received:r.received,receivedDate:r.received_date,status:r.status,revision:r.revision,request:JSON.parse(r.payload)}))}
 }
 const body=await readBody(event)
 if(typeof body?.id!=='string'||!keyPattern.test(body.id)||!['approved','rejected'].includes(body.status)||!Number.isSafeInteger(body.revision)||body.revision<1||JSON.stringify(body).length>2048)fail(400,'درخواست بررسی نامعتبر است.')
 const r=await db.prepare("SELECT request_id,status,revision,payload FROM saba_customer_order_requests_v1 WHERE request_id=?").bind(body.id).first()
 if(!r||r.status!=='pending'||r.revision!==body.revision)fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 const now=Math.floor(Date.now()/1000)
 if(body.status==='rejected'){
  const changed=await db.prepare("UPDATE saba_customer_order_requests_v1 SET status='rejected',revision=revision+1 WHERE request_id=? AND status='pending' AND revision=?").bind(body.id,body.revision).run()
  if(changed.meta?.changes!==1)fail(409,'سفارش قبلاً تغییر کرده.')
  return {ok:true,id:body.id,status:'rejected',revision:body.revision+1}
 }
 const today=tehranToday(),due=typeof body.confirmedDueDate==='string'?solar(body.confirmedDueDate):null
 if(!due||due<today||typeof body.urgent!=='boolean')fail(400,'موعد مورد تأیید بازرگانی لازم است.')
 const request=JSON.parse(r.payload),[rawGoods,rawCatalog]=await Promise.all([readPlannerGoods(db),readCatalog(db)])
 const production=plannerCatalog(rawGoods,sabaGoods,registrationSeed),catalog=new Map(publicCatalog(rawCatalog).filter(p=>p.orderable===true).map(p=>[p.id,p])),mapping=new Map()
 for(const l of request.lines){const p=catalog.get(l.productId),code=productionCodeForCatalogId(l.productId),g=production.find(g=>g.code===code&&g.active&&g.shop&&g.kind==='محصول تولیدی');if(p&&g)mapping.set(l.productId,{...g,publicUnit:p.unit,publicName:p.name})}
 const lines=commercialDemandLines(request,mapping,due,today,body.urgent)
 if(!lines)fail(409,'محصول یا مشخصات سفارشی نیازمند تطبیق با کالای تولیدی است؛ درخواست همچنان در انتظار بررسی است.')
 const queries=lines.map(l=>db.prepare("INSERT INTO saba_commercial_demand_v1(request_id,line_number,shop,product_code,product_name,unit,quantity,due_date,urgent,kind,confirmed_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM saba_customer_order_requests_v1 WHERE request_id=? AND status='pending' AND revision=?)").bind(body.id,l.line,l.shop,l.code,l.name,l.unit,l.quantity,l.dueDate,l.urgent?1:0,l.kind,now,body.id,body.revision))
 queries.push(db.prepare("UPDATE saba_customer_order_requests_v1 SET status='approved',revision=revision+1 WHERE request_id=? AND status='pending' AND revision=?").bind(body.id,body.revision))
 let result;try{result=await db.batch(queries)}catch{fail(409,'تأیید سفارش و ثبت تقاضای بازرگانی انجام نشد؛ دوباره بررسی کنید.')}
 if(result.some(x=>x.meta?.changes!==1))fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 // Commercial demand only: no inventory, payment, promise of shipment, actual
 // production, or active plan mutation. Manager revision is a later workflow.
 return {ok:true,id:body.id,status:'approved',revision:body.revision+1,confirmedDueDate:due,commercialLines:lines.length}
})
