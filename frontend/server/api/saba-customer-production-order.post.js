import {readCatalog,publicCatalog} from '../utils/catalog-control'
import {normalizeCustomerOrder,attachCustomerProducts,customerOrderHash,customerOrderBuckets} from '../../shared/saba-customer-production-order.mjs'
import {tehranToday} from '../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 if(getMethod(event)!=='POST')fail(405,'درخواست نامعتبر.')
 if(getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ درخواست معتبر نیست.')
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست.')
 const declared=getRequestHeader(event,'content-length')
 if(declared&&(!/^\d+$/.test(declared)||Number(declared)>65536))fail(413,'درخواست بیش از حد بزرگ است.')
 const raw=await readRawBody(event,false);if(!raw||raw.length<2||raw.length>65536||declared&&Number(declared)!==raw.length)fail(413,'اندازه درخواست معتبر نیست.')
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'درخواست معتبر نیست.')}
 // Honeypot blocks simple form bots; real rate limiting is server-enforced.
 if(body?.website)fail(400,'درخواست معتبر نیست.')
 const today=tehranToday(),input=normalizeCustomerOrder(body,today,{allowPast:true})
 if(!input)fail(400,'نام، شماره تماس، موعد تحویل و تعداد محصولات را بررسی کنید.')
 const env=event.context.cloudflare?.env,db=env?.DB,secret=env?.SABA_CUSTOMER_ORDER_RATE_SECRET,ip=getRequestHeader(event,'cf-connecting-ip')
 if(!db||typeof secret!=='string'||secret.length<32||!ip)fail(503,'ثبت سفارش موقتاً در دسترس نیست.')
 const hash=await customerOrderHash(secret,JSON.stringify(input)),now=Math.floor(Date.now()/1000)
 try{
  const replay=async()=>{const p=await db.prepare("SELECT request_hash,status FROM saba_customer_order_requests_v1 WHERE request_id=?").bind(input.id).first();if(!p)return null;if(p.request_hash!==hash)fail(409,'شناسه درخواست با اطلاعات دیگری ثبت شده است.');return {ok:true,receipt:input.id,status:p.status}}
  const prior=await replay();if(prior)return prior
  if(input.deliveryDate<today)fail(400,'موعد تحویل نباید در گذشته باشد.')
  const buckets=await customerOrderBuckets(secret,ip,input.phone,now)
  if(!buckets)fail(503,'ثبت سفارش موقتاً در دسترس نیست.')
  const sql="INSERT INTO saba_customer_order_rate_v1(bucket,used,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET used=used+1 WHERE used<?"
  const counters=await db.batch(buckets.map(b=>db.prepare(sql).bind(b.key,b.expires,b.limit)))
  if(counters.some(r=>r?.meta?.changes!==1))fail(429,'تعداد درخواست‌ها بیش از حد مجاز است؛ بعداً تلاش کنید.')
  // Only after a valid, rate-limited request is the authoritative small public
  // catalog read. Never use internal goods/BOM data or a stale public cache to accept.
  const request=attachCustomerProducts(input,publicCatalog(await readCatalog(db)))
  if(!request)fail(400,'یک محصول در فهرست فروش فعال نیست؛ فهرست را تازه کنید.')
  const payload=JSON.stringify(request),result=await db.prepare("INSERT INTO saba_customer_order_requests_v1(request_id,request_hash,received,received_date,status,revision,payload) VALUES(?,?,?,?,'pending',1,?) ON CONFLICT(request_id) DO NOTHING").bind(input.id,hash,now,today,payload).run()
  if(result?.meta?.changes!==1){const again=await replay();if(again)return again;fail(503,'ثبت سفارش تأیید نشد؛ دوباره تلاش کنید.')}
  setResponseStatus(event,202);return {ok:true,receipt:input.id,status:'pending'}
 }catch(error){if(error?.statusCode)throw error;fail(503,'ثبت سفارش تأیید نشد؛ همین درخواست را دوباره امتحان کنید.')}
})
