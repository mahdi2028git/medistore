import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {mailjetPilotSender} from '../server/utils/customer-email-mailjet.js'
import {resendPilotSender} from '../server/utils/customer-email-resend.js'
import {gmailPilotSender,GMAIL_SEND_SCOPE,gmailRawMessage} from '../server/utils/customer-email-gmail.js'
import {createHash,randomBytes} from 'node:crypto'
import {normalizeEmailCode,validEmailPepper,newEmailCode,emailCodeDigest,matchesEmailCode,EMAIL_OTP_ATTEMPTS,EMAIL_OTP_TTL,emailCodeHtml} from '../server/utils/email-otp.mjs'
const source=readFileSync(new URL('../server/utils/customer-email-pilot.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
const schema=readFileSync(new URL('../../backend/migrations/customer-email-pilot.sql',import.meta.url),'utf8')+readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8').split('\n').filter(l=>/^CREATE TABLE IF NOT EXISTS customer_email_(codes|delivery_diagnostics)\(/.test(l)).join('\n')
function setup(resendForTest=resendPilotSender,gmailForTest=gmailPilotSender){
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,role TEXT,password_hash TEXT,salt TEXT); CREATE TABLE sessions(user_id INTEGER); INSERT INTO users VALUES (1,'pilot@example.com','customer','old','salt'),(2,'other@example.com','customer','old','salt'); INSERT INTO sessions VALUES (1),(2);"+schema)
 const wrap=(sql,vals=[])=>({bind:(...v)=>wrap(sql,v),first:async()=>sqlite.prepare(sql).get(...vals),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...vals).changes)}})})
 const db={prepare:sql=>wrap(sql),batch:async list=>{
  const results=[]
  sqlite.exec('BEGIN')
  try{for(const p of list)results.push(await p.run());sqlite.exec('COMMIT');return results}
  catch(e){sqlite.exec('ROLLBACK');throw e}
 }}
 const exports=Function('createHash','randomBytes','getDB','currentUser','passwordHash','createError','setHeader','getHeader','mailjetPilotSender','resendPilotSender','gmailPilotSender','normalizeEmailCode','validEmailPepper','newEmailCode','emailCodeDigest','matchesEmailCode','EMAIL_OTP_ATTEMPTS','EMAIL_OTP_TTL','emailCodeHtml',source+';return {beginEmail,finishEmail,emailPilotEnabled,emailPublicEnabled}')(createHash,randomBytes,()=>db,e=>e.user,async p=>'hashed:'+p,e=>Object.assign(new Error(e.statusMessage),e),()=>{},(e,k)=>k==='origin'?(e.origin||'https://meditoos.ir'):k==='content-type'?(e.type||'application/json'):'203.0.113.1',mailjetPilotSender,resendForTest,gmailForTest,normalizeEmailCode,validEmailPepper,newEmailCode,emailCodeDigest,matchesEmailCode,EMAIL_OTP_ATTEMPTS,EMAIL_OTP_TTL,emailCodeHtml)
 const sent=[], event={user:{id:1,email:'pilot@example.com',role:'customer'},context:{cloudflare:{env:{MEDITOOS_CUSTOMER_EMAIL_PILOT:'pilot@example.com',MEDITOOS_CUSTOMER_EMAIL_ENABLED:'1',CUSTOMER_EMAIL:{send:async m=>sent.push(m)}}}}}
 const last=()=>new URLSearchParams(new URL(sent.at(-1).text.split('\n')[1]).hash.slice(1)).get('token')
 return {...exports,sqlite,event,sent,last}
}
test('default off and non-pilot reset respond without delivery',async()=>{
 const x=setup()
 delete x.event.context.cloudflare.env.MEDITOOS_CUSTOMER_EMAIL_ENABLED
 assert.equal(x.emailPilotEnabled(x.event),false)
 await assert.rejects(x.beginEmail(x.event,{purpose:'reset',email:'pilot@example.com'}),{statusCode:503})
 x.event.context.cloudflare.env.MEDITOOS_CUSTOMER_EMAIL_ENABLED='1'
 assert.deepEqual(await x.beginEmail(x.event,{purpose:'reset',email:'other@example.com'}),{ok:true})
 assert.deepEqual(await x.beginEmail(x.event,{purpose:'reset',email:'pilot@example.com'}),{ok:true})
 assert.equal(x.sent.length,0)
})
test('verification stays account-bound; reset invalidates sessions once',async()=>{
 const x=setup()
 await x.beginEmail(x.event,{purpose:'verify'})
 const verify=x.last()
 const wrong={...x.event,user:{id:2,email:'other@example.com',role:'customer'}}
 await assert.rejects(x.finishEmail(wrong,{purpose:'verify',token:verify}),{statusCode:400})
 await x.finishEmail(x.event,{purpose:'verify',token:verify})
 await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:verify}),{statusCode:400})
 await x.beginEmail({...x.event,user:null},{purpose:'reset',email:'pilot@example.com'})
 const token=x.last()
 await x.finishEmail({...x.event,user:null},{purpose:'reset',token,password:'safe-test-1234'})
 assert.equal(x.sqlite.prepare('SELECT password_hash FROM users WHERE id=1').get().password_hash,'hashed:safe-test-1234')
 assert.deepEqual(x.sqlite.prepare('SELECT user_id FROM sessions').all().map(row=>row.user_id),[2])
 await assert.rejects(x.finishEmail(x.event,{purpose:'reset',token,password:'safe-test-4567'}),{statusCode:400})
})
test('failed delivery leaves no redeemable challenge and cap stops new sends',async()=>{
 const x=setup()
 const env=x.event.context.cloudflare.env
 env.CUSTOMER_EMAIL.send=async()=>{throw Error('offline')}
 await x.beginEmail(x.event,{purpose:'verify'})
 assert.equal(x.sqlite.prepare('SELECT count(*) n FROM customer_email_challenges').get().n,0)
 env.CUSTOMER_EMAIL.send=async m=>x.sent.push(m)
 for(let i=0;i<5;i++)await x.beginEmail(x.event,{purpose:'verify'})
 assert.equal(x.sent.length,3)
 x.sqlite.prepare('UPDATE customer_email_challenges SET expires_at=0').run()
 await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:x.last()}),{statusCode:400})
})


