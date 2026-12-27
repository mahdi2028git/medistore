import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyLinkedPhonePassword} from '../server/utils/customer-phone-password.js'
import {readFileSync} from 'node:fs'
const pepper='a'.repeat(64),phone='09123456789',password='existing-secret',user={id:1,email:'synthetic@example.test',role:'customer',password_hash:'scrypt-v1:'+'b'.repeat(64),salt:'synthetic'}
function fixture(row=user,limited=false,check=async(p,s,h)=>p===password&&h===user.password_hash){
 const calls=[]
 const db={prepare:sql=>({bind(...params){calls.push([sql,params]);return {first:async()=>sql.startsWith('INSERT INTO sms_rate')?(limited?null:{hits:1}):row}}})}
 return {calls,args:{db,pepper,phone,password,ip:'synthetic-ip',time:100000,verifyPassword:check}}
}
test('phone password matches only previously verified linked customer and returns race-bound credential',async()=>{
 const x=fixture();assert.deepEqual(await verifyLinkedPhonePassword(x.args),{user,credential:{hash:user.password_hash,salt:user.salt,mobile:phone}})
 assert.match(x.calls[2][0],/sms_customer_phones p JOIN users u/)
 assert.equal(x.calls[2][1][0],phone)
 assert.ok(x.calls[0][1][0].length===64&&!x.calls[0][1][0].includes(phone))
 const unavailable=fixture();await assert.rejects(verifyLinkedPhonePassword({...unavailable.args,pepper:null}),{statusCode:503})
})
test('unlinked, unset, wrong passwords and rate limit cannot create session or account',async()=>{
 for(const row of [null,{...user,password_hash:'!'}]){
  let invoked=0;const x=fixture(row,false,async()=>{invoked++;return true})
  await assert.rejects(verifyLinkedPhonePassword(x.args),{statusCode:401});assert.equal(invoked,1)
 }
 const wrong=fixture(user,false,async()=>false);await assert.rejects(verifyLinkedPhonePassword(wrong.args),{statusCode:401})
 const limited=fixture(user,true);await assert.rejects(verifyLinkedPhonePassword(limited.args),{statusCode:429});assert.equal(limited.calls.length,1)
})
test('phone-password session is restricted to verified mobile as well as password and current role',()=>{
 const db=readFileSync(new URL('../server/utils/db.js',import.meta.url),'utf8')
 assert.match(db,/EXISTS \(SELECT 1 FROM sms_customer_phones WHERE user_id=users.id AND mobile=\?\)/)
 assert.match(db,/password_hash=\? AND salt=\?/)
 const endpoint=readFileSync(new URL('../server/api/customer-sms/password.post.js',import.meta.url),'utf8')
 assert.match(endpoint,/verifyLinkedPhonePassword/)
 assert.match(endpoint,/createSession\(event,user,credential\)/)
 assert.doesNotMatch(endpoint,/accountForMobile|send\(/)
})
