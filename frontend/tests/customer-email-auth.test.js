import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {beginEmailAuthChallenge,finishEmailAuthChallenge,normalizeAuthEmail} from '../server/utils/customer-email-auth-core.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(read('../../backend/schema.sql'));sql.exec("CREATE TABLE planning_team_members(user_id INTEGER PRIMARY KEY,state TEXT)")
 sql.exec("INSERT INTO users VALUES(1,'Existing','known@example.test','old','salt','customer'),(2,'Unverified','legacy@example.test','old','salt','customer'),(3,'Admin','admin@example.test','old','salt','admin'),(4,'Google','google@example.test','!','gsalt','customer');INSERT INTO customer_email_verified VALUES(1,'known@example.test',1),(3,'admin@example.test',1);INSERT INTO customer_google_identities VALUES('google-sub',4,'google@example.test')")
 const wrap=(query,values=[])=>({bind:(...v)=>wrap(query,v),first:async()=>sql.prepare(query).get(...values),run:async()=>({meta:{changes:Number(sql.prepare(query).run(...values).changes)}})})
 const db={prepare:wrap,batch:async list=>{sql.exec('BEGIN');try{let result=[];for(const item of list)result.push(await item.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}}
 const sent=[],rate=async()=>true,pepper='b'.repeat(64),time=10000
 const begin=email=>beginEmailAuthChallenge({db,pepper,email,rate,time,send:async(email,code)=>sent.push({email,code})})
 const verify=(email,challenge,code=sent.at(-1)?.code)=>finishEmailAuthChallenge({db,pepper,email,challengeId:challenge.challengeId,code,rate,time:time+10})
 return {sql,db,begin,verify,sent,pepper,rate,time}
}
test('known verified and unknown verified share flow; new account ordinary and no duplicate or auto staff grant',async()=>{
 const x=fixture(),a=await x.begin(' Known@Example.Test '),b=await x.begin('fresh@example.test')
 assert.deepEqual(Object.keys(a),Object.keys(b));assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM users").get().n,4)
 let first=await x.verify('known@example.test',a,x.sent[0].code);assert.equal(first.user.id,1);assert.equal(first.created,false)
 const newcomer=await x.verify('fresh@example.test',b,x.sent[1].code);assert.equal(newcomer.created,true);assert.equal(newcomer.user.role,'customer');assert.equal(x.sql.prepare("SELECT password_hash FROM users WHERE id=?").get(newcomer.user.id).password_hash,'!')
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM customer_email_verified WHERE user_id=?").get(newcomer.user.id).n,1)
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM planning_team_members WHERE user_id=?").get(newcomer.user.id).n,0)
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM sessions").get().n,2)
 await assert.rejects(x.verify('fresh@example.test',b,x.sent[1].code),{statusCode:400})
 const another=await beginEmailAuthChallenge({db:x.db,pepper:x.pepper,email:'fresh@example.test',rate:x.rate,time:x.time+61,send:async(email,code)=>x.sent.push({email,code})})
 const same=await finishEmailAuthChallenge({db:x.db,pepper:x.pepper,email:'fresh@example.test',challengeId:another.challengeId,code:x.sent.at(-1).code,rate:x.rate,time:x.time+70})
 assert.equal(same.user.id,newcomer.user.id);assert.equal(same.created,false)
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM users WHERE email='fresh@example.test'").get().n,1)
})
test('unverified legacy and admin identities never get sessions; verified Google link can sign in; no enumeration before OTP',async()=>{
 const x=fixture()
 for(const email of ['legacy@example.test','admin@example.test']){
  const challenge=await x.begin(email);assert.ok(challenge.challengeId)
  await assert.rejects(x.verify(email,challenge),{statusCode:409})
 }
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM sessions").get().n,0)
 assert.equal(x.sql.prepare("SELECT password_hash FROM users WHERE id=2").get().password_hash,'old')
 const g=await x.begin('google@example.test');assert.equal((await x.verify('google@example.test',g)).user.id,4)
 assert.equal(normalizeAuthEmail('fake@sms.meditoos.invalid'),'')
})
test('bounded attempts, destination binding, expiry, provider failure and cooldown; rejected OTP cannot create account',async()=>{
 const x=fixture(),c=await x.begin('new@example.test'),right=x.sent[0].code,wrong=right==='000000'?'111111':'000000'
 await assert.rejects(x.verify('other@example.test',c,right),{statusCode:400})
 await assert.rejects(x.begin('new@example.test'),{statusCode:429})
 for(let i=0;i<5;i++)await assert.rejects(x.verify('new@example.test',c,wrong),{statusCode:400})
 await assert.rejects(x.verify('new@example.test',c,right),{statusCode:400})
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM users").get().n,4)
 const expired=await x.begin('expired@example.test')
 await assert.rejects(finishEmailAuthChallenge({db:x.db,pepper:x.pepper,email:'expired@example.test',challengeId:expired.challengeId,code:x.sent.at(-1).code,rate:x.rate,time:x.time+901}),{statusCode:400})
 await assert.rejects(beginEmailAuthChallenge({db:x.db,pepper:x.pepper,email:'failure@example.test',rate:x.rate,time:x.time,send:async()=>{throw Error('delivery unavailable')}}),{statusCode:503})
 assert.equal(x.sql.prepare("SELECT COUNT(*) n FROM customer_email_auth_codes WHERE email='failure@example.test'").get().n,0)
})
test('explicit email code UI, default password choice, staff gateway only after role proof; routes remain same-origin',async()=>{
 const s=read('../components/Storefront.vue');assert.match(s,/EmailOtpEntry v-if="identifierKind==='email'&&emailOtpEnabled&&!emailPasswordMode"/)
 assert.match(s,/\(emailPasswordMode\|\|emailOtpChecked&&!emailOtpEnabled\)/)
 assert.match(s,/roleProfile\?\.state==='active'&&assignedHome!==\x27\/account\x27/)
 const component=read('../components/EmailOtpEntry.vue');assert.match(component,/postCustomerAuth\(customerAuthNext\(route.query.next,props.panelMode\)\)/)
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),{descriptor,errors}=parse(component,{filename:'EmailOtpEntry.vue'});assert.deepEqual(errors,[]);const script=compileScript(descriptor,{id:'email-entry'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'EmailOtpEntry.vue',id:'email-entry',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(read('../server/utils/customer-email-auth.js'),/getHeader\(event,'origin'\)!=='https:\/\/meditoos.ir'/)
 assert.match(read('../server/utils/customer-email-auth.js'),/httpOnly:true,secure:true,sameSite:'lax'/)
})
test('anonymous HTML private production target request uses existing manager sign in, API callers still denied',async()=>{
 const source=read('../server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 const make=Function('defineEventHandler','getRequestURL','getRequestHeader','requireInternalProduction','setHeader','sendRedirect','createError',source)
 const event={context:{}},error=Object.assign(new Error('Sign in'),{statusCode:401}),createError=e=>Object.assign(new Error(e.statusMessage),e)
 const handler=accept=>make(x=>x,()=>({pathname:'/production/targets',search:'?workshop=1&token=secret'}),()=>accept,async()=>{throw error},()=>{},(_e,path,code)=>({path,code}),createError)
 assert.deepEqual(await handler('text/html')(event),{path:'/panel-login?production_return=%2Fproduction%2Ftargets%3Fworkshop%3D1',code:302})
 await assert.rejects(handler('application/json')(event),{statusCode:401})
})

test('both email routes share the original bounded same-origin request contract',async()=>{
 const implementation=read('../server/utils/customer-email-request.js').replace(/^import.*\n/gm,'').replace('export function','function')+'\nreturn customerEmailRequest'
 const make=Function('defineEventHandler','setHeader','getHeader','createError','readRawBody',implementation)
 for(const route of ['auth-start','auth-finish']){
  const source=read('../server/api/customer-email/'+route+'.post.js').replace(/^import.*\n/gm,'').replace('export default','return')
  const cases=[
   {origin:'https://example.invalid',statusCode:403,read:false},
   {contentType:'text/plain',statusCode:403,read:false},
   {length:'2049',statusCode:413,read:false},
   {raw:'',statusCode:400,read:true},
   {raw:'x'.repeat(2049),statusCode:400,read:true},
   {raw:'{',statusCode:400,read:true},
   {contentType:'application/json ; charset=utf-8',raw:JSON.stringify({email:'new@example.test'}),read:true}
  ]
  for(const c of cases){
   let readAttempt=false,called=null,headers=[]
   const request=make(x=>x,(_e,k,v)=>headers.push([k,v]),(_e,k)=>({'origin':c.origin??'https://meditoos.ir','content-type':c.contentType??'application/json','content-length':c.length??''}[k]),x=>Object.assign(Error(x.message),x),async(_e,asString)=>{assert.equal(asString,false);readAttempt=true;return new TextEncoder().encode(c.raw??'{}')})
   const handler=Function('customerEmailRequest','startCustomerEmailAuth','verifyCustomerEmailAuth',source)(request,(_e,b)=>{called=['start',b];return b},(_e,b)=>{called=['finish',b];return b})
   if(c.statusCode){await assert.rejects(handler({}),{statusCode:c.statusCode});assert.equal(called,null)}
   else{assert.deepEqual(await handler({}),{email:'new@example.test'});assert.deepEqual(called,[route==='auth-start'?'start':'finish',{email:'new@example.test'}])}
   assert.equal(readAttempt,c.read);assert.deepEqual(headers,[['Cache-Control','private, no-store']])
  }
 }
})