test('Mailjet adapter is opt-in, defaults to sandbox and disables tracking',async()=>{
 const config={MEDITOOS_CUSTOMER_EMAIL_PROVIDER:'mailjet',MAILJET_API_KEY:'fake_api_key_123456',MAILJET_SECRET_KEY:'fake_secret_key_123'}
 assert.equal(mailjetPilotSender({...config,MAILJET_SECRET_KEY:''}),null)
 const msg={from:'noreply@notify.meditoos.ir',to:'pilot@example.com',subject:'test',text:'Enter code in form'}
 const sender=mailjetPilotSender(config,async(url,r)=>{
  assert.equal(url,'https://api.mailjet.com/v3.1/send')
  assert.equal(r.redirect,'error')
  assert.equal(r.headers.authorization,'Basic '+Buffer.from(config.MAILJET_API_KEY+':'+config.MAILJET_SECRET_KEY).toString('base64'))
  const data=JSON.parse(r.body)
  assert.equal(data.SandboxMode,true)
  assert.deepEqual(data.Messages[0].To,[{Email:msg.to}])
  assert.equal(data.Messages[0].TextPart,msg.text)
  assert.equal(data.Messages[0].TrackClicks,'disabled')
  assert.equal(data.Messages[0].TrackOpens,'disabled')
  return {status:200,json:async()=>({Messages:[{Status:'success'}]})}
 })
 await sender.send(msg)
 await assert.rejects(mailjetPilotSender(config,async()=>({status:200,json:async()=>({Messages:[{Status:'error'}]})})).send(msg))
})

test('foreign origin and non-JSON cannot start or consume email challenges',async()=>{
 const x=setup()
 await assert.rejects(x.beginEmail({...x.event,origin:'https://example.com'},{purpose:'verify'}),{statusCode:403})
 await assert.rejects(x.finishEmail({...x.event,type:'text/plain'},{purpose:'verify',token:'a'.repeat(64)}),{statusCode:403})
 assert.equal(x.sent.length,0)
})

