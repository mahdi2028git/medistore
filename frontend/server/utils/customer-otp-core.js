import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'

export const OTP_TTL=300
export const OTP_COOLDOWN=60
export const OTP_ATTEMPTS=5
export const SMS_EMAIL_SUFFIX='@sms.meditoos.invalid'
const DIGITS='۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
const normalizeDigits=s=>s.replace(/[۰-۹٠-٩]/g,c=>String(DIGITS.indexOf(c)%10))
export function mobileNumber(input){
 if(typeof input!=='string'||input.length>40)return ''
 const s=normalizeDigits(input.trim()).replace(/[\s()-]/g,'').replace(/^(?:\+98|0098|98)(?=9\d{9}$)/,'0').replace(/^9\d{9}$/,'0$&')
 return /^09\d{9}$/.test(s)?s:''
}
export function normalizedCode(input){
 if(typeof input!=='string'||input.length>12)return ''
 const s=normalizeDigits(input.trim())
 return /^[0-9]{6}$/.test(s)?s:''
}
export function smsConfig(env){
 if(env?.MEDITOOS_SMS_ENABLED!=='1')return null
 const id=String(env.SMSIR_TEMPLATE_ID||'')
 const name=String(env.SMSIR_CODE_PARAMETER||'')
 const key=env.SMSIR_API_KEY,pepper=env.SMSIR_OTP_PEPPER
 if(!/^[1-9]\d{0,14}$/.test(id)||!/^[a-zA-Z0-9_]{1,40}$/.test(name)||typeof key!=='string'||key.length<20||typeof pepper!=='string'||!/^[a-f0-9]{64}$/i.test(pepper))return null
 const rawPilot=env.MEDITOOS_SMS_PILOT_MOBILE
 const pilotMobile=rawPilot===undefined?null:mobileNumber(rawPilot)
 if(rawPilot!==undefined&&!pilotMobile)return null
 return {templateId:Number(id),name,key,pepper,pilotMobile,resetEnabled:env.MEDITOOS_SMS_RESET_ENABLED==='1'}
}
function hmac(pepper,values){return createHmac('sha256',Buffer.from(pepper,'hex')).update(JSON.stringify(values)).digest('hex')}
const otpDigest=(pepper,id,mobile,purpose,userId,code)=>hmac(pepper,['otp-v1',id,mobile,purpose,userId,code])
function sameDigest(a,b){return typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))}
export class SmsFlowError extends Error{constructor(statusCode,message){super(message);this.statusCode=statusCode}}
const fail=(code,message)=>{throw new SmsFlowError(code,message)}
const diagnosticStatuses=new Set(['network_timeout','network_failure','network_dns','network_tls','network_connection_lost','network_connection_refused','network_policy','provider_redirect_same_origin','provider_redirect_cross_origin','provider_redirect_unknown','provider_authorization','provider_throttled','provider_unavailable','provider_request_rejected','provider_invalid_json','provider_rejected','provider_missing_receipt','accepted'])
const safeStatus=n=>Number.isSafeInteger(n)&&n>=0&&n<=999?n:0
const safeDiagnostic=(category,http=0,provider=0)=>({category:diagnosticStatuses.has(category)?category:'network_failure',httpStatus:safeStatus(http),providerStatus:safeStatus(provider)})
// Match only predefined categories. Raw provider/network exception objects are never logged or returned.
function networkCategory(e){
 if(e?.name==='TimeoutError'||e?.name==='AbortError')return 'network_timeout'
 const details=[e?.code,e?.message,e?.cause?.code,e?.cause?.message].filter(x=>typeof x==='string').join(' ').slice(0,1500)
 if(/\b(?:ENOTFOUND|EAI_AGAIN|ENODATA)\b|dns|name resolution|getaddrinfo|host not found/i.test(details))return 'network_dns'
 if(/certificate|\bTLS\b|\bSSL\b|handshake|ERR_(?:TLS|SSL)|CERT_/i.test(details))return 'network_tls'
 if(/ECONNREFUSED|connection refused/i.test(details))return 'network_connection_refused'
 if(/ECONNRESET|EHOSTUNREACH|connection (?:reset|lost|closed)|socket (?:hang up|closed|disconnected)/i.test(details))return 'network_connection_lost'
 if(/blocked|not permitted|prohibited|access denied/i.test(details))return 'network_policy'
 if(/ETIMEDOUT|timed?\s*out|timeout/i.test(details))return 'network_timeout'
 return 'network_failure'
}
async function smsIrRequest(config,url,options,request,diagnosticOnly=false){
 let response
 try{response=await request(url,{...options,redirect:options.method==='GET'||diagnosticOnly?'manual':'error',signal:AbortSignal.timeout(7000),headers:{'Content-Type':'application/json','Accept':'application/json','X-API-KEY':config.key}})}
 catch(e){return {diagnostic:safeDiagnostic(networkCategory(e))}}
 const status=safeStatus(response.status)
 if(status>=300&&status<400){let category='provider_redirect_unknown';try{const location=response.headers?.get?.('location');if(location)category=new URL(location,url).origin===new URL(url).origin?'provider_redirect_same_origin':'provider_redirect_cross_origin'}catch{}return {diagnostic:safeDiagnostic(category,status)}}
 let result;try{const length=response.headers?.get?.('content-length');if(length&&Number(length)>8192)throw Error();result=await response.json()}catch{}
 const provider=safeStatus(result?.status)
 if(!response.ok)return {diagnostic:safeDiagnostic(status===401||status===403?'provider_authorization':status===429?'provider_throttled':status>=500?'provider_unavailable':'provider_request_rejected',status,provider)}
 if(!result||!Number.isSafeInteger(result.status))return {diagnostic:safeDiagnostic('provider_invalid_json',status,provider)}
 if(result.status!==1)return {diagnostic:safeDiagnostic('provider_rejected',status,provider)}
 return {diagnostic:safeDiagnostic('accepted',status,provider),data:result.data}
}
export async function smsIrSend(config,phone,code,request=fetch,diagnosticOnly=false){
 const r=await smsIrRequest(config,'https://api.sms.ir/v1/send/verify',{method:'POST',body:JSON.stringify({mobile:phone.slice(1),templateId:config.templateId,parameters:[{name:config.name,value:code}]})},request,diagnosticOnly)
 let diagnostic=r.diagnostic
 if(diagnostic.category==='accepted'&&!(Number.isSafeInteger(r.data?.messageId)&&r.data.messageId>0))diagnostic=safeDiagnostic('provider_missing_receipt',diagnostic.httpStatus,diagnostic.providerStatus)
 if(diagnostic.category!=='accepted'){
  const e=new SmsFlowError(503,'ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید.')
  e.deliveryDiagnostic=diagnostic;throw e
 }
 return diagnostic
}
export async function smsIrCreditProbe(config,request=fetch){
 const r=await smsIrRequest(config,'https://api.sms.ir/v1/credit',{method:'GET'},request)
 const credit=typeof r.data==='number'&&Number.isFinite(r.data)&&r.data>=0?(r.data>0?'positive':'empty'):'unknown'
 return {...r.diagnostic,credit}
}
// Operator-armed one-time diagnostic, never accepts a caller-provided probe id.
export async function runArmedSmsCreditProbe({db,config,probeId,request=fetch,time}){
 if(!db||!config||typeof probeId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(probeId))return
 const now=time??Math.floor(Date.now()/1000)
 try{
  const claim=await db.prepare("INSERT INTO sms_credit_probes(probe_id,created_at,category,credit) VALUES(?,?,'pending','unknown') ON CONFLICT(probe_id) DO NOTHING RETURNING probe_id").bind(probeId,now).first()
  if(!claim)return
  const result=await smsIrCreditProbe(config,request)
  await db.prepare('UPDATE sms_credit_probes SET completed_at=?,category=?,http_status=?,provider_status=?,credit=? WHERE probe_id=?').bind(time??Math.floor(Date.now()/1000),result.category,result.httpStatus,result.providerStatus,result.credit,probeId).run()
  console.warn('customer_sms_credit_probe',result.category,result.httpStatus,result.providerStatus,result.credit)
 }catch{}
}
// Operator-armed one-shot send, deliberately no account, challenge, or session.
export async function runArmedSmsSendProbe({db,config,probeId,testMobile,request=fetch,time}){
 const mobile=mobileNumber(testMobile)
 if(!db||!config||!mobile||(config.pilotMobile&&config.pilotMobile!==mobile)||typeof probeId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(probeId))return
 const now=time??Math.floor(Date.now()/1000)
 try{
  const claim=await db.prepare("INSERT INTO sms_send_probes(probe_id,created_at,category) VALUES(?,?,'pending') ON CONFLICT(probe_id) DO NOTHING RETURNING probe_id").bind(probeId,now).first()
  if(!claim)return
  let result
  try{result=await smsIrSend(config,mobile,String(randomInt(1000000)).padStart(6,'0'),request,true)}
  catch(e){const d=e?.deliveryDiagnostic;result=safeDiagnostic(d?.category,d?.httpStatus,d?.providerStatus)}
  await db.prepare('UPDATE sms_send_probes SET completed_at=?,category=?,http_status=?,provider_status=? WHERE probe_id=?').bind(time??Math.floor(Date.now()/1000),result.category,result.httpStatus,result.providerStatus,probeId).run()
  console.warn('customer_sms_send_probe',result.category,result.httpStatus,result.providerStatus)
 }catch{}
}
async function recordSmsFailure(db,now,error){
 const d=error?.deliveryDiagnostic
 if(!d)return
 const safe=safeDiagnostic(d.category,d.httpStatus,d.providerStatus)
 // Only fixed numeric status codes and category. No phone, OTP, request id, key, response text or raw error.
 console.warn('customer_sms_delivery_failed',safe.category,safe.httpStatus,safe.providerStatus)
 try{
  await db.prepare('INSERT INTO sms_delivery_diagnostics(hour,category,http_status,provider_status,hits) VALUES(?,?,?,?,1) ON CONFLICT(hour,category,http_status,provider_status) DO UPDATE SET hits=hits+1').bind(Math.floor(now/3600),safe.category,safe.httpStatus,safe.providerStatus).run()
  await db.prepare('DELETE FROM sms_delivery_diagnostics WHERE hour<?').bind(Math.floor(now/3600)-168).run()
 }catch{}
}

