import {emailTransportConfig,quota as emailQuota,emailPrivate,recordEmailDelivery} from './customer-email-pilot.js'
import {validEmailPepper,emailCodeHtml} from './email-otp.mjs'
import {beginEmailAuthChallenge,finishEmailAuthChallenge} from './customer-email-auth-core.mjs'
import {getDB,publicUser} from './db.js'
export function emailAuthEnabled(event){return emailTransportConfig(event)?.publicAccess===true&&validEmailPepper(event.context.cloudflare?.env?.SMSIR_OTP_PEPPER)}
function context(event){
 emailPrivate(event)
 if(getHeader(event,'origin')!=='https://meditoos.ir'||!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type')||''))throw createError({statusCode:403,message:'مبدأ درخواست معتبر نیست.'})
 const transport=emailTransportConfig(event),pepper=event.context.cloudflare?.env?.SMSIR_OTP_PEPPER
 if(!transport?.publicAccess||!validEmailPepper(pepper))throw createError({statusCode:503,message:'ورود ایمیلی موقتاً در دسترس نیست.'})
 const db=getDB(event),ip=getHeader(event,'CF-Connecting-IP')||'shared'
 const rate=(kind,email)=>kind==='ip'?emailQuota(db,'ip:'+ip,15):kind==='email'?emailQuota(db,'auth-email:'+email,4):kind==='global'?emailQuota(db,'public-resend',70,86400):emailQuota(db,'otp-finish-ip:'+ip,30)
 return {db,pepper,rate,transport}
}
export async function startCustomerEmailAuth(event,body){
 const ctx=context(event),{db,transport}=ctx
 try{
  return await beginEmailAuthChallenge({...ctx,email:body?.email,send:async(email,code)=>{
   try{const result=await transport.binding.send({from:'noreply@notify.meditoos.ir',to:email,subject:'کد ورود مدیتوس',text:'کد ورود مدیتوس: '+code+'\nکد تا ۱۵ دقیقه معتبر است. اگر این درخواست را ثبت نکرده‌اید، پیام را نادیده بگیرید.',html:emailCodeHtml('auth',code)});await recordEmailDelivery(db,'auth',transport.provider,result)}
   catch(error){await recordEmailDelivery(db,'auth',transport.provider,null,error);throw error}
  }})
 }catch(e){if(e?.statusCode)throw createError({statusCode:e.statusCode,message:e.message});throw createError({statusCode:503,message:'ورود ایمیلی موقتاً در دسترس نیست.'})}
}
export async function verifyCustomerEmailAuth(event,body){
 const ctx=context(event)
 try{
  const {user,token}=await finishEmailAuthChallenge({...ctx,email:body?.email,code:body?.code,challengeId:body?.challengeId})
  setCookie(event,'medisession',token,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:604800})
  return {user:publicUser(user)}
 }catch(e){if(e?.statusCode)throw createError({statusCode:e.statusCode,message:e.message});throw createError({statusCode:503,message:'ورود ایمیلی موقتاً در دسترس نیست.'})}
}