test('Resend requires an explicit pilot flag and never follows redirects',async()=>{
 const config={RESEND_FROM:'noreply@account.meditoos.ir',RESEND_API_KEY:'re_example_mock_only',RESEND_PILOT_REAL_DELIVERY:'1'}
 const msg={from:'ignored@example.com',to:'pilot@example.com',subject:'test',text:'Enter code in form'}
 assert.equal(resendPilotSender({...config,RESEND_PILOT_REAL_DELIVERY:'0'}),null)
 assert.equal(resendPilotSender({...config,RESEND_FROM:'noreply@example.com'}),null)
 const sender=resendPilotSender(config,async(url,r)=>{
  assert.equal(url,'https://api.resend.com/emails')
  assert.equal(r.redirect,'manual')
  assert.equal(r.headers.authorization,'Bearer '+config.RESEND_API_KEY)
  assert.deepEqual(JSON.parse(r.body),{from:config.RESEND_FROM,to:[msg.to],subject:msg.subject,text:msg.text})
  return {ok:true,json:async()=>({id:'stub-id'})}
 })
 await sender.send(msg)
 await assert.rejects(resendPilotSender(config,async()=>({ok:false})).send(msg))
 await assert.rejects(resendPilotSender(config,async()=>({ok:true,json:async()=>({})})).send(msg))
})

test('general recovery stays off without distinct switch and branded sender',async()=>{
 const delivered=[]
 const x=setup(()=>({send:async m=>delivered.push(m)}))
 const env=x.event.context.cloudflare.env
 env.MEDITOOS_CUSTOMER_EMAIL_PROVIDER='resend'
 const signed={...x.event,user:{id:2,email:'other@example.com',role:'customer'}}
 await x.beginEmail(signed,{purpose:'verify'})
 assert.equal(delivered.length,0)
 env.MEDITOOS_CUSTOMER_EMAIL_PUBLIC_ENABLED='1'
 env.RESEND_FROM='onboarding@resend.dev'
 assert.equal(x.emailPublicEnabled(x.event),false)
 await x.beginEmail(signed,{purpose:'verify'})
 assert.equal(delivered.length,0)
 env.RESEND_FROM='noreply@meditoos.ir'
 assert.equal(x.emailPublicEnabled(x.event),true)
 await x.beginEmail(signed,{purpose:'verify'})
 assert.equal(delivered[0].to,'other@example.com')
 await x.beginEmail({...signed,user:null},{purpose:'reset',email:'other@example.com'})
 assert.equal(delivered.length,1,'an unverified address cannot be used for recovery')
})

test('Resend errors report only whitelisted categories without raw provider data',async()=>{
 const config={RESEND_FROM:'noreply@account.meditoos.ir',RESEND_API_KEY:'re_example_mock_only',RESEND_PILOT_REAL_DELIVERY:'1'}
 const msg={to:'pilot@example.com',subject:'test',text:'Sensitive placeholder'}
 const failWith=async(fn,category)=>assert.rejects(resendPilotSender(config,fn).send(msg),err=>err.deliveryCategory===category&&err.message==='Email delivery not accepted'&&err.cause===undefined)
 await failWith(async()=>{throw Error('sensitive raw data')},'network_failure')
 await failWith(async()=>{throw Object.assign(Error('sensitive raw data'),{name:'TimeoutError'})},'network_timeout')
 await failWith(async()=>({ok:false,status:403,json:async()=>{throw Error('must not read error body')}}),'provider_authorization')
 await failWith(async()=>({ok:false,status:429}),'provider_throttled')
 await failWith(async()=>({ok:true,json:async()=>{throw Error('sensitive raw data')}}),'provider_invalid_json')
 await failWith(async()=>({ok:true,json:async()=>({unrelated:'sensitive raw data'})}),'provider_missing_receipt')
})

test('expired verification and reset cannot change the customer, unknown recovery has identical response',async()=>{
 const x=setup()
 await x.beginEmail(x.event,{purpose:'verify'})
 const first=x.last()
 x.sqlite.exec('UPDATE customer_email_challenges SET expires_at=0')
 await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:first}),{statusCode:400})
 await x.beginEmail(x.event,{purpose:'verify'})
 await x.finishEmail(x.event,{purpose:'verify',token:x.last()})
 const guest={...x.event,user:null}
 const start=email=>x.beginEmail(guest,{purpose:'reset',email})
 assert.deepEqual(await start('missing@example.com'),await start('pilot@example.com'))
 const token=x.last()
 const before=x.sqlite.prepare('SELECT password_hash FROM users WHERE id=1').get()
 x.sqlite.exec('UPDATE customer_email_challenges SET expires_at=0')
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token,password:'safe-test-1234'}),{statusCode:400})
 assert.deepEqual(x.sqlite.prepare('SELECT password_hash FROM users WHERE id=1').get(),before)
})

