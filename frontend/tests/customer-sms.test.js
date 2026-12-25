import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { mobileNumber,normalizedCode,smsConfig,smsIrSend,smsIrCreditProbe,runArmedSmsCreditProbe,runArmedSmsSendProbe,startChallenge,consumeChallenge,accountForMobile,linkMobile,finishSmsReset } from '../server/utils/customer-otp-core.js'
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.exec(readFileSync(new URL('../../backend/migrations/customer-sms-reset.sql',import.meta.url),'utf8'))
 const db={prepare(q){
  const stmt=sql.prepare(q)
  const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)}),exec:()=>stmt.columns().length?{results:stmt.all(...v)}:{meta:stmt.run(...v)}})
  return wrap()
 },async batch(statements){
  sql.exec('BEGIN')
  try{const r=statements.map(x=>x.exec());sql.exec('COMMIT');return r}
  catch(e){sql.exec('ROLLBACK');throw e}
 }}
 const config=smsConfig({MEDITOOS_SMS_ENABLED:'1',SMSIR_TEMPLATE_ID:'999999',SMSIR_CODE_PARAMETER:'Code',SMSIR_API_KEY:'synthetic-test-private-key',SMSIR_OTP_PEPPER:'de'.repeat(32)})
 const mobile='09120000123',ip='192.0.2.1',messages=[]
 const send=async(_c,n,code)=>messages.push({n,code})
 const start=(x={})=>startChallenge({db,config,mobile,ip,time:10810,send,...x})
 const consume=(id,code,x={})=>consumeChallenge({db,config,id,code,time:10811,...x})
 return {sql,db,config,mobile,ip,messages,start,consume}
}
test('only enabled when all config is valid; normalizes Iranian numbers and six digits',()=>{
 assert.equal(smsConfig({SMSIR_TEMPLATE_ID:'123'}),null)
 const f=fixture();assert.equal(f.config.templateId,999999)
 for(const n of ['09121234567','+989121234567','00989121234567','۹۱۲۱۲۳۴۵۶۷','۰۹۱۲-۱۲۳-۴۵۶۷'])assert.equal(mobileNumber(n),'09121234567')
 for(const n of ['','0912','+15674567890','abc09121234567',12])assert.equal(mobileNumber(n),'')
 assert.equal(normalizedCode('۰١۲۳۴۵'),'012345')
 assert.equal(normalizedCode('12345'),'') // Five digits are never an OTP.
 assert.equal(normalizedCode('012345'),'012345') // Six-digit format, not a bypass.
})
test('provider call matches the verified contract and never follows a redirect',async()=>{
 const {config,mobile}=fixture()
 await smsIrSend(config,mobile,'032551',async (url,options)=>{
  assert.equal(url,'https://api.sms.ir/v1/send/verify')
  assert.equal(options.redirect,'manual')
  assert.equal(options.headers['X-API-KEY'],config.key)
  assert.deepEqual(JSON.parse(options.body),{mobile:'9120000123',templateId:999999,parameters:[{name:'Code',value:'032551'}]})
  return Response.json({status:1,data:{messageId:1}})
 })
 await assert.rejects(smsIrSend(config,mobile,'032551',async()=>Response.json({status:0,message:'private provider info'})),{statusCode:503})
 let outbound=0
 await assert.rejects(smsIrSend(config,mobile,'032551',async(url,options)=>{outbound++;assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{location:'https://other.invalid/private'}})}),e=>{assert.deepEqual(e.deliveryDiagnostic,{category:'provider_redirect_cross_origin',httpStatus:302,providerStatus:0});return e.statusCode===503})
 assert.equal(outbound,1)
})
test('code never stored raw, single-use, time limited, and bad attempts counted',async()=>{
 const {sql,mobile,start,consume,messages}=fixture()
 const a=await start()
 assert.equal(a.expiresIn,300)
 const c=messages[0].code
 const wrong=c==='000000'?'000001':'000000'
 assert.notEqual(sql.prepare('SELECT digest FROM sms_challenges').get().digest,c)
 await assert.rejects(consume(a.challengeId,wrong),{statusCode:401})
 const again=await Promise.allSettled([consume(a.challengeId,c),consume(a.challengeId,c)])
 assert.equal(again.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(again.find(x=>x.status==='fulfilled').value,mobile)
 const b=await start({time:10880})
 await assert.rejects(consume(b.challengeId,messages[1].code,{time:11181}),{statusCode:401})
 const d=await start({time:10950}),code=messages[2].code
 for(let i=0;i<5;i++)await assert.rejects(consume(d.challengeId,code==='000000'?'000001':'000000',{time:10955}),{statusCode:401})
 await assert.rejects(consume(d.challengeId,code,{time:10956}),{statusCode:401})
})
test('cooldown, send failure, phone limit, and churn from a rate-limited IP',async()=>{
 const {sql,start,consume,messages}=fixture()
 await start()
 await assert.rejects(start({time:10820}),{statusCode:429})
 await assert.rejects(start({time:10880,send:async()=>{throw Error('mock unavailable')}}))
 let row=sql.prepare('SELECT id,delivered FROM sms_challenges').get()
 assert.equal(row.delivered,0)
 await assert.rejects(consume(row.id,'000000',{time:10881}),{statusCode:401})
 await start({time:10950});await start({time:11020})
 await assert.rejects(start({time:11090}),{statusCode:429})
 assert.equal(messages.length,3)
 for(let i=0;i<7;i++)await start({mobile:'09320'+String(i).padStart(6,'0'),time:11100})
 const rateBefore=sql.prepare('SELECT COUNT(*) AS n FROM sms_challenges').get().n
 await assert.rejects(start({mobile:'09320000189',time:11110}),{statusCode:429})
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM sms_challenges').get().n,rateBefore)
})
test('a linked account keeps its existing customer ID; no cross-user link or manager session',async()=>{
 const {sql,db,mobile,start,consume,messages}=fixture()
 sql.exec("INSERT INTO users (id,name,email,password_hash,salt,role) VALUES (10,'نمونه','a@example.test','!','!','customer'),(11,'دوم','b@example.test','!','!','customer'),(12,'مدیر','c@example.test','!','!','admin')")
 await assert.rejects(accountForMobile(db,mobile,'',false),{statusCode:404})
 const a=await start({purpose:'link',userId:10})
 await assert.rejects(consume(a.challengeId,messages[0].code),{statusCode:401})
 await assert.rejects(consume(a.challengeId,messages[0].code,{purpose:'link',userId:11}),{statusCode:401})
 assert.equal(await consume(a.challengeId,messages[0].code,{purpose:'link',userId:10}),mobile)
 await linkMobile(db,mobile,10)
 assert.equal((await accountForMobile(db,mobile,'',false)).id,10)
 await assert.rejects(linkMobile(db,mobile,11),{statusCode:409})
 await assert.rejects(linkMobile(db,'09320000100',12),{statusCode:409})
 const newUser=await accountForMobile(db,'09320000199','کاربر آزمایشی',true)
 assert.equal(newUser.role,'customer');assert.match(newUser.email,/@sms\.meditoos\.invalid$/)
 assert.equal((await accountForMobile(db,'09320000199','',false)).id,newUser.id)
})

test('pilot is fail-closed when malformed and denies nonpilot across auth/link/reset',async()=>{
 const x=fixture()
 const c={...x.config,pilotMobile:'09120099999',resetEnabled:true}
 for(const [purpose,userId] of [['auth',null],['link',3],['reset',null]])await assert.rejects(x.start({config:c,purpose,userId}),{statusCode:403})
 const challenge=await x.start()
 await assert.rejects(consumeChallenge({db:x.db,config:c,id:challenge.challengeId,code:x.messages[0].code,time:10811}),{statusCode:401})
 assert.equal(smsConfig({MEDITOOS_SMS_ENABLED:'1',SMSIR_TEMPLATE_ID:'999999',SMSIR_CODE_PARAMETER:'Code',SMSIR_API_KEY:'synthetic-test-private-key',SMSIR_OTP_PEPPER:'de'.repeat(32),MEDITOOS_SMS_PILOT_MOBILE:''}),null)
})
test('SMS reset targets only prelinked email customers and revokes sessions once',async()=>{
 const x=fixture()
 await assert.rejects(x.start({purpose:'reset'}),{statusCode:400})
 const c={...x.config,resetEnabled:true}
 const unknown=await x.start({config:c,purpose:'reset',mobile:'09129999999'})
 assert.match(unknown.challengeId,/^[a-f0-9-]+$/)
 assert.equal(x.messages.length,0)
 x.sql.exec("INSERT INTO users (id,name,email,password_hash,salt,role) VALUES (10,'Owner','a@example.test','old','salt','customer'),(11,'Another','b@example.test','old','salt','customer'); INSERT INTO sessions VALUES ('old-session',10,'9999-12-31'),('other-session',11,'9999-12-31');")
 await linkMobile(x.db,x.mobile,10)
 const challenge=await x.start({config:c,purpose:'reset'})
 assert.equal(x.messages.length,1)
 const code=x.messages[0].code
 await assert.rejects(x.consume(challenge.challengeId,code),{statusCode:401})
 await assert.rejects(finishSmsReset({db:x.db,config:c,id:challenge.challengeId,code,password:'12345678',time:10811,hashPassword:async()=>{throw Error('short password must not be hashed')}}),{statusCode:400})
 const finish=finishSmsReset({db:x.db,config:c,id:challenge.challengeId,code,password:'test-1234',time:10811,hashPassword:async()=> 'new-hash'})
 assert.deepEqual(await finish,{reset:true})
 assert.deepEqual(x.sql.prepare("SELECT id,password_hash FROM users ORDER BY id").all().map(row=>[row.id,row.password_hash]),[[10,'new-hash'],[11,'old']])
 assert.deepEqual(x.sql.prepare("SELECT token FROM sessions").all().map(row=>row.token),['other-session'])
 await assert.rejects(finishSmsReset({db:x.db,config:c,id:challenge.challengeId,code,password:'another-password',time:10811,hashPassword:async()=> 'different'}),{statusCode:401})
})
test('SMS reset rejects a reassigned verified phone before changing credentials',async()=>{
 const x=fixture(),config={...x.config,resetEnabled:true}
 x.sql.exec("INSERT INTO users (id,name,email,password_hash,salt,role) VALUES (10,'Owner','a@example.test','old','salt','customer'),(11,'Another','b@example.test','old','salt','customer')")
 await linkMobile(x.db,x.mobile,10)
 const challenge=await x.start({config,purpose:'reset'})
 const code=x.messages[0].code
 x.sql.prepare("UPDATE sms_customer_phones SET user_id=11 WHERE mobile=?").run(x.mobile)
 await assert.rejects(finishSmsReset({db:x.db,config,id:challenge.challengeId,code,password:'synthetic-password',time:10811,hashPassword:async()=> 'new-hash'}),{statusCode:401})
 assert.equal(x.sql.prepare("SELECT count(*) n FROM users WHERE password_hash='old'").get().n,2)
})

test('release schema adds SMS reset table and preserves existing account/link/session rows on replay',async()=>{
 const x=fixture()
 x.sql.exec("INSERT INTO users (id,name,email,password_hash,salt,role) VALUES (10,'Owner','a@example.test','old','salt','customer'); INSERT INTO sessions VALUES ('prior',10,'9999-12-31');")
 await linkMobile(x.db,x.mobile,10)
 const issued=await x.start()
 const schema=readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8')
 x.sql.exec(schema);x.sql.exec(schema)
 assert.equal(x.sql.prepare("SELECT count(*) n FROM sms_reset_challenges").get().n,0)
 assert.equal(x.sql.prepare("SELECT password_hash FROM users WHERE id=10").get().password_hash,'old')
 assert.equal(x.sql.prepare("SELECT user_id FROM sms_customer_phones WHERE mobile=?").get(x.mobile).user_id,10)
 assert.equal(x.sql.prepare("SELECT token FROM sessions WHERE user_id=10").get().token,'prior')
 assert.equal(await x.consume(issued.challengeId,x.messages[0].code),x.mobile)
})

test('provider error categories expose no raw response or recipient and require a positive receipt',async()=>{
 const x=fixture(),cases=[
  [async()=>new Response(JSON.stringify({status:10,message:'PRIVATE'}),{status:401,headers:{'content-type':'application/json'}}),'provider_authorization',401,10],
  [async()=>Response.json({status:113,message:'PRIVATE'}),'provider_rejected',200,113],
  [async()=>Response.json({status:1,data:{}}),'provider_missing_receipt',200,1],
  [async()=>new Response('PRIVATE',{status:200}),'provider_invalid_json',200,0],
  [async()=>{throw Object.assign(Error('PRIVATE'),{name:'TimeoutError'})},'network_timeout',0,0]
 ]
 for(const [request,category,httpStatus,providerStatus] of cases){
  await assert.rejects(smsIrSend(x.config,x.mobile,'123456',request),e=>{
   assert.deepEqual(e.deliveryDiagnostic,{category,httpStatus,providerStatus})
   assert(!JSON.stringify(e).includes('PRIVATE'));assert(!JSON.stringify(e).includes(x.mobile));return e.statusCode===503
  })
 }
 await assert.rejects(x.start({send:(...args)=>smsIrSend(...args,cases[1][0])}),{statusCode:503})
 assert.equal(x.sql.prepare('SELECT delivered FROM sms_challenges').get().delivered,0)
 const diagnostic=x.sql.prepare('SELECT category,http_status,provider_status,hits FROM sms_delivery_diagnostics').get()
 assert.equal(diagnostic.category,'provider_rejected');assert.equal(diagnostic.provider_status,113);assert.equal(diagnostic.hits,1)
})
test('credit probe is GET only, no raw amount/body, one atomic arm claim even on failure',async()=>{
 const x=fixture();let calls=0
 const request=async(url,options)=>{
  calls++;assert.equal(url,'https://api.sms.ir/v1/credit');assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.body,undefined)
  return Response.json({status:1,data:51.25,message:'PRIVATE'})
 }
 const config=x.config,db=x.db
 const probe=opts=>runArmedSmsCreditProbe({db,config,time:10810,request,...opts})
 await probe({probeId:''});assert.equal(calls,0)
 await Promise.all([probe({probeId:'synthetic-credit-01'}),probe({probeId:'synthetic-credit-01'})])
 assert.equal(calls,1)
 const row=x.sql.prepare('SELECT category,http_status,provider_status,credit FROM sms_credit_probes').get()
 assert.equal(row.category,'accepted');assert.equal(row.credit,'positive');assert(!JSON.stringify(row).includes('51.25'))
 const failure=async()=>{calls++;throw Error('PRIVATE')}
 await probe({probeId:'synthetic-credit-02',request:failure});await probe({probeId:'synthetic-credit-02',request:failure})
 assert.equal(calls,2);assert.equal(x.sql.prepare("SELECT category FROM sms_credit_probes WHERE probe_id='synthetic-credit-02'").get().category,'network_failure')
 const result=await smsIrCreditProbe(config,async()=>Response.json({status:1,data:0}));assert.equal(result.credit,'empty')
 assert.equal(x.sql.prepare('SELECT count(*) n FROM sms_challenges').get().n,0)
})

