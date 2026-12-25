import {resendConnectivityProbe} from './customer-email-resend.js'
// Operator-only arm from Worker configuration; no caller input, no sending path.
export async function runArmedResendProbe({db,env,request=fetch,time}){
 const probeId=env?.MEDITOOS_CUSTOMER_EMAIL_PROBE_ID
 if(!db||env?.MEDITOOS_CUSTOMER_EMAIL_PROVIDER!=='resend'||typeof probeId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(probeId))return
 const now=time??Math.floor(Date.now()/1000)
 try{
  const claim=await db.prepare("INSERT INTO customer_email_connectivity_probes(probe_id,created_at,category,domain_verified) VALUES(?,?,'pending','unknown') ON CONFLICT(probe_id) DO NOTHING RETURNING probe_id").bind(probeId,now).first()
  if(!claim)return
  const r=await resendConnectivityProbe(env,request)
  const domain=['yes','no'].includes(r.domainVerified)?r.domainVerified:'unknown'
  await db.prepare("UPDATE customer_email_connectivity_probes SET completed_at=?,category=?,http_status=?,provider_code=?,domain_verified=? WHERE probe_id=?").bind(time??Math.floor(Date.now()/1000),r.category,r.httpStatus,r.providerCode,domain,probeId).run()
  console.warn('customer_email_connectivity_probe',r.category,r.httpStatus,r.providerCode,domain)
 }catch{}
}