const gmailConfig={MEDITOOS_GMAIL_CLIENT_ID:'dedicated.apps.googleusercontent.com',MEDITOOS_GMAIL_CLIENT_SECRET:'fake-secret-long',MEDITOOS_GMAIL_REFRESH_TOKEN:'fake-refresh-long',MEDITOOS_GMAIL_FROM:'transactional@gmail.com',MEDITOOS_GMAIL_REAL_DELIVERY:'1'}
test('Gmail is opt-in, separate from Google login, and sends only bounded UTF-8 MIME',async()=>{
 const msg={to:'pilot@example.com',subject:'تأیید ایمیل مدیتوس',text:'کد نمونه ۱۲۳'}
 for(const env of [{...gmailConfig,MEDITOOS_GMAIL_REAL_DELIVERY:'0'},{...gmailConfig,MEDITOOS_GMAIL_REFRESH_TOKEN:''},{...gmailConfig,MEDITOOS_GOOGLE_CLIENT_ID:gmailConfig.MEDITOOS_GMAIL_CLIENT_ID}])assert.equal(gmailPilotSender(env),null)
 const calls=[]
 const adapter=gmailPilotSender(gmailConfig,async(url,r)=>{
  calls.push(url)
  assert.equal(r.redirect,'error')
  if(calls.length===1){
   assert.equal(url,'https://oauth2.googleapis.com/token')
   assert.equal(r.body.get('scope'),GMAIL_SEND_SCOPE)
   assert.equal(r.body.get('refresh_token'),gmailConfig.MEDITOOS_GMAIL_REFRESH_TOKEN)
   return {ok:true,json:async()=>({scope:GMAIL_SEND_SCOPE,token_type:'Bearer',access_token:'fake-access-token'})}
  }
  assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send')
  assert.equal(r.headers.authorization,'Bearer fake-access-token')
  const raw=JSON.parse(r.body).raw
  assert.match(raw,/^[a-zA-Z0-9_-]+$/)
  const mime=Buffer.from(raw,'base64url').toString('utf8')
  assert.match(mime,/From: transactional@gmail.com\r\nTo: pilot@example.com\r\nSubject: =\?UTF-8\?B\?/)
  assert.equal(Buffer.from(mime.split('\r\n\r\n')[1],'base64').toString('utf8'),msg.text)
  return {ok:true,json:async()=>({id:'stub-id'})}
 })
 await adapter.send(msg)
 assert.equal(calls.length,2)
 assert.throws(()=>gmailRawMessage(gmailConfig.MEDITOOS_GMAIL_FROM,{...msg,to:'pilot@example.com\r\nBcc: other@example.com'}))
 assert.throws(()=>gmailRawMessage(gmailConfig.MEDITOOS_GMAIL_FROM,{...msg,subject:'bad\r\nBcc: x'}))
 for(const scope of [undefined,GMAIL_SEND_SCOPE+' https://mail.google.com/']){
  let n=0
  await assert.rejects(gmailPilotSender(gmailConfig,async()=>{n++;return {ok:true,json:async()=>({scope,token_type:'Bearer',access_token:'fake-access-token'})}}).send(msg),{message:'Email delivery not accepted'})
  assert.equal(n,1)
 }
})
test('Gmail remains single-recipient pilot unless independently ready and branded',async()=>{
 const delivered=[],x=setup(resendPilotSender,()=>({send:async m=>delivered.push(m)}))
 const env=x.event.context.cloudflare.env
 Object.assign(env,gmailConfig,{MEDITOOS_CUSTOMER_EMAIL_PROVIDER:'gmail',MEDITOOS_CUSTOMER_EMAIL_PUBLIC_ENABLED:'1'})
 const signed={...x.event,user:{id:2,email:'other@example.com',role:'customer'}}
 assert.equal(x.emailPublicEnabled(x.event),false)
 await x.beginEmail(signed,{purpose:'verify'})
 assert.equal(delivered.length,0)
 await x.beginEmail(x.event,{purpose:'verify'})
 assert.equal(delivered[0].to,'pilot@example.com')
 env.MEDITOOS_GMAIL_PUBLIC_READY='1'
 assert.equal(x.emailPublicEnabled(x.event),false)
 env.MEDITOOS_GMAIL_FROM='noreply@meditoos.ir'
 assert.equal(x.emailPublicEnabled(x.event),true)
 await x.beginEmail(signed,{purpose:'verify'})
 assert.equal(delivered[1].to,'other@example.com')
 await x.beginEmail({...signed,user:null},{purpose:'reset',email:'other@example.com'})
 assert.equal(delivered.length,2)
})

