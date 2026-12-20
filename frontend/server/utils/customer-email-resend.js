const endpoint='https://api.resend.com/emails'
const categoryForStatus=status=>status===401||status===403?'provider_authorization':status===429?'provider_throttled':status>=500?'provider_unavailable':status>=400&&status<500?'provider_request_rejected':'provider_unexpected_status'
function deliveryFailure(category){
 const e=new Error('Email delivery not accepted')
 e.deliveryCategory=category
 return e
}
const senderOk=x=>x==='onboarding@resend.dev'||/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*meditoos\.ir$/i.test(x)
export function resendPilotSender(env,send=fetch){
 const key=env.RESEND_API_KEY
 const from=typeof env.RESEND_FROM==='string'?env.RESEND_FROM.trim().toLowerCase():''
 if(env.RESEND_PILOT_REAL_DELIVERY!=='1'||typeof key!=='string'||!/^re_[a-zA-Z0-9_-]+$/.test(key)||!senderOk(from))return null
 return {async send(message){
  let res
  try{res=await send(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text})})}
  catch(e){throw deliveryFailure(e?.name==='TimeoutError'||e?.name==='AbortError'?'network_timeout':'network_failure')}
  if(!res.ok)throw deliveryFailure(categoryForStatus(res.status))
  let result
  try{result=await res.json()}catch{throw deliveryFailure('provider_invalid_json')}
  if(typeof result?.id!=='string'||!result.id)throw deliveryFailure('provider_missing_receipt')
 }}
}