test('credit probe distinguishes redirect and safe network categories without forwarding or logging secrets',async()=>{
 const x=fixture();let calls=0
 for(const [location,category] of [['/v1/credit/','provider_redirect_same_origin'],['https://other.invalid/private','provider_redirect_cross_origin'],['http://[','provider_redirect_unknown']]){
  const r=await smsIrCreditProbe(x.config,async(url,options)=>{
   calls++;assert.equal(url,'https://api.sms.ir/v1/credit');assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{location}})
  })
  assert.deepEqual(r,{category,httpStatus:302,providerStatus:0,credit:'unknown'});assert(!JSON.stringify(r).includes(location))
 }
 assert.equal(calls,3)
 for(const [code,category] of [['ENOTFOUND','network_dns'],['ERR_TLS_CERT_ALTNAME_INVALID','network_tls'],['ECONNRESET','network_connection_lost'],['ECONNREFUSED','network_connection_refused'],['ETIMEDOUT','network_timeout']]){
  const r=await smsIrCreditProbe(x.config,async()=>{throw new TypeError('PRIVATE',{cause:Object.assign(Error('PRIVATE'),{code})})})
  assert.deepEqual(r,{category,httpStatus:0,providerStatus:0,credit:'unknown'});assert(!JSON.stringify(r).includes('PRIVATE'))
 }
})

