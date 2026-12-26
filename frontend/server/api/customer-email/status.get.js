import {emailPilotEnabled,emailPublicEnabled,emailPrivate} from '../../utils/customer-email-pilot'
import {emailAuthEnabled} from '../../utils/customer-email-auth.js'
import {runArmedResendProbe} from '../../utils/customer-email-probe.mjs'
export default defineEventHandler(async event=>{
 emailPrivate(event)
 const env=event.context.cloudflare?.env
 if(env?.MEDITOOS_CUSTOMER_EMAIL_PROBE_ID){
  const job=runArmedResendProbe({db:env.DB,env})
  const ctx=event.context.cloudflare?.context
  if(typeof ctx?.waitUntil==='function')ctx.waitUntil(job)
  else await job
 }
 return {enabled:emailPilotEnabled(event),publicEnabled:emailPublicEnabled(event),authEnabled:emailAuthEnabled(event)}
})
