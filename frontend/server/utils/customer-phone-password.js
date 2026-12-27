import {createHmac} from 'node:crypto'
import {mobileNumber} from './customer-otp-core.js'
const fail=(statusCode,message)=>Object.assign(Error(message),{statusCode,message})
const validHash=s=>typeof s==='string'&&(/^[a-f0-9]{64}$/.test(s)||/^scrypt-v1:[a-f0-9]{64}$/.test(s))
export async function verifyLinkedPhonePassword({db,pepper,phone,password,ip='',time=Date.now(),verifyPassword}){
 const mobile=mobileNumber(phone)
 if(!mobile||typeof password!=='string'||!password||password.length>128)throw fail(400,'شماره یا رمز عبور معتبر نیست.')
 // Independent of the SMS sender flag; the existing secret and rate table are retained when delivery is disabled.
 if(typeof pepper!=='string'||!/^[a-f0-9]{64}$/i.test(pepper))throw fail(503,'ورود با شماره و رمز فعلاً در دسترس نیست. از ایمیل و رمز استفاده کنید.')
 const now=Math.floor(time/1000),hour=Math.floor(now/3600),expires=(hour+1)*3600
 const rate=(scope,value,max)=>db.prepare("INSERT INTO sms_rate (bucket,expires_at,hits) VALUES (?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits").bind(createHmac('sha256',Buffer.from(pepper,'hex')).update(JSON.stringify(['password-login-v1',scope,value,hour])).digest('hex'),expires,max).first()
 if(!await rate('ip',ip||'unknown',15)||!await rate('phone',mobile,6))throw fail(429,'لطفاً کمی بعد دوباره تلاش کنید.')
 const user=await db.prepare("SELECT u.* FROM sms_customer_phones p JOIN users u ON u.id=p.user_id WHERE p.mobile=? AND u.role='customer'").bind(mobile).first()
 const hasPassword=validHash(user?.password_hash)&&typeof user?.salt==='string'&&!!user.salt
 // Invalid and absent accounts follow the same expensive check and generic response.
 const ok=await verifyPassword(password,hasPassword?user.salt:'meditoos-invalid-credential',hasPassword?user.password_hash:'scrypt-v1:'+'0'.repeat(64))
 if(!hasPassword||!ok)throw fail(401,'شماره یا رمز عبور درست نیست.')
 return {user,credential:{hash:user.password_hash,salt:user.salt,mobile}}
}
