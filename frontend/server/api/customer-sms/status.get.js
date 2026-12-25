import { smsRuntime } from '../../utils/customer-otp-event.js'
import { runArmedSmsCreditProbe,runArmedSmsSendProbe } from '../../utils/customer-otp-core.js'
export default defineEventHandler(async event=>{
 const cfg=smsRuntime(event),env=event.context.cloudflare?.env
 // One-shot diagnostic armed solely by deployment operator. Response is unchanged;
 // no raw provider response, credit amount, recipient, or identifier is exposed to visitors.
 if(cfg&&env?.MEDITOOS_SMS_CREDIT_PROBE_ID){
  const job=runArmedSmsCreditProbe({db:env.DB,config:cfg,probeId:env.MEDITOOS_SMS_CREDIT_PROBE_ID})
  const ctx=event.context.cloudflare?.context
  if(typeof ctx?.waitUntil==='function')ctx.waitUntil(job)
  else await job
 }
 if(cfg&&env?.MEDITOOS_SMS_SEND_PROBE_ID&&env?.MEDITOOS_SMS_TEST_MOBILE){
  const job=runArmedSmsSendProbe({db:env.DB,config:cfg,probeId:env.MEDITOOS_SMS_SEND_PROBE_ID,testMobile:env.MEDITOOS_SMS_TEST_MOBILE})
  const ctx=event.context.cloudflare?.context
  if(typeof ctx?.waitUntil==='function')ctx.waitUntil(job)
  else await job
 }
 return {enabled:!!cfg,resetEnabled:!!cfg?.resetEnabled}
})
