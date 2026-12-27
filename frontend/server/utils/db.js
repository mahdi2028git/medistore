import { pbkdf2, scrypt, timingSafeEqual } from 'node:crypto'
export function getDB(event) {
  const db = event.context.cloudflare?.env?.DB
  if (!db) {
    console.error('Database connection unavailable')
    throw createError({statusCode:503,statusMessage:'Service unavailable',message:'سرویس موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.'})
  }
  return db
}
export function publicUser(user){return {id:user.id,name:user.name,email:user.email.endsWith('@sms.meditoos.invalid')?null:user.email,role:user.role}}
export async function currentUser(event){
  const token=getCookie(event,'medisession')
  if(!token || !/^[a-f0-9]{64}$/.test(token))return null
  return await getDB(event).prepare("SELECT users.id,users.name,users.email,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.expires_at>datetime('now')").bind(token).first()
}
const scryptHash=(password,salt)=>new Promise((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key)))
const legacyHash=(password,salt)=>new Promise((resolve,reject)=>pbkdf2(password,salt,210000,32,'sha256',(err,key)=>err?reject(err):resolve(key)))
export async function passwordHash(password,salt){return 'scrypt-v1:'+ (await scryptHash(password,salt)).toString('hex')}
export async function verifyPassword(password,salt,stored){
 if(typeof stored!=='string')return false
 let expected,actual
 if(/^scrypt-v1:[0-9a-f]{64}$/.test(stored)){expected=Buffer.from(stored.slice(10),'hex');actual=await scryptHash(password,salt)}
 else if(/^[0-9a-f]{64}$/.test(stored)){expected=Buffer.from(stored,'hex');actual=await legacyHash(password,salt)}
 else return false
 return timingSafeEqual(expected,actual)
}
export async function createSession(event,user,verifiedCredential){
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
 const db=getDB(event)
 if(verifiedCredential){
  // A concurrent reset must either delete this session in its own transaction
  // or make this conditional insert affect zero rows.
  const mobile=verifiedCredential.mobile
  const phoneClause=mobile?" AND EXISTS (SELECT 1 FROM sms_customer_phones WHERE user_id=users.id AND mobile=?)":""
  const bindings=[token,user.id,user.email,user.role,verifiedCredential.hash,verifiedCredential.salt,...(mobile?[mobile]:[])]
  const result=await db.prepare("INSERT INTO sessions(token,user_id,expires_at) SELECT ?,id,datetime('now','+7 days') FROM users WHERE id=? AND email=? AND role=? AND password_hash=? AND salt=?"+phoneClause).bind(...bindings).run()
  if(result.meta.changes!==1)throw createError({statusCode:401,statusMessage:'ایمیل یا رمز اشتباه است'})
 }else{
  await db.prepare("INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,datetime('now','+7 days'))").bind(token,user.id).run()
 }
 setCookie(event,'medisession',token,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:604800})
 return {user:publicUser(user)}
}