export async function startChallenge({db,config,mobile,purpose='auth',userId=null,ip='',time,send=smsIrSend,waitUntil}){
 const now=time??Math.floor(Date.now()/1000)
 if(config.pilotMobile&&mobile!==config.pilotMobile)fail(403,'ارسال پیامک برای این شماره فعال نیست.')
 if(!mobile||!['auth','link','reset'].includes(purpose)||(purpose==='reset'&&!config.resetEnabled)||(purpose==='link'&&!Number.isSafeInteger(userId))||(purpose!=='link'&&userId!==null))fail(400,'شماره یا نوع درخواست معتبر نیست.')
 const reset=purpose==='reset',table=reset?'sms_reset_challenges':'sms_challenges'
 const target=reset?await db.prepare("SELECT u.id FROM sms_customer_phones p JOIN users u ON u.id=p.user_id WHERE p.mobile=? AND u.role='customer' AND u.email NOT LIKE '%@sms.meditoos.invalid'").bind(mobile).first():null
 const boundUser=reset?(target?.id??null):userId
 const hour=Math.floor(now/3600),expires=(hour+1)*3600
 const startRate=(scope,value,max)=>db.prepare("INSERT INTO sms_rate (bucket,expires_at,hits) VALUES (?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits").bind(hmac(config.pepper,['rate-v1',scope,value,hour]),expires,max)
 const tooMany=()=>fail(429,'سقف درخواست پیامک رسیده است. بعداً دوباره تلاش کنید.')
 const recent=await db.prepare(`SELECT id FROM ${table} WHERE mobile=? AND requested_at>?`).bind(mobile,now-OTP_COOLDOWN).first()
 if(recent)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
 // A source that's already blocked cannot spend the shared quota or create challenges.
 if(!await startRate('ip',ip||'unknown',12).first())tooMany()
 if(!await startRate('phone',mobile,4).first())tooMany()
 if(!await startRate('global','store',80).first())tooMany()
 await db.batch([db.prepare('DELETE FROM sms_rate WHERE expires_at<=?').bind(now),db.prepare(`DELETE FROM ${table} WHERE expires_at<=?`).bind(now)])
 const id=randomUUID(),code=String(randomInt(1000000)).padStart(6,'0')
 // One active challenge per number. A new accepted request invalidates an older code.
 const claim=await db.prepare(`INSERT INTO ${table} (mobile,id,kind,user_id,digest,requested_at,expires_at,attempts,delivered) VALUES (?,?,?,?,?,?,?,0,0) ON CONFLICT(mobile) DO UPDATE SET id=excluded.id,kind=excluded.kind,user_id=excluded.user_id,digest=excluded.digest,requested_at=excluded.requested_at,expires_at=excluded.expires_at,attempts=0,delivered=0${reset?",claim=NULL":""} WHERE ${table}.requested_at<=? RETURNING id`).bind(mobile,id,purpose,boundUser,otpDigest(config.pepper,id,mobile,purpose,boundUser,code),now,now+OTP_TTL,now-OTP_COOLDOWN).first()
 if(!claim)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
 const deliver=async()=>{
  if(reset&&!target)return
  try{await send(config,mobile,code)}catch(e){await recordSmsFailure(db,now,e);throw e}
  return db.prepare(`UPDATE ${table} SET delivered=1 WHERE mobile=? AND id=? RETURNING id`).bind(mobile,id).first()
 }
 if(reset){
  const job=deliver().catch(()=>{})
  if(typeof waitUntil==='function')waitUntil(job)
  else await job
  return {challengeId:id,expiresIn:OTP_TTL,retryAfter:OTP_COOLDOWN}
 }
 const delivered=await deliver()
 if(!delivered)fail(409,'درخواست تازه‌تری برای این شماره ثبت شده است.')
 return {challengeId:id,expiresIn:OTP_TTL,retryAfter:OTP_COOLDOWN}
}
 
