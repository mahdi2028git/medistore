import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {postCustomerAuth,customerAuthNext} from '../shared/customer-landing.mjs'
const code=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
const handler=code.slice(code.indexOf('async function authenticate()'),code.indexOf('async function logout()'))
const run=(registerFlag,enabled,next='cart',role='customer',workshopTarget=null,owner=false)=>{
 const vars={verifiedOwnerPassword:async()=>owner,safeProductionReturn:()=>null,postCustomerAuth,authNext:{value:customerAuthNext(next)},smsResetReady:{value:false},workshopLogin:{value:workshopTarget},register:{value:registerFlag},emailAccessPublic:{value:enabled},signupVerifyNext:{value:''},authBusy:{value:false},authMessage:{value:''},online:{value:true},email:{value:'dummy@example.test'},password:{value:registerFlag?'test-1234':'mock'},confirmPassword:{value:registerFlag?'test-1234':'mock'},name:{value:'Dummy'},user:{value:null},route:{query:{next}}}
 const req=[],paths=[]
 vars.$fetch=async path=>{req.push(path);return path==='/api/me'?{role,email:'dummy@example.test'}:{user:{id:123}}}
 vars.window={location:{assign:path=>paths.push(path),replace:path=>paths.push(path)}}
 return {vars,req,paths,request:Function(...Object.keys(vars),handler+';return authenticate')(...Object.values(vars))}
}
test('new signup with enabled email gets a skippable prompt and no automatic send',async()=>{
 const x=run(true,true);await x.request()
 assert.equal(x.vars.signupVerifyNext.value,'/cart');assert.deepEqual(x.paths,[])
 assert.deepEqual(x.req,['/api/register','/api/me'])
 assert.match(code,/:href="signupVerifyNext">ادامه بدون تأیید/)
})
test('legacy login or disabled email keeps original navigation',async()=>{
 for(const [signup,enabled,role] of [[false,true,'customer'],[true,false,'customer'],[true,true,'admin']]){
  const x=run(signup,enabled,'orders',role);await x.request()
  assert.equal(x.vars.signupVerifyNext.value,'');assert.deepEqual(x.paths,['/orders'])
 }
})

test('new registration rejects an eight-character password before network call but nine works',async()=>{
 const x=run(true,true);x.vars.password.value=x.vars.confirmPassword.value='12345678';await x.request()
 assert.equal(x.req.length,0);assert.match(x.vars.authMessage.value,/۹ تا ۱۲۸/)
 x.vars.password.value=x.vars.confirmPassword.value='test-1234';await x.request()
 assert.deepEqual(x.req,['/api/register','/api/me'])
})

test('workshop password login retains the requested safe production mode',async()=>{
 const target='/production/workshop-report?mode=calculator&workshop=1',x=run(false,true,'workshop-daily-report','customer',target);await x.request()
 assert.deepEqual(x.paths,[target]);assert.deepEqual(x.req,['/api/login','/api/me'])
})

test('verified owner password opens existing owner dashboard rather than customer or OTP endpoint',async()=>{
 const x=run(false,true,'account','customer',null,true);await x.request()
 assert.deepEqual(x.paths,['/dashboard?mode=owner']);assert.deepEqual(x.req,[])
})
