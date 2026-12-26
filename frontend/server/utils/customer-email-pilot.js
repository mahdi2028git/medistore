import {createHash, randomBytes} from 'node:crypto'
import {normalizeEmailCode,validEmailPepper,newEmailCode,emailCodeDigest,matchesEmailCode,EMAIL_OTP_ATTEMPTS,EMAIL_OTP_TTL,emailCodeHtml} from './email-otp.mjs'
import {normalizeProfileEmail,issueProfileEmail,markProfileEmailSent,finishProfileEmail} from './customer-profile-core.mjs'
import {getDB,currentUser,passwordHash,verifyPassword} from './db'
import {mailjetPilotSender} from './customer-email-mailjet'
import {resendPilotSender} from './customer-email-resend'
import {gmailPilotSender} from './customer-email-gmail'
const sender='noreply@notify.meditoos.ir'
const site='https://meditoos.ir'
const digest=x=>createHash('sha256').update(x).digest('hex')
const now=()=>Math.floor(Date.now()/1000)
const accepted={ok:true}
const unavailable=()=>createError({statusCode:503,statusMessage:'Service unavailable',message:'ارسال ایمیل در حال حاضر انجام نشد. کمی بعد دوباره تلاش کنید.'})
const invalid=()=>createError({statusCode:400,statusMessage:'Invalid or expired link'})
const recipient=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)&&!x.endsWith('@sms.meditoos.invalid')
export const emailTransportConfig=event=>{
 const e=event.context.cloudflare?.env||{}
 const pilot=String(e.MEDITOOS_CUSTOMER_EMAIL_PILOT||'').trim().toLowerCase()
 if(e.MEDITOOS_CUSTOMER_EMAIL_ENABLED!=='1')return null
 const provider=e.MEDITOOS_CUSTOMER_EMAIL_PROVIDER||'cloudflare'
 const branded=x=>typeof x==='string'&&/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*meditoos\.ir$/i.test(x.trim())
 const publicAccess=e.MEDITOOS_CUSTOMER_EMAIL_PUBLIC_ENABLED==='1'&&(
  provider==='resend'&&branded(e.RESEND_FROM)||
  provider==='gmail'&&e.MEDITOOS_GMAIL_PUBLIC_READY==='1'&&branded(e.MEDITOOS_GMAIL_FROM))
 if(!publicAccess&&!recipient(pilot))return null
 const binding=provider==='mailjet'?mailjetPilotSender(e):provider==='resend'?resendPilotSender(e):provider==='gmail'?gmailPilotSender(e):provider==='cloudflare'?e.CUSTOMER_EMAIL:null
 return typeof binding?.send==='function'?{pilot,binding,provider,publicAccess}:null
}
export const emailPilotEnabled=event=>Boolean(emailTransportConfig(event))
export const emailPublicEnabled=event=>Boolean(emailTransportConfig(event)?.publicAccess)
const reachable=(email,transport)=>recipient(email)&&(transport.publicAccess||email===transport.pilot)
export function emailPrivate(event){
 setHeader(event,'Cache-Control','private, no-store')
 setHeader(event,'Referrer-Policy','no-referrer')
}
function requireSameOrigin(event){
 if(getHeader(event,'origin')!==site||!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type')||'')){
  throw createError({statusCode:403,statusMessage:'Request origin or content type not allowed'})
 }
}
export async function emailQuota(db,key,limit,seconds=3600){
 const t=now(), window=Math.floor(t/seconds), bucket=digest(seconds+':'+window+':'+key)
 await db.prepare('DELETE FROM customer_email_rate WHERE expires_at<=?').bind(t).run()
 const r=await db.prepare('INSERT INTO customer_email_rate(bucket,expires_at,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits').bind(bucket,(window+1)*seconds,limit).first()
 return Boolean(r)
}
const deliveryCategories=['accepted','provider_authorization','provider_throttled','provider_unavailable','provider_request_rejected','provider_unexpected_status','network_timeout','network_failure','network_dns','network_tls','network_connection_lost','network_connection_refused','network_policy','provider_redirect_same_origin','provider_redirect_cross_origin','provider_redirect_unknown','provider_invalid_json','provider_missing_receipt','config_unavailable']
const deliveryCodes=['restricted_api_key','invalid_api_key','missing_api_key','validation_error','invalid_from_address','invalid_to_address','rate_limit_exceeded','daily_quota_exceeded','monthly_quota_exceeded','domain_not_verified','invalid_access','not_found','internal_server_error']
export async function recordEmailDelivery(db,purpose,provider,result,error){
 const detail=error?.deliveryDiagnostic||result
 const category=error?(deliveryCategories.includes(detail?.category)?detail.category:deliveryCategories.includes(error.deliveryCategory)?error.deliveryCategory:'network_failure'):'accepted'
 const http=Number.isSafeInteger(detail?.httpStatus)&&detail.httpStatus>=0&&detail.httpStatus<=599?detail.httpStatus:0
 const code=deliveryCodes.includes(detail?.providerCode)?detail.providerCode:''
 const scope=['verify','reset','profile','auth'].includes(purpose)?purpose:'other'
 const channel=['resend','gmail','mailjet','cloudflare'].includes(provider)?provider:'other'
 if(category!=='accepted')console.warn('customer_email_delivery_failed',scope,channel,category,http,code)
 try{
  const hour=Math.floor(now()/3600)
  await db.prepare('INSERT INTO customer_email_delivery_diagnostics(hour,purpose,provider,category,http_status,provider_code,hits) VALUES(?,?,?,?,?,?,1) ON CONFLICT(hour,purpose,provider,category,http_status,provider_code) DO UPDATE SET hits=hits+1').bind(hour,scope,channel,category,http,code).run()
  await db.prepare('DELETE FROM customer_email_delivery_diagnostics WHERE hour<?').bind(hour-168).run()
 }catch{}
}
export async function beginEmail(event,body){
 emailPrivate(event)
 requireSameOrigin(event)
 const transport=emailTransportConfig(event)
 if(!transport)throw unavailable()
 const purpose=body?.purpose
 if(purpose!=='verify'&&purpose!=='reset')throw invalid()
 const db=getDB(event)
 const ip=getHeader(event,'CF-Connecting-IP')||'shared'
 if(!(await emailQuota(db,'ip:'+ip,15)))return accepted
 let user
 if(purpose==='verify'){
   user=await currentUser(event)
   if(!user||user.role!=='customer')throw createError({statusCode:401,statusMessage:'Sign in required'})
 }else{
   const email=String(typeof body?.email==='string'?body.email:'').trim().toLowerCase()
   if(!reachable(email,transport))return accepted
   user=await db.prepare("SELECT u.id,u.email,u.role FROM users u JOIN customer_email_verified v ON v.user_id=u.id AND v.email=u.email WHERE u.email=? AND u.role='customer'").bind(email).first()
 }
 if(!user||!reachable(user.email,transport)||!(await emailQuota(db,'customer:'+user.id,4)))return accepted
 // Leave space under the provider's 100/day free limit for owner and operational tests.
 if(transport.publicAccess&&!(await emailQuota(db,'public-resend',70,86400)))return accepted
 const issue=async()=>{
  const pepper=event.context.cloudflare?.env?.SMSIR_OTP_PEPPER,useShort=validEmailPepper(pepper)
  const table=useShort?'customer_email_codes':'customer_email_challenges'
  let token,h
  if(useShort){
   const t=now()
   if(await db.prepare("SELECT user_id FROM customer_email_challenges WHERE user_id=? AND purpose=? AND expires_at>?").bind(user.id,purpose,t+840).first())return
   const fresh=newEmailCode();token=fresh.code;h=emailCodeDigest(pepper,purpose,user.id,user.email,fresh.id,token)
   await db.prepare('DELETE FROM customer_email_codes WHERE expires_at<=?').bind(t).run()
   const issued=await db.prepare("INSERT INTO customer_email_codes(user_id,purpose,email,challenge_id,digest,expires_at,created_at,delivered,attempts,claim) VALUES(?,?,?,?,?,?,?,0,0,NULL) ON CONFLICT(user_id,purpose) DO UPDATE SET email=excluded.email,challenge_id=excluded.challenge_id,digest=excluded.digest,expires_at=excluded.expires_at,created_at=excluded.created_at,delivered=0,attempts=0,claim=NULL WHERE customer_email_codes.created_at<=? RETURNING user_id").bind(user.id,purpose,user.email,fresh.id,h,t+EMAIL_OTP_TTL,t,t-60).first()
   if(!issued)return
   await db.prepare("DELETE FROM customer_email_challenges WHERE user_id=? AND purpose=?").bind(user.id,purpose).run()
  }else{
   // Old deployments without an OTP secret retain the high-entropy legacy code, never a bare six-digit digest.
   token=randomBytes(32).toString('hex');h=digest(token)
   await db.prepare('INSERT INTO customer_email_challenges(user_id,purpose,email,digest,expires_at,claim) VALUES(?,?,?,?,?,NULL) ON CONFLICT(user_id,purpose) DO UPDATE SET email=excluded.email,digest=excluded.digest,expires_at=excluded.expires_at,claim=NULL').bind(user.id,purpose,user.email,h,now()+900).run()
  }
  try{
   const title=purpose==='verify'?'تأیید ایمیل مدیتوس':'بازیابی رمز مدیتوس'
   const url=site+'/email-access#'+new URLSearchParams({purpose,token})
   const instructions=useShort?'کد تأیید شما:\n\n'+token+'\n\nکد را در مدیتوس وارد کنید. این کد تا ۱۵ دقیقه معتبر است.':transport.provider!=='cloudflare'?'به '+site+'/email-access بروید و این کد را در قسمت «کد ایمیل» وارد کنید:\n'+token+'\nاین کد تا ۱۵ دقیقه معتبر است.':url+'\nاین لینک تا ۱۵ دقیقه معتبر است.'
   const result=await transport.binding.send({from:sender,to:user.email,subject:title,text:title+'\n'+instructions+' اگر این درخواست را ثبت نکرده‌اید، پیام را نادیده بگیرید.',...(useShort?{html:emailCodeHtml(purpose,token)}:{})})
   if(useShort)await db.prepare("UPDATE customer_email_codes SET delivered=1 WHERE user_id=? AND purpose=? AND digest=? AND claim IS NULL").bind(user.id,purpose,h).run()
   await recordEmailDelivery(db,purpose,transport.provider,result)
  }catch(e){
   await recordEmailDelivery(db,purpose,transport.provider,null,e)
   await db.prepare('DELETE FROM '+table+' WHERE user_id=? AND purpose=? AND digest=?').bind(user.id,purpose,h).run()
  }
 }
 const work=issue().catch(()=>{})
 const ctx=event.context.cloudflare?.context
 if(typeof ctx?.waitUntil==='function')ctx.waitUntil(work)
 else await work
 return accepted
}
export async function finishEmail(event,body){
 emailPrivate(event)
 requireSameOrigin(event)
 const transport=emailTransportConfig(event)
 if(!transport)throw unavailable()
 const {purpose,token,password,confirmPassword}=body||{},short=normalizeEmailCode(token),legacy=typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)
 if(!['verify','reset'].includes(purpose)||(!short&&!legacy))throw invalid()
 // Current six-digit password setup/reset requires both fields and checks them before spending an OTP attempt.
 // Outstanding legacy high-entropy links remain compatible with older clients.
 if(purpose==='reset'&&(typeof password!=='string'||password.length<9||password.length>128))throw createError({statusCode:400,statusMessage:'Password must have 9 to 128 characters',message:'رمز عبور باید ۹ تا ۱۲۸ کاراکتر باشد.'})
 if(purpose==='reset'&&(short||confirmPassword!==undefined)&&(typeof confirmPassword!=='string'||confirmPassword!==password))throw createError({statusCode:400,message:'تکرار رمز عبور جدید با رمز عبور جدید یکسان نیست.'})
 const db=getDB(event),table=short?'customer_email_codes':'customer_email_challenges',claim=randomBytes(24).toString('hex')
 let h,signed=null
 if(short){
  const pepper=event.context.cloudflare?.env?.SMSIR_OTP_PEPPER
  if(!validEmailPepper(pepper)||!(await emailQuota(db,'otp-finish-ip:'+(getHeader(event,'CF-Connecting-IP')||'shared'),30)))throw invalid()
  let target
  if(purpose==='verify'){
   signed=await currentUser(event)
   if(signed?.role!=='customer')throw invalid()
   target=signed
  }else{
   const email=typeof body?.email==='string'?body.email.trim().toLowerCase():''
   if(!reachable(email,transport))throw invalid()
   target=await db.prepare("SELECT u.id,u.email FROM users u JOIN customer_email_verified v ON v.user_id=u.id AND v.email=u.email WHERE u.email=? AND u.role='customer'").bind(email).first()
  }
  if(!target||!reachable(target.email,transport))throw invalid()
  const attempt=await db.prepare("UPDATE customer_email_codes SET attempts=attempts+1 WHERE user_id=? AND purpose=? AND email=? AND delivered=1 AND expires_at>? AND attempts<? AND claim IS NULL RETURNING challenge_id,digest").bind(target.id,purpose,target.email,now(),EMAIL_OTP_ATTEMPTS).first()
  if(!attempt||!matchesEmailCode(attempt.digest,emailCodeDigest(pepper,purpose,target.id,target.email,attempt.challenge_id,short)))throw invalid()
  h=attempt.digest
 }else h=digest(token)
 const delivered=short?' AND c.delivered=1':''
 const verified=purpose==='reset'?" AND EXISTS(SELECT 1 FROM customer_email_verified v WHERE v.user_id=u.id AND v.email=u.email)":""
 const record=await db.prepare("SELECT c.user_id,c.email FROM "+table+" c JOIN users u ON u.id=c.user_id AND u.email=c.email AND u.role='customer' WHERE c.digest=? AND c.purpose=? AND c.claim IS NULL AND c.expires_at>?"+delivered+verified).bind(h,purpose,now()).first()
 if(!record||!reachable(record.email,transport))throw invalid()
 if(purpose==='verify'){
  signed=signed||await currentUser(event)
  if(!signed||signed.id!==record.user_id||signed.role!=='customer'||signed.email!==record.email)throw invalid()
 }
 let salt,hash
 if(purpose==='reset'){
  salt=crypto.randomUUID()
  hash=await passwordHash(password,salt)
 }
 const take=db.prepare("UPDATE "+table+" SET claim=? WHERE digest=? AND purpose=? AND claim IS NULL AND expires_at>?"+(short?' AND delivered=1':'')+" AND EXISTS (SELECT 1 FROM users u WHERE u.id=user_id AND u.email="+table+".email AND u.role='customer'"+verified+")").bind(claim,h,purpose,now())
 const changed=purpose==='verify'?
  [db.prepare('INSERT INTO customer_email_verified(user_id,email,verified_at) SELECT user_id,email,? FROM '+table+' WHERE digest=? AND claim=? ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at').bind(now(),h,claim)]:
  [db.prepare("UPDATE users SET password_hash=?,salt=? WHERE role='customer' AND id=(SELECT user_id FROM "+table+" WHERE digest=? AND claim=?)").bind(hash,salt,h,claim),db.prepare('DELETE FROM sessions WHERE user_id=(SELECT user_id FROM '+table+' WHERE digest=? AND claim=?)').bind(h,claim)]
 const [result]=await db.batch([take,...changed])
 if(result.meta.changes!==1)throw invalid()
 return accepted
}
async function profileChangeCredential(db,user,password){
 if(user.email.endsWith('@sms.meditoos.invalid'))return undefined
 if(typeof password!=='string'||!password||password.length>128)throw createError({statusCode:403,message:'رمز فعلی حساب را وارد کنید.'})
 const row=await db.prepare("SELECT u.password_hash,u.salt FROM users u WHERE u.id=? AND u.email=? AND u.role='customer' AND NOT EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id)").bind(user.id,user.email).first()
 if(!row||!await verifyPassword(password,row.salt,row.password_hash))throw createError({statusCode:403,message:'تأیید رمز فعلی ممکن نیست. حساب‌های متصل به گوگل از این مسیر تغییر ایمیل نمی‌دهند.'})
 return {hash:row.password_hash,salt:row.salt}
}
export async function beginProfileEmail(event,body){
 emailPrivate(event);requireSameOrigin(event)
 const transport=emailTransportConfig(event)
 if(!transport)throw unavailable()
 const db=getDB(event),user=await currentUser(event)
 if(!user||user.role!=='customer')throw createError({statusCode:401,statusMessage:'Sign in required'})
 const email=normalizeProfileEmail(body?.email)
 if(!reachable(email,transport))throw unavailable()
 const ip=getHeader(event,'CF-Connecting-IP')||'shared'
 if(!(await emailQuota(db,'ip:'+ip,15))||!(await emailQuota(db,'customer:'+user.id,4))||!(await emailQuota(db,'profile-email:'+email,4)))throw createError({statusCode:429,message:'کمی بعد دوباره تلاش کنید.'})
 if(transport.publicAccess&&!(await emailQuota(db,'public-resend',70,86400)))throw unavailable()
 const credential=await profileChangeCredential(db,user,body?.currentPassword)
 const pepper=event.context.cloudflare?.env?.SMSIR_OTP_PEPPER||''
 const {token,digest:h,version}=await issueProfileEmail(db,user,email,{credential,pepper})
 try{
  const result=await transport.binding.send({from:sender,to:email,subject:'تأیید ایمیل حساب مدیتوس',text:'کد تأیید ایمیل حساب مدیتوس:\n\n'+token+'\n\nکد را فقط در بخش تکمیل حساب مدیتوس وارد کنید. این کد تا ۱۵ دقیقه معتبر است. اگر این درخواست را ثبت نکرده‌اید، پیام را نادیده بگیرید.',...(version===2?{html:emailCodeHtml('profile',token)}:{})})
  await recordEmailDelivery(db,'profile',transport.provider,result)
 }catch(e){
  await recordEmailDelivery(db,'profile',transport.provider,null,e)
  await markProfileEmailSent(db,user,h,false,version)
  throw unavailable()
 }
 await markProfileEmailSent(db,user,h,true,version)
 return accepted
}
export async function completeProfileEmail(event,body){
 emailPrivate(event);requireSameOrigin(event)
 const transport=emailTransportConfig(event)
 if(!transport)throw unavailable()
 const db=getDB(event),user=await currentUser(event)
 if(!user||user.role!=='customer')throw createError({statusCode:401,statusMessage:'Sign in required'})
 if(!user.email.endsWith('@sms.meditoos.invalid')){
  if(!(await emailQuota(db,'profile-finish-ip:'+(getHeader(event,'CF-Connecting-IP')||'shared'),15))||!(await emailQuota(db,'profile-finish-user:'+user.id,8)))throw createError({statusCode:429,message:'کمی بعد دوباره تلاش کنید.'})
  const credential=await profileChangeCredential(db,user,body?.currentPassword)
  return finishProfileEmail(db,user,body?.token,{credential,sessionToken:getCookie(event,'medisession'),pepper:event.context.cloudflare?.env?.SMSIR_OTP_PEPPER})
 }
 return finishProfileEmail(db,user,body?.token,{pepper:event.context.cloudflare?.env?.SMSIR_OTP_PEPPER})
}