export async function finishSmsReset({db,config,id,code,password,time,hashPassword}){
 if(!config.resetEnabled)fail(503,'بازیابی پیامکی هنوز فعال نیست.')
 if(typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||!normalizedCode(code)||typeof password!=='string'||password.length<12||password.length>128)fail(400,'کد و رمز جدید را بررسی کنید.')
 const now=time??Math.floor(Date.now()/1000),wrong=()=>fail(401,'کد اشتباه یا منقضی شده. در صورت نیاز کد تازه بگیرید.')
 const r=await db.prepare("UPDATE sms_reset_challenges SET attempts=attempts+1 WHERE id=? AND delivered=1 AND expires_at>? AND attempts<? AND claim IS NULL RETURNING mobile,user_id,digest").bind(id,now,OTP_ATTEMPTS).first()
 if(!r||!Number.isSafeInteger(r.user_id)||(config.pilotMobile&&r.mobile!==config.pilotMobile)||!sameDigest(r.digest,otpDigest(config.pepper,id,r.mobile,'reset',r.user_id,normalizedCode(code))))wrong()
 const claim=randomUUID(),salt=randomUUID(),hash=await hashPassword(password,salt)
 const eligible="EXISTS (SELECT 1 FROM sms_customer_phones p JOIN users u ON u.id=p.user_id WHERE p.mobile=sms_reset_challenges.mobile AND p.user_id=sms_reset_challenges.user_id AND u.role='customer' AND u.email NOT LIKE '%@sms.meditoos.invalid')"
 const claimedUser='(SELECT user_id FROM sms_reset_challenges WHERE id=? AND claim=?)'
 const [result]=await db.batch([
  db.prepare("UPDATE sms_reset_challenges SET claim=? WHERE id=? AND digest=? AND claim IS NULL AND delivered=1 AND expires_at>? AND "+eligible).bind(claim,id,r.digest,time??Math.floor(Date.now()/1000)),
  db.prepare("UPDATE users SET password_hash=?,salt=? WHERE id="+claimedUser).bind(hash,salt,id,claim),
  db.prepare("DELETE FROM sessions WHERE user_id="+claimedUser).bind(id,claim)
 ])
 if(Number(result.meta.changes)!==1)wrong()
 return {reset:true}
}
export async function consumeChallenge({db,config,id,code,purpose='auth',userId=null,time}){
 if(typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||!normalizedCode(code))fail(400,'کد شش‌رقمی را وارد کنید.')
 const now=time??Math.floor(Date.now()/1000)
 const r=await db.prepare('UPDATE sms_challenges SET attempts=attempts+1 WHERE id=? AND kind=? AND user_id IS ? AND delivered=1 AND expires_at>? AND attempts<? RETURNING mobile,digest').bind(id,purpose,userId,now,OTP_ATTEMPTS).first()
 if(!r||(config.pilotMobile&&r.mobile!==config.pilotMobile)||!sameDigest(r.digest,otpDigest(config.pepper,id,r.mobile,purpose,userId,normalizedCode(code))))fail(401,'کد اشتباه یا منقضی شده. در صورت نیاز کد تازه بگیرید.')
 const taken=await db.prepare('DELETE FROM sms_challenges WHERE id=? AND delivered=1 AND expires_at>? RETURNING mobile').bind(id,now).first()
 if(!taken)fail(401,'این کد دیگر قابل استفاده نیست. کد تازه بگیرید.')
 return taken.mobile
}

