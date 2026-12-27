import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const fail=e=>Object.assign(Error(e.message||e.statusMessage),e)
test('direct registration cannot bypass verified identity; existing password login unchanged',async()=>{
 const registration=read('../server/api/register.post.js').replace(/^export default /m,'return ')
 const handler=Function('defineEventHandler','createError','setHeader',registration)(fn=>fn,fail,()=>{})
 for(const p of ['12345678','test-1234'])await assert.rejects(async()=>handler({body:{name:'Synthetic',email:'synthetic@example.test',password:p}}),{statusCode:403})
 const existing={id:1,name:'synthetic',email:'synthetic@example.test',role:'customer',password_hash:'old-hash',salt:'old-salt'},loginCode=read('../server/api/login.post.js').replace(/^import .*$/gm,'').replace(/^export default /m,'return ')
 const login=Function('defineEventHandler','readBody','createError','getDB','verifyPassword','createSession','setHeader',loginCode)(fn=>fn,e=>e.body,fail,()=>({prepare:()=>({bind:()=>({first:async()=>existing})})}),async p=>p==='12345678',async(_event,u)=>({user:u}),()=>{})
 assert.deepEqual(await login({body:{email:existing.email,password:'12345678'}}),{user:existing})
})
test('new password client fields use 9, login does not impose new account minimum, optional password remains optional',()=>{
 const store=read('../components/Storefront.vue'),profile=read('../components/CustomerProfile.vue'),email=read('../pages/email-access.vue'),sms=read('../components/SmsCustomerEntry.vue')
 assert.doesNotMatch(store,/\/api\/register/)
 assert.match(store,/autocomplete="current-password" aria-label="رمز عبور" maxlength="128"/)
 for(const s of [profile,email,sms]){
  assert.equal((s.match(/minlength="9"/g)||[]).length,2)
  assert.doesNotMatch(s,/minlength="12"/)
  assert.match(s,/۹ تا ۱۲۸ کاراکتر/)
 }
 assert.match(read('../components/CustomerAccountDetails.vue'),/رمز عبور اختیاری است/)
 assert.doesNotMatch(read('../components/CustomerAccountDetails.vue'),/تنظیم \/ تغییر رمز عبور \(اختیاری\)/)
})
