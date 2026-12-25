import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const fail=e=>Object.assign(Error(e.message||e.statusMessage),e)
test('actual registration rejects 8 and accepts 9 customer password characters before hashing/writes; existing login unchanged',async()=>{
 const registration=read('../server/api/register.post.js').replace(/^export default /,'return ')
 let writes=0,hashes=[],created
 const user={id:1,name:'synthetic',email:'synthetic@example.test',role:'customer'}
 const db={prepare:sql=>({bind(...values){return {async run(){assert.match(sql,/INSERT INTO users/);assert.equal(values[2],'hash:'+hashes.at(-1));writes++;return {meta:{changes:1}}},async first(){return user}}}})}
 const handler=Function('defineEventHandler','readBody','createError','getDB','crypto','passwordHash','setResponseStatus','createSession',registration)(fn=>fn,e=>e.body,fail,()=>db,{randomUUID:()=> 'synthetic'},async p=>{hashes.push(p);return 'hash:'+p},()=>{},async(_event,u)=>{created=u;return {user:u}})
 const e={body:{name:user.name,email:user.email,password:'12345678'}}
 await assert.rejects(handler(e),{statusCode:400});assert.equal(writes,0);assert.equal(hashes.length,0)
 e.body.password='test-1234'
 assert.deepEqual(await handler(e),{user});assert.equal(writes,1);assert.deepEqual(hashes,['test-1234']);assert.equal(created.role,'customer')
 const existing={...user,password_hash:'old-hash',salt:'old-salt'},loginCode=read('../server/api/login.post.js').replace(/^import .*$/gm,'').replace(/^export default /m,'return ')
 const login=Function('defineEventHandler','readBody','createError','getDB','verifyPassword','createSession','setHeader',loginCode)(fn=>fn,e=>e.body,fail,()=>({prepare:()=>({bind:()=>({first:async()=>existing})})}),async p=>p==='12345678',async(_event,u)=>({user:u}),()=>{})
 assert.deepEqual(await login({body:{email:user.email,password:'12345678'}}),{user:existing})
})
test('new password client fields use 9, login does not impose new account minimum, optional password remains optional',()=>{
 const store=read('../components/Storefront.vue'),profile=read('../components/CustomerProfile.vue'),email=read('../pages/email-access.vue'),sms=read('../components/SmsCustomerEntry.vue')
 assert.match(store,/:minlength="register\?9:undefined"/)
 assert.match(store,/register.value&&\(password.value.length<9\|\|password.value.length>128\)/)
 assert.match(store,/v-if="register" v-model="confirmPassword"[^>]*minlength="9"/)
 for(const s of [profile,email,sms]){
  assert.equal((s.match(/minlength="9"/g)||[]).length,2)
  assert.doesNotMatch(s,/minlength="12"/)
  assert.match(s,/۹ تا ۱۲۸ کاراکتر/)
 }
 assert.match(read('../components/CustomerAccountDetails.vue'),/رمز عبور اختیاری است/)
 assert.doesNotMatch(read('../components/CustomerAccountDetails.vue'),/تنظیم \/ تغییر رمز عبور \(اختیاری\)/)
})
