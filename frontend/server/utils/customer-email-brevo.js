export function brevoPilotSender(env,sendRequest=fetch){
 const key=env.BREVO_API_KEY
 if(env.MEDITOOS_CUSTOMER_EMAIL_PROVIDER!=='brevo'||typeof key!=='string'||key.trim().length<20||key.length>512)return null
 return {async send(message){
  const response=await sendRequest('https://api.brevo.com/v3/smtp/email',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'api-key':key,'content-type':'application/json','accept':'application/json'},
   body:JSON.stringify({sender:{email:message.from,name:'Meditoos'},to:[{email:message.to}],subject:message.subject,textContent:message.text})
  })
  if(response.status!==201)throw Error('Email provider did not accept the message')
 }}
}
