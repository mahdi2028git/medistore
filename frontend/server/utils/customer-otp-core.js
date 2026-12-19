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
 return {templateId:Number(id),name,key,pepper}
}
function hmac(pepper,values){return createHmac('sha256',Buffer.from(pepper,'hex')).update(JSON.stringify(values)).digest('hex')}
const otpDigest=(pepper,id,mobile,purpose,userId,code)=>hmac(pepper,['otp-v1',id,mobile,purpose,userId,code])
function sameDigest(a,b){return typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))}
export class SmsFlowError extends Error{constructor(statusCode,message){super(message);this.statusCode=statusCode}}
const fail=(code,message)=>{throw new SmsFlowError(code,message)}
export async function smsIrSend(config,phone,code,request=fetch){
 let response,result
 try{
  response=await request('https://api.sms.ir/v1/send/verify',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
   headers:{'Content-Type':'application/json','Accept':'application/json','X-API-KEY':config.key},
   body:JSON.stringify({mobile:phone.slice(1),templateId:config.templateId,parameters:[{name:config.name,value:code}]})
  })
  if(response.ok)result=await response.json()
 }catch{}
 if(!response?.ok||result?.status!==1)fail(503,'ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید.')
}

export async function startChallenge({db,config,mobile,purpose='auth',userId=null,ip='',time,send=smsIrSend}){
 const now=time??Math.floor(Date.now()/1000)
 if(!mobile||!['auth','link'].includes(purpose)||(purpose==='link'&&!Number.isSafeInteger(userId))||(purpose==='auth'&&userId!==null))fail(400,'شماره یا نوع درخواست معتبر نیست.')
 const hour=Math.floor(now/3600),expires=(hour+1)*3600
 const startRate=(scope,value,max)=>db.prepare("INSERT INTO sms_rate (bucket,expires_at,hits) VALUES (?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits").bind(hmac(config.pepper,['rate-v1',scope,value,hour]),expires,max)
 const tooMany=()=>fail(429,'سقف درخواست پیامک رسیده است. بعداً دوباره تلاش کنید.')
 const recent=await db.prepare('SELECT id FROM sms_challenges WHERE mobile=? AND requested_at>?').bind(mobile,now-OTP_COOLDOWN).first()
 if(recent)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
 // A source that's already blocked cannot spend the shared quota or create challenges.
 if(!await startRate('ip',ip||'unknown',12).first())tooMany()
 if(!await startRate('phone',mobile,4).first())tooMany()
 if(!await startRate('global','store',80).first())tooMany()
 await db.batch([db.prepare('DELETE FROM sms_rate WHERE expires_at<=?').bind(now),db.prepare('DELETE FROM sms_challenges WHERE expires_at<=?').bind(now)])
 const id=randomUUID(),code=String(randomInt(1000000)).padStart(6,'0')
 // One active challenge per number. A new accepted request invalidates an older code.
 const claim=await db.prepare("INSERT INTO sms_challenges (mobile,id,kind,user_id,digest,requested_at,expires_at,attempts,delivered) VALUES (?,?,?,?,?,?,?,0,0) ON CONFLICT(mobile) DO UPDATE SET id=excluded.id,kind=excluded.kind,user_id=excluded.user_id,digest=excluded.digest,requested_at=excluded.requested_at,expires_at=excluded.expires_at,attempts=0,delivered=0 WHERE sms_challenges.requested_at<=? RETURNING id").bind(mobile,id,purpose,userId,otpDigest(config.pepper,id,mobile,purpose,userId,code),now,now+OTP_TTL,now-OTP_COOLDOWN).first()
 if(!claim)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
 await send(config,mobile,code)
 const delivered=await db.prepare('UPDATE sms_challenges SET delivered=1 WHERE mobile=? AND id=? RETURNING id').bind(mobile,id).first()
 if(!delivered)fail(409,'درخواست تازه‌تری برای این شماره ثبت شده است.')
 return {challengeId:id,expiresIn:OTP_TTL,retryAfter:OTP_COOLDOWN}
}

export async function consumeChallenge({db,config,id,code,purpose='auth',userId=null,time}){
 if(typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||!normalizedCode(code))fail(400,'کد شش‌رقمی را وارد کنید.')
 const now=time??Math.floor(Date.now()/1000)
 const r=await db.prepare('UPDATE sms_challenges SET attempts=attempts+1 WHERE id=? AND kind=? AND user_id IS ? AND delivered=1 AND expires_at>? AND attempts<? RETURNING mobile,digest').bind(id,purpose,userId,now,OTP_ATTEMPTS).first()
 if(!r||!sameDigest(r.digest,otpDigest(config.pepper,id,r.mobile,purpose,userId,normalizedCode(code))))fail(401,'کد اشتباه یا منقضی شده. در صورت نیاز کد تازه بگیرید.')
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