export async function accountForMobile(db,mobile,name,allowCreate){
 const query=()=>db.prepare("SELECT u.id,u.name,u.email,u.role FROM sms_customer_phones p JOIN users u ON u.id=p.user_id WHERE p.mobile=? AND u.role='customer'").bind(mobile).first()
 const found=await query()
 if(found)return found
 if(!allowCreate)fail(404,'برای این شماره حسابی نیست. از گزینهٔ ثبت‌نام با پیامک استفاده کنید.')
 const clean=typeof name==='string'?name.trim():''
 if(clean.length<2||clean.length>100)fail(400,'نام کامل را وارد کنید.')
 const email='phone-'+randomUUID()+SMS_EMAIL_SUFFIX
 try{
  await db.batch([
   db.prepare("INSERT INTO users (name,email,password_hash,salt,role) VALUES (?,?,'!','!','customer')").bind(clean,email),
   db.prepare('INSERT INTO sms_customer_phones (mobile,user_id) SELECT ?,id FROM users WHERE email=?').bind(mobile,email)
  ])
 }catch(e){const winner=await query();if(winner)return winner;throw e}
 const created=await query()
 if(!created)fail(503,'ایجاد حساب کامل نشد. دوباره تلاش کنید.')
 return created
}

export async function linkMobile(db,mobile,userId){
 const result=await db.prepare("INSERT INTO sms_customer_phones (mobile,user_id) SELECT ?,id FROM users WHERE id=? AND role='customer' ON CONFLICT DO NOTHING RETURNING user_id").bind(mobile,userId).first()
 if(result)return {linked:true}
 const existing=await db.prepare('SELECT user_id FROM sms_customer_phones WHERE mobile=?').bind(mobile).first()
 if(existing?.user_id===userId)return {linked:true}
 fail(409,'این شماره یا حساب از قبل به حساب پیامکی دیگری متصل است.')
}
