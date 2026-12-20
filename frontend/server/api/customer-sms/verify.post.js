import { accountForMobile,consumeChallenge,linkMobile,finishSmsReset } from '../../utils/customer-otp-core.js'
import { smsRequest,linkActor,translateSms } from '../../utils/customer-otp-event.js'
import { createSession, passwordHash } from '../../utils/db.js'
export default defineEventHandler(async event=>{
 try{
  const args=await smsRequest(event)
  const {challengeId,code,purpose,register,name}=args.body
  if(purpose==='reset')return await finishSmsReset({...args,id:challengeId,code,password:args.body.password,hashPassword:passwordHash})
  const userId=purpose==='link'?await linkActor(event,args.db,null,false):null
  if(purpose==='auth'&&register===true&&(typeof name!=='string'||name.trim().length<2||name.length>100))throw createError({statusCode:400,message:'نام کامل را وارد کنید.'})
  const mobile=await consumeChallenge({...args,id:challengeId,code,purpose,userId})
  if(purpose==='link')return await linkMobile(args.db,mobile,userId)
  return await createSession(event,await accountForMobile(args.db,mobile,name,register===true))
 }catch(e){translateSms(e)}
})
