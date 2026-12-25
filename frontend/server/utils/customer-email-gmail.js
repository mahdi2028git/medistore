// Gmail transactional transport, separate from customer sign-in. Send-only credentials.
import {Buffer} from 'node:buffer'
const tokenEndpoint='https://oauth2.googleapis.com/token'
const sendEndpoint='https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
export const GMAIL_SEND_SCOPE='https://www.googleapis.com/auth/gmail.send'
const mailbox=x=>typeof x==='string'&&x.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(x)&&!x.endsWith('@sms.meditoos.invalid')
const secret=x=>typeof x==='string'&&x.length>=12&&x.length<=4096&&!/[\s\x00-\x1f\x7f]/.test(x)
const failure=()=>new Error('Email delivery not accepted')
const body64=s=>Buffer.from(s,'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n')??''
export function gmailRawMessage(from,message){
 if(!mailbox(from)||!mailbox(message?.to)||typeof message.subject!=='string'||!message.subject||/[\r\n\x00]/.test(message.subject)||Buffer.byteLength(message.subject,'utf8')>120||typeof message.text!=='string'||Buffer.byteLength(message.text,'utf8')>16384)throw failure()
 // RFC 2047 fold encoded words, without splitting a Unicode code point.
 const words=[];let part='';for(const ch of message.subject){if(Buffer.byteLength(part+ch,'utf8')>39){words.push(part);part=''}part+=ch}if(part)words.push(part)
 const subject=words.map(x=>'=?UTF-8?B?'+Buffer.from(x,'utf8').toString('base64')+'?=').join('\r\n ')
 const mime=['From: '+from,'To: '+message.to,'Subject: '+subject,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',body64(message.text),''].join('\r\n')
 return Buffer.from(mime,'utf8').toString('base64url')
}
export function gmailPilotSender(env,send=fetch){
 const id=env.MEDITOOS_GMAIL_CLIENT_ID,clientSecret=env.MEDITOOS_GMAIL_CLIENT_SECRET,refresh=env.MEDITOOS_GMAIL_REFRESH_TOKEN,from=env.MEDITOOS_GMAIL_FROM
 if(env.MEDITOOS_GMAIL_REAL_DELIVERY!=='1'||!secret(id)||!id.endsWith('.apps.googleusercontent.com')||id===env.MEDITOOS_GOOGLE_CLIENT_ID||!secret(clientSecret)||!secret(refresh)||!mailbox(from))return null
 async function post(url,body,headers){
  let res;try{res=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers,body})}catch{throw failure()}
  if(!res.ok)throw failure()
  try{return await res.json()}catch{throw failure()}
 }
 return {async send(message){
  const raw=gmailRawMessage(from,message)
  const t=await post(tokenEndpoint,new URLSearchParams({client_id:id,client_secret:clientSecret,refresh_token:refresh,grant_type:'refresh_token',scope:GMAIL_SEND_SCOPE}),{'content-type':'application/x-www-form-urlencoded'})
  // Fail closed rather than use a broader authorization. A new send-only grant is required.
  if(t?.scope!==GMAIL_SEND_SCOPE||String(t.token_type).toLowerCase()!=='bearer'||!secret(t.access_token))throw failure()
  const receipt=await post(sendEndpoint,JSON.stringify({raw}),{authorization:'Bearer '+t.access_token,'content-type':'application/json'})
  if(typeof receipt?.id!=='string'||!receipt.id)throw failure()
 }}
}
