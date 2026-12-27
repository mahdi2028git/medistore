import {getDB,verifyPassword,createSession} from '../../utils/db.js'
import {verifyLinkedPhonePassword} from '../../utils/customer-phone-password.js'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 if(getRequestHeader(event,'origin')!=='https://meditoos.ir'||!/^application\/json(?:;|$)/i.test(getRequestHeader(event,'content-type')||''))throw createError({statusCode:403,message:'مبدأ درخواست معتبر نیست.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>2048)throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
 let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 try{
  const {user,credential}=await verifyLinkedPhonePassword({db:getDB(event),pepper:event.context.cloudflare?.env?.SMSIR_OTP_PEPPER,phone:body?.phone,password:body?.password,ip:getRequestHeader(event,'cf-connecting-ip')||'',verifyPassword})
  return await createSession(event,user,credential)
 }catch(e){if(e?.statusCode)throw createError({statusCode:e.statusCode,message:e.message});throw createError({statusCode:503,message:'ورود با شماره و رمز موقتاً در دسترس نیست.'})}
})