test('short email verification and reset code is HMAC-bound and copyable; wrong attempts and replay denied',async()=>{
 const x=setup(),env=x.event.context.cloudflare.env
 env.SMSIR_OTP_PEPPER='cd'.repeat(32)
 await x.beginEmail(x.event,{purpose:'verify'})
 const message=x.sent[0],code=message.text.match(/\n\n([0-9]{6})\n\n/)[1]
 assert.match(message.html,new RegExp('>'+code+'<'));assert(!message.subject.includes(code));assert(!message.html.includes('<script'))
 const row=x.sqlite.prepare("SELECT * FROM customer_email_codes WHERE purpose='verify'").get()
 assert.notEqual(row.digest,createHash('sha256').update(code).digest('hex'))
 assert.equal(row.digest,emailCodeDigest(env.SMSIR_OTP_PEPPER,'verify',1,'pilot@example.com',row.challenge_id,code))
 assert.equal(row.delivered,1)
 await assert.rejects(x.finishEmail({...x.event,user:{id:2,email:'other@example.com',role:'customer'}},{purpose:'verify',token:code}),{statusCode:400})
 const wrong=code==='000000'?'000001':'000000'
 for(let i=0;i<5;i++)await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:wrong}),{statusCode:400})
 assert.equal(x.sqlite.prepare("SELECT attempts FROM customer_email_codes WHERE purpose='verify'").get().attempts,5)
 await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:code}),{statusCode:400})
 x.sqlite.prepare("UPDATE customer_email_codes SET created_at=0 WHERE purpose='verify'").run()
 await x.beginEmail(x.event,{purpose:'verify'})
 const fresh=x.sent[1].text.match(/\n\n([0-9]{6})\n\n/)[1],persian=fresh.replace(/[0-9]/g,n=>'۰۱۲۳۴۵۶۷۸۹'[+n])
 await x.finishEmail(x.event,{purpose:'verify',token:persian})
 await assert.rejects(x.finishEmail(x.event,{purpose:'verify',token:fresh}),{statusCode:400})
 const guest={...x.event,user:null}
 await x.beginEmail(guest,{purpose:'reset',email:'pilot@example.com'})
 const reset=x.sent[2].text.match(/\n\n([0-9]{6})\n\n/)[1]
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token:reset,email:'other@example.com',password:'safe-test-1234',confirmPassword:'safe-test-1234'}),{statusCode:400})
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token:reset,email:'pilot@example.com',password:'safe-test-1234'}),{statusCode:400})
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token:reset,email:'pilot@example.com',password:'safe-test-1234',confirmPassword:'safe-test-1235'}),{statusCode:400})
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token:reset,email:'pilot@example.com',password:'12345678',confirmPassword:'12345678'}),{statusCode:400})
 assert.equal(x.sqlite.prepare("SELECT attempts FROM customer_email_codes WHERE purpose='reset'").get().attempts,0)
 await x.finishEmail(guest,{purpose:'reset',token:reset,email:'pilot@example.com',password:'test-1234',confirmPassword:'test-1234'})
 assert.equal(x.sqlite.prepare('SELECT password_hash FROM users WHERE id=1').get().password_hash,'hashed:test-1234')
 await assert.rejects(x.finishEmail(guest,{purpose:'reset',token:reset,email:'pilot@example.com',password:'safe-test-5678',confirmPassword:'safe-test-5678'}),{statusCode:400})
})
