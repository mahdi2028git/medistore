import { smsConfig, SmsFlowError } from './customer-otp-core.js'
import { getDB, currentUser, verifyPassword } from './db.js'

export function smsRuntime(event){
 setHeader(event,'Cache-Control','private, no-store')
 return smsConfig(event.context.cloudflare?.env)
}
export async function smsRequest(event){
 const config=smsRuntime(event)
 if(!config)throw createError({statusCode:503,message:'ورود پیامکی هنوز فعال نیست.'})
 const origin=getRequestURL(event).origin
 if(getRequestHeader(event,'origin')!==origin)throw createError({statusCode:403,message:'مبدأ درخواست معتبر نیست.'})
 if(!/^application\/json(?:;|$)/i.test(getRequestHeader(event,'content-type')||''))throw createError({statusCode:415,message:'درخواست معتبر نیست.'})
 if(Number(getRequestHeader(event,'content-length')||0)>4096)throw createError({statusCode:413,message:'حجم درخواست معتبر نیست.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>4096)throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 if(!body||typeof body!=='object'||Array.isArray(body)||!['auth','link','reset'].includes(body.purpose))throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
 return {db:getDB(event),config,body}
}
export async function linkActor(event,db,password,requirePassword){
 const u=await currentUser(event)
 if(u?.role!=='customer'||u.email.endsWith('@sms.meditoos.invalid'))throw createError({statusCode:403,message:'ابتدا با حساب ایمیلی مشتری وارد شوید.'})
 if(requirePassword){
  if(typeof password!=='string'||!password||password.length>128)throw createError({statusCode:400,message:'رمز فعلی حسابتان را وارد کنید.'})
  const row=await db.prepare("SELECT salt,password_hash FROM users WHERE id=? AND role='customer'").bind(u.id).first()
  if(!row||!await verifyPassword(password,row.salt,row.password_hash))throw createError({statusCode:403,message:'رمز فعلی حساب درست نیست.'})
 }
 return u.id
}
export function translateSms(error){
 if(error instanceof SmsFlowError)throw createError({statusCode:error.statusCode,message:error.message})
 if(error.statusCode)throw error
 throw createError({statusCode:503,message:'ورود پیامکی موقتاً در دسترس نیست.'})
}
