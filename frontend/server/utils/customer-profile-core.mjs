import {createHash,randomBytes} from 'node:crypto'
import {normalizeEmailCode,validEmailPepper,newEmailCode,emailCodeDigest,matchesEmailCode,EMAIL_OTP_ATTEMPTS,EMAIL_OTP_TTL} from './email-otp.mjs'
const suffix='@sms.meditoos.invalid'
const sha=x=>createHash('sha256').update(x).digest('hex')
const clock=()=>Math.floor(Date.now()/1000)
export class ProfileError extends Error{constructor(statusCode,message){super(message);this.statusCode=statusCode}}
const fail=(s,m)=>{throw new ProfileError(s,m)}
const invalid=()=>fail(400,'کد معتبر نیست یا منقضی شده است.')
const actor=u=>{if(!Number.isSafeInteger(u?.id)||u.role!=='customer')fail(401,'ابتدا وارد حساب مشتری شوید.');return u.id}
const text=(x,max,required=false)=>{if(typeof x!=='string'||x.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x))fail(400,'اطلاعات واردشده معتبر نیست.');const v=x.trim();if(required&&v.length<2)fail(400,'نام کامل را وارد کنید.');return v}
// Undefined preserves a saved point for older clients; null/null explicitly clears it.
export function normalizeLocation(body){
 const lat=body?.latitude,lng=body?.longitude
 if(lat===undefined&&lng===undefined)return undefined
 if(lat===null&&lng===null)return null
 if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)fail(400,'موقعیت روی نقشه معتبر نیست.')
 return {latitude:Math.round(lat*1e6)/1e6,longitude:Math.round(lng*1e6)/1e6}
}
const digits='۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
export function normalizeProfile(body){
 const name=text(body?.name??'',100),province=text(body?.province??'',80),city=text(body?.city??'',80),address=text(body?.address??'',500),postalCode=text(body?.postalCode??'',20).replace(/[۰-۹٠-٩]/g,x=>String(digits.indexOf(x)%10)).replace(/[\s-]/g,'')
 if(name&&name.length<2)fail(400,'اگر نام را وارد می‌کنید، دست‌کم دو حرف بنویسید.')
 if(postalCode&&!/^\d{10}$/.test(postalCode))fail(400,'کد پستی باید ده رقم باشد.')
 return {name,province,city,address,postalCode,location:normalizeLocation(body)}
}
export function normalizeProfileEmail(raw){
 const value=typeof raw==='string'?raw.trim().toLowerCase():''
 if(value.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)||value.endsWith(suffix)||/[\x00-\x1f\x7f]/.test(value))fail(400,'ایمیل را بررسی کنید.')
 return value
}
export async function getProfile(db,user){
 const id=actor(user)
 const row=await db.prepare("SELECT u.name,u.email,(SELECT mobile FROM sms_customer_phones WHERE user_id=u.id) AS mobile,p.province,p.city,p.address,p.postal_code,l.latitude,l.longitude,((length(u.password_hash)=64 AND u.password_hash NOT GLOB '*[^0-9a-f]*') OR (length(u.password_hash)=74 AND substr(u.password_hash,1,10)='scrypt-v1:' AND substr(u.password_hash,11) NOT GLOB '*[^0-9a-f]*')) AS has_password,EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id) AS google_linked,EXISTS(SELECT 1 FROM customer_email_verified v WHERE v.user_id=u.id AND v.email=u.email) AS verified FROM users u LEFT JOIN customer_profile_details p ON p.user_id=u.id LEFT JOIN customer_profile_location l ON l.user_id=u.id WHERE u.id=? AND u.role='customer'").bind(id).first()
 if(!row)fail(401,'ابتدا وارد حساب مشتری شوید.')
 const email=row.email.endsWith(suffix)?null:row.email
 return {name:row.name,province:row.province||'',city:row.city||'',address:row.address||'',postalCode:row.postal_code||'',latitude:row.latitude??null,longitude:row.longitude??null,email,mobile:row.mobile||null,emailVerified:!!email&&!!row.verified,hasPassword:!!email&&!!row.has_password,canChangeEmail:!!email&&!!row.has_password&&!row.google_linked}
}
export async function saveProfile(db,user,body){
 const id=actor(user),existing=await getProfile(db,user)
 // A missing address field is not a request to erase it; explicit empty strings still clear it.
 const p=normalizeProfile({...body,province:body?.province===undefined?existing.province:body.province,city:body?.city===undefined?existing.city:body.city,address:body?.address===undefined?existing.address:body.address,postalCode:body?.postalCode===undefined?existing.postalCode:body.postalCode})
 await db.batch([
  db.prepare("UPDATE users SET name=CASE WHEN ?='' THEN name ELSE ? END WHERE id=? AND role='customer'").bind(p.name,p.name,id),
  db.prepare("INSERT INTO customer_profile_details(user_id,province,city,address,postal_code) SELECT id,?,?,?,? FROM users WHERE id=? AND role='customer' ON CONFLICT(user_id) DO UPDATE SET province=excluded.province,city=excluded.city,address=excluded.address,postal_code=excluded.postal_code").bind(p.province,p.city,p.address,p.postalCode,id),
  ...(p.location===undefined?[]:p.location===null?[db.prepare("DELETE FROM customer_profile_location WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND role='customer')").bind(id,id)]:[db.prepare("INSERT INTO customer_profile_location(user_id,latitude,longitude) SELECT id,?,? FROM users WHERE id=? AND role='customer' ON CONFLICT(user_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude").bind(p.location.latitude,p.location.longitude,id)])
 ])
 // Re-read the customer's committed data; unchanged values are a valid idempotent save.
 return getProfile(db,user)
}
export async function profileEmailEligible(db,user,email,credential){
 const id=actor(user)
 if(!user.email.endsWith(suffix)){
  if(!credential)fail(403,'برای تغییر ایمیل، رمز فعلی را تأیید کنید.')
  const r=await db.prepare("SELECT u.id FROM users u WHERE u.id=? AND u.email=? AND u.role='customer' AND u.password_hash=? AND u.salt=? AND NOT EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id) AND NOT EXISTS(SELECT 1 FROM users x WHERE x.email=? COLLATE NOCASE)").bind(id,user.email,credential.hash,credential.salt,email).first()
  return !!r
 }
 const r=await db.prepare("SELECT u.id FROM users u JOIN sms_customer_phones p ON p.user_id=u.id WHERE u.id=? AND u.email=? AND u.role='customer' AND NOT EXISTS(SELECT 1 FROM users x WHERE x.email=? COLLATE NOCASE)").bind(id,user.email,email).first()
 return !!r
}
export async function issueProfileEmail(db,user,email,{time=clock(),credential,pepper}={}){
 if(!await profileEmailEligible(db,user,email,credential))fail(409,'امکان افزودن این ایمیل وجود ندارد.')
 await db.prepare('DELETE FROM customer_profile_email_challenges WHERE expires_at<=?').bind(time).run()
 if(pepper!==undefined){
  if(!validEmailPepper(pepper))fail(503,'ارسال کد ایمیل موقتاً در دسترس نیست.')
  const prior=await db.prepare("SELECT user_id FROM customer_profile_email_challenges WHERE user_id=? AND created_at>?").bind(user.id,time-60).first()
  if(prior)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
  const {id,code}=newEmailCode(),h=emailCodeDigest(pepper,'profile',user.id,email,id,code,user.email)
  await db.prepare('DELETE FROM customer_profile_email_codes WHERE expires_at<=?').bind(time).run()
  const claim=await db.prepare("INSERT INTO customer_profile_email_codes(user_id,base_email,target_email,challenge_id,digest,expires_at,created_at,delivered,attempts,claim) VALUES(?,?,?,?,?,?,?,0,0,NULL) ON CONFLICT(user_id) DO UPDATE SET base_email=excluded.base_email,target_email=excluded.target_email,challenge_id=excluded.challenge_id,digest=excluded.digest,expires_at=excluded.expires_at,created_at=excluded.created_at,delivered=0,attempts=0,claim=NULL WHERE customer_profile_email_codes.created_at<=? RETURNING user_id").bind(user.id,user.email,email,id,h,time+EMAIL_OTP_TTL,time,time-60).first()
  if(!claim)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
  await db.prepare("DELETE FROM customer_profile_email_challenges WHERE user_id=?").bind(user.id).run()
  return {token:code,digest:h,version:2}
 }
 const token=randomBytes(32).toString('hex'),h=sha(token)
 const claim=await db.prepare("INSERT INTO customer_profile_email_challenges(user_id,base_email,target_email,digest,expires_at,created_at,delivered,claim) VALUES(?,?,?,?,?,?,0,NULL) ON CONFLICT(user_id) DO UPDATE SET base_email=excluded.base_email,target_email=excluded.target_email,digest=excluded.digest,expires_at=excluded.expires_at,created_at=excluded.created_at,delivered=0,claim=NULL WHERE customer_profile_email_challenges.created_at<=? RETURNING user_id").bind(user.id,user.email,email,h,time+900,time,time-60).first()
 if(!claim)fail(429,'برای دریافت کد تازه کمی صبر کنید.')
 return {token,digest:h}
}
export async function markProfileEmailSent(db,user,digest,delivered,version){
 const id=actor(user),table=version===2?'customer_profile_email_codes':'customer_profile_email_challenges'
 if(delivered)await db.prepare('UPDATE '+table+' SET delivered=1 WHERE user_id=? AND digest=? AND claim IS NULL').bind(id,digest).run()
 else await db.prepare('DELETE FROM '+table+' WHERE user_id=? AND digest=? AND claim IS NULL').bind(id,digest).run()
}
export async function finishProfileEmail(db,user,token,{time=clock(),credential,sessionToken,pepper}={}){
 const id=actor(user),changing=!user.email.endsWith(suffix)
 const code=normalizeEmailCode(token),legacy=typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)
 if(!code&&!legacy)invalid()
 // The password must have been checked again at confirmation; bind its current hash/salt
 // to the atomic claim so a concurrent password reset or Google link cannot race the change.
 if(changing&&(!credential||typeof sessionToken!=='string'||!/^[a-f0-9]{64}$/.test(sessionToken)))fail(403,'برای تغییر ایمیل، رمز فعلی را تأیید کنید.')
 const table=code?'customer_profile_email_codes':'customer_profile_email_challenges'
 let h
 if(code){
  if(!validEmailPepper(pepper))invalid()
  const attempt=await db.prepare("UPDATE customer_profile_email_codes SET attempts=attempts+1 WHERE user_id=? AND base_email=? AND delivered=1 AND expires_at>? AND attempts<? AND claim IS NULL RETURNING digest,target_email,challenge_id").bind(id,user.email,time,EMAIL_OTP_ATTEMPTS).first()
  if(!attempt||!matchesEmailCode(attempt.digest,emailCodeDigest(pepper,'profile',id,attempt.target_email,attempt.challenge_id,code,user.email)))invalid()
  h=attempt.digest
 }else h=sha(token)
 const claim=randomBytes(24).toString('hex')
 const eligibility=changing?
  `EXISTS(SELECT 1 FROM users u WHERE u.id=${table}.user_id AND u.email=${table}.base_email AND u.role='customer' AND u.password_hash=? AND u.salt=? AND NOT EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id) AND EXISTS(SELECT 1 FROM sessions s WHERE s.user_id=u.id AND s.token=? AND s.expires_at>datetime('now')))`:
  `EXISTS(SELECT 1 FROM users u JOIN sms_customer_phones p ON p.user_id=u.id WHERE u.id=${table}.user_id AND u.email=${table}.base_email AND u.role='customer')`
 const [r]=await db.batch([
  db.prepare(`UPDATE ${table} SET claim=? WHERE user_id=? AND base_email=? AND digest=? AND delivered=1 AND claim IS NULL AND expires_at>? AND `+eligibility+` AND NOT EXISTS(SELECT 1 FROM users x WHERE x.email=${table}.target_email COLLATE NOCASE)`).bind(claim,id,user.email,h,time,...(changing?[credential.hash,credential.salt,sessionToken]:[])),
  db.prepare(`UPDATE users SET email=(SELECT target_email FROM ${table} WHERE user_id=? AND claim=?) WHERE id=? AND role='customer' AND email=? AND EXISTS(SELECT 1 FROM ${table} WHERE user_id=? AND claim=?)`).bind(id,claim,id,user.email,id,claim),
  db.prepare(`INSERT INTO customer_email_verified(user_id,email,verified_at) SELECT c.user_id,c.target_email,? FROM ${table} c JOIN users u ON u.id=c.user_id AND u.email=c.target_email AND u.role='customer' WHERE c.user_id=? AND c.claim=? ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at`).bind(time,id,claim),
  ...(changing?[
   db.prepare(`DELETE FROM sessions WHERE user_id=? AND token<>? AND EXISTS(SELECT 1 FROM ${table} WHERE user_id=? AND claim=?)`).bind(id,sessionToken,id,claim),
   db.prepare(`DELETE FROM customer_email_challenges WHERE user_id=? AND EXISTS(SELECT 1 FROM ${table} WHERE user_id=? AND claim=?)`).bind(id,id,claim),
   db.prepare(`DELETE FROM customer_email_codes WHERE user_id=? AND EXISTS(SELECT 1 FROM ${table} WHERE user_id=? AND claim=?)`).bind(id,id,claim)
  ]:[]),
  db.prepare(`DELETE FROM ${table} WHERE user_id=? AND claim=?`).bind(id,claim)
 ])
 if(r.meta.changes!==1)invalid()
 return getProfile(db,user)
}
