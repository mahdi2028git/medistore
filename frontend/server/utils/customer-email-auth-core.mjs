import {randomBytes,randomUUID} from 'node:crypto'
import {normalizeEmailCode,validEmailPepper,newEmailCode,emailCodeDigest,matchesEmailCode,EMAIL_OTP_ATTEMPTS,EMAIL_OTP_TTL} from './email-otp.mjs'
const fail=(statusCode,message)=>{throw Object.assign(new Error(message),{statusCode})}
export function normalizeAuthEmail(value){
 if(typeof value!=='string')return ''
 const email=value.trim().toLowerCase()
 return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!email.endsWith('@sms.meditoos.invalid')?email:''
}
const timestamp=()=>Math.floor(Date.now()/1000)
const invalid=()=>fail(400,'کد نامعتبر یا منقضی است.')
const unavailable=()=>fail(503,'ورود ایمیلی موقتاً در دسترس نیست.')
export async function beginEmailAuthChallenge({db,pepper,email,rate,send,time=timestamp()}){
 email=normalizeAuthEmail(email);if(!email)fail(400,'ایمیل معتبر وارد کنید.')
 if(!validEmailPepper(pepper))unavailable()
 // No account lookup until possession of the email is proved: uniform delivery for known and unknown addresses.
 if(!await rate('ip')||!await rate('email',email)||!await rate('global'))fail(429,'لطفاً کمی بعد دوباره تلاش کنید.')
 const fresh=newEmailCode(),digest=emailCodeDigest(pepper,'auth',0,email,fresh.id,fresh.code)
 await db.prepare('DELETE FROM customer_email_auth_codes WHERE expires_at<=?').bind(time).run()
 const issued=await db.prepare("INSERT INTO customer_email_auth_codes(email,challenge_id,digest,expires_at,created_at,delivered,attempts,claim) VALUES(?,?,?,?,?,0,0,NULL) ON CONFLICT(email) DO UPDATE SET challenge_id=excluded.challenge_id,digest=excluded.digest,expires_at=excluded.expires_at,created_at=excluded.created_at,delivered=0,attempts=0,claim=NULL WHERE customer_email_auth_codes.created_at<=? RETURNING challenge_id").bind(email,fresh.id,digest,time+EMAIL_OTP_TTL,time,time-60).first()
 if(!issued)fail(429,'برای دریافت دوباره کد کمی صبر کنید.')
 try{await send(email,fresh.code);await db.prepare('UPDATE customer_email_auth_codes SET delivered=1 WHERE email=? AND challenge_id=? AND digest=? AND claim IS NULL').bind(email,fresh.id,digest).run()}
 catch{await db.prepare('DELETE FROM customer_email_auth_codes WHERE email=? AND challenge_id=? AND digest=?').bind(email,fresh.id,digest).run();unavailable()}
 return {challengeId:fresh.id,expiresIn:EMAIL_OTP_TTL,retryAfter:60}
}
export async function finishEmailAuthChallenge({db,pepper,email,challengeId,code,rate,time=timestamp()}){
 email=normalizeAuthEmail(email);const otp=normalizeEmailCode(code)
 if(!email||!otp||typeof challengeId!=='string'||!/^[a-f0-9-]{36}$/i.test(challengeId)||!validEmailPepper(pepper))invalid()
 if(!await rate('finish'))invalid()
 const attempt=await db.prepare("UPDATE customer_email_auth_codes SET attempts=attempts+1 WHERE email=? AND challenge_id=? AND delivered=1 AND expires_at>? AND attempts<? AND claim IS NULL RETURNING digest").bind(email,challengeId,time,EMAIL_OTP_ATTEMPTS).first()
 if(!attempt||!matchesEmailCode(attempt.digest,emailCodeDigest(pepper,'auth',0,email,challengeId,otp)))invalid()
 const claim=randomBytes(24).toString('hex'),salt=randomUUID(),token=randomBytes(32).toString('hex')
 const marker="EXISTS(SELECT 1 FROM customer_email_auth_codes c WHERE c.email=? AND c.challenge_id=? AND c.claim=?)"
 const proof="(EXISTS(SELECT 1 FROM customer_email_verified v WHERE v.user_id=u.id AND v.email=u.email AND v.verified_at>0) OR EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id AND g.email=u.email))"
 const name=email.split('@')[0].slice(0,100)
 const [take,,verify,session]=await db.batch([
  db.prepare("UPDATE customer_email_auth_codes SET claim=? WHERE email=? AND challenge_id=? AND digest=? AND expires_at>? AND delivered=1 AND claim IS NULL").bind(claim,email,challengeId,attempt.digest,time),
  db.prepare("INSERT INTO users(name,email,password_hash,salt,role) SELECT ?,?,'!',?,'customer' WHERE "+marker+" ON CONFLICT(email) DO NOTHING").bind(name,email,salt,email,challengeId,claim),
  db.prepare("INSERT INTO customer_email_verified(user_id,email,verified_at) SELECT u.id,u.email,? FROM users u WHERE u.email=? AND u.salt=? AND u.password_hash='!' AND u.role='customer' AND "+marker+" ON CONFLICT(user_id) DO NOTHING").bind(time,email,salt,email,challengeId,claim),
  db.prepare("INSERT INTO sessions(token,user_id,expires_at) SELECT ?,u.id,datetime('now','+7 days') FROM users u WHERE u.email=? AND u.role='customer' AND "+proof+" AND "+marker).bind(token,email,email,challengeId,claim)
 ])
 if(take.meta.changes!==1)invalid()
 // Prevent silent takeover of an old unverified email/password account or any admin row.
 if(session.meta.changes!==1)fail(409,'برای ادامه با روش ورود قبلی حساب وارد شوید و ایمیل خود را تأیید کنید.')
 const user=await db.prepare("SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND u.role='customer'").bind(token).first()
 if(!user)unavailable()
 return {user,token,created:verify.meta.changes===1}
}
