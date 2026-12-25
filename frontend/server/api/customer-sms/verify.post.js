import { accountForMobile,consumeChallenge,linkMobile,finishSmsReset } from '../../utils/customer-otp-core.js'
import { smsRequest,linkActor,translateSms } from '../../utils/customer-otp-event.js'
import { createSession, passwordHash } from '../../utils/db.js'
export default defineEventHandler(async event=>{
 try{
  const args=await smsRequest(event)
  const {challengeId,code,purpose}=args.body
  if(purpose==='reset')return await finishSmsReset({...args,id:challengeId,code,password:args.body.password,hashPassword:passwordHash})
  const userId=purpose==='link'?await linkActor(event,args.db,null,false):null
  const mobile=await consumeChallenge({...args,id:challengeId,code,purpose,userId})
  if(purpose==='link')return await linkMobile(args.db,mobile,userId)
  return await createSession(event,await accountForMobile(args.db,mobile,'',true))
 }catch(e){translateSms(e)}
})