test('operator SMS send probe claims once, needs both arms, never makes login state or retains recipient/code',async()=>{
 const x=fixture();let calls=0,code
 const request=async(url,options)=>{
  calls++;assert.equal(url,'https://api.sms.ir/v1/send/verify');assert.equal(options.method,'POST');assert.equal(options.redirect,'manual')
  const body=JSON.parse(options.body);assert.deepEqual(body,{mobile:x.mobile.slice(1),templateId:x.config.templateId,parameters:[{name:x.config.name,value:body.parameters[0].value}]})
  code=body.parameters[0].value;assert.match(code,/^\d{6}$/);return Response.json({status:1,data:{messageId:987654321},message:'PRIVATE'})
 }
 const probe=opts=>runArmedSmsSendProbe({db:x.db,config:x.config,time:10810,request,probeId:'synthetic-send-check-1',testMobile:x.mobile,...opts})
 await probe({probeId:''});await probe({testMobile:undefined});await probe({testMobile:'invalid'});await probe({config:{...x.config,pilotMobile:'09120099999'}});assert.equal(calls,0)
 await Promise.all([probe({}),probe({}),probe({})]);assert.equal(calls,1)
 const row=x.sql.prepare('SELECT * FROM sms_send_probes').get()
 assert.deepEqual({...row},{probe_id:'synthetic-send-check-1',created_at:10810,completed_at:10810,category:'accepted',http_status:200,provider_status:1})
 for(const table of ['sms_challenges','sms_reset_challenges','sms_customer_phones','users','sessions','sms_rate'])assert.equal(x.sql.prepare('SELECT count(*) n FROM '+table).get().n,0)
 const cases=[
  [async()=>Response.json({status:1,data:{}}),'provider_missing_receipt'],
  [async()=>Response.json({status:113,message:'PRIVATE'}),'provider_rejected'],
  [async()=>new Response(null,{status:302,headers:{location:'https://other.invalid/private'}}),'provider_redirect_cross_origin'],
  [async()=>{throw Error('PRIVATE')},'network_failure']
 ]
 for(let i=0;i<cases.length;i++){
  const [send,category]=cases[i],id='synthetic-send-failure-'+i
  const sendOnce=async(...args)=>{calls++;return send(...args)}
  await probe({probeId:id,request:sendOnce});await probe({probeId:id,request:sendOnce})
  assert.equal(x.sql.prepare('SELECT category FROM sms_send_probes WHERE probe_id=?').get(id).category,category)
 }
 assert.equal(calls,5)
})

