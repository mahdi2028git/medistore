import {Buffer} from 'node:buffer'
const validKey=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(value)
export function mailjetPilotSender(env,sendRequest=fetch){
 const key=env.MAILJET_API_KEY, secret=env.MAILJET_SECRET_KEY
 if(env.MEDITOOS_CUSTOMER_EMAIL_PROVIDER!=='mailjet'||!validKey(key)||!validKey(secret))return null
 const sandbox=env.MAILJET_PILOT_REAL_DELIVERY!=='1'
 return {async send(message){
  const response=await sendRequest('https://api.mailjet.com/v3.1/send',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'authorization':'Basic '+Buffer.from(key+':'+secret).toString('base64'),'content-type':'application/json','accept':'application/json'},
   body:JSON.stringify({SandboxMode:sandbox,Messages:[{From:{Email:message.from,Name:'Meditoos'},To:[{Email:message.to}],Subject:message.subject,TextPart:message.text,TrackClicks:'disabled',TrackOpens:'disabled'}]})
  })
  if(response.status!==200)throw Error('Email provider did not accept the message')
  const result=await response.json()
  if(result.Messages?.length!==1||result.Messages[0]?.Status!=='success')throw Error('Email provider did not accept the message')
 }}
}
