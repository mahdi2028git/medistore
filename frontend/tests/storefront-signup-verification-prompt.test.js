import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const code=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
const handler=code.slice(code.indexOf('async function authenticate()'),code.indexOf('async function logout()'))
const run=(registerFlag,enabled,next='cart',role='customer')=>{
 const vars={register:{value:registerFlag},emailAccessPublic:{value:enabled},signupVerifyNext:{value:''},authBusy:{value:false},authMessage:{value:''},online:{value:true},email:{value:'dummy@example.test'},password:{value:'mock'},confirmPassword:{value:'mock'},name:{value:'Dummy'},user:{value:null},route:{query:{next}}}
 const req=[],paths=[]
 vars.$fetch=async path=>{req.push(path);return path==='/api/me'?{role,email:'dummy@example.test'}:{user:{id:123}}}
 vars.window={location:{assign:path=>paths.push(path)}}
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
