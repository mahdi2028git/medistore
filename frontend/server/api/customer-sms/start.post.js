import { startChallenge,mobileNumber } from '../../utils/customer-otp-core.js'
import { smsRequest,linkActor,translateSms } from '../../utils/customer-otp-event.js'
export default defineEventHandler(async event=>{
 try{
  const args=await smsRequest(event)
  const {phone,purpose,password}=args.body
  const mobile=mobileNumber(phone)
  if(!mobile)throw createError({statusCode:400,message:'شمارهٔ همراه ایران را درست وارد کنید.'})
  const userId=purpose==='link'?await linkActor(event,args.db,password,true):null
  const ctx=event.context.cloudflare?.context
  return await startChallenge({...args,mobile,purpose,userId,ip:getRequestHeader(event,'cf-connecting-ip')||'',waitUntil:ctx?.waitUntil?.bind(ctx)})
 }catch(e){translateSms(e)}
})
