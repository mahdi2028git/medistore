const endpoint='https://api.resend.com/emails'
const senderOk=x=>x==='onboarding@resend.dev'||/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*meditoos\.ir$/i.test(x)
export function resendPilotSender(env,send=fetch){
 const key=env.RESEND_API_KEY
 const from=typeof env.RESEND_FROM==='string'?env.RESEND_FROM.trim().toLowerCase():''
 if(env.RESEND_PILOT_REAL_DELIVERY!=='1'||typeof key!=='string'||!/^re_[a-zA-Z0-9_-]+$/.test(key)||!senderOk(from))return null
 return {async send(message){
  const res=await send(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text})})
  if(!res.ok)throw Error('Resend rejected delivery')
  const result=await res.json()
  if(typeof result?.id!=='string'||!result.id)throw Error('Resend did not accept delivery')
 }}
}