test('unified SMS auth creates one ordinary customer after valid code; replay and invalid code cannot create accounts',async()=>{
 const x=fixture()
 const route=readFileSync(new URL('../server/api/customer-sms/verify.post.js',import.meta.url),'utf8')
 assert.match(route,/await consumeChallenge/)
 assert.match(route,/await accountForMobile\(args\.db,mobile,'',true\)/)
 assert.doesNotMatch(route,/register===true|نام کامل را وارد کنید/)
 const verify=async(id,code,time=10811)=>accountForMobile(x.db,await x.consume(id,code,{time}),'',true)
 const issued=await x.start(),code=x.messages[0].code
 await assert.rejects(verify(issued.challengeId,code==='000000'?'000001':'000000'),{statusCode:401})
 assert.equal(x.sql.prepare("SELECT count(*) n FROM users").get().n,0)
 const results=await Promise.allSettled([verify(issued.challengeId,code),verify(issued.challengeId,code)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 const created=results.find(r=>r.status==='fulfilled').value
 assert.equal(created.role,'customer');assert.equal(created.name,'کاربر مدیتوس')
 assert.match(created.email,/@sms\.meditoos\.invalid$/)
 assert.equal(x.sql.prepare("SELECT count(*) n FROM users").get().n,1)
 assert.equal(x.sql.prepare("SELECT count(*) n FROM sms_customer_phones").get().n,1)
 const next=await x.start({time:10880})
 const existing=await verify(next.challengeId,x.messages[1].code,10881)
 assert.equal(existing.id,created.id)
 assert.equal(x.sql.prepare("SELECT count(*) n FROM users").get().n,1)
})
