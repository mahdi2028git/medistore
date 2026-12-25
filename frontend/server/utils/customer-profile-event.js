import {currentUser,getDB} from './db'
import {getProfile,saveProfile,ProfileError} from './customer-profile-core.mjs'
import {beginProfileEmail,completeProfileEmail,emailPrivate,emailPilotEnabled,emailPublicEnabled} from './customer-email-pilot'
export async function readCustomerProfile(event){
 emailPrivate(event)
 const profile=await getProfile(getDB(event),await currentUser(event))
 return {...profile,emailAvailable:emailPilotEnabled(event)&&emailPublicEnabled(event)}
}
export async function writeCustomerProfile(event){
 emailPrivate(event)
 if(getHeader(event,'origin')!=='https://meditoos.ir'||!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type')||''))throw createError({statusCode:403,message:'مبدأ درخواست معتبر نیست.'})
 const length=Number(getHeader(event,'content-length')||0)
 if(length>4096)throw createError({statusCode:413,message:'حجم درخواست زیاد است.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>4096)throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
 let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 const user=await currentUser(event)
 if(user?.role!=='customer')throw createError({statusCode:401,message:'ابتدا وارد حساب مشتری شوید.'})
 if(body?.action==='save')return saveProfile(getDB(event),user,body)
 if(body?.action==='send-email')return beginProfileEmail(event,body)
 if(body?.action==='verify-email')return completeProfileEmail(event,body)
 throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
}
export function translateProfile(error){if(error instanceof ProfileError)throw createError({statusCode:error.statusCode,message:error.message});if(error.statusCode)throw error;throw createError({statusCode:503,message:'تکمیل حساب موقتاً در دسترس نیست.'})}
