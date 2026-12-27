import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from 'vue/compiler-sfc'
import {customerAuthNext,postCustomerAuth} from '../shared/customer-landing.mjs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('dedicated generic panel page shares verified auth and never implies privilege',()=>{
 const page=read('pages/panel-login.vue'),store=read('components/Storefront.vue')
 assert.match(page,/<Storefront view="login" panel-mode/)
 assert.match(store,/<h2 v-if="panelMode">ورود به پنل<\/h2>/)
 assert.match(store,/if\(panelMode&&user.value\?\.role==='customer'\)\{window.location.replace\('\/production\/register'\)/)
 assert.match(store,/if\(admin\?\.role==='admin'\)/)
 assert.match(store,/:panel-mode="panelMode"/)
 assert.doesNotMatch(read('pages/dashboard.vue'),/ورود کارکنان/)
 assert.doesNotMatch(read('pages/workshop-registration.vue'),/ابتدا وارد حساب کاربری شوید|یک‌بار در مدیتوس ثبت‌نام کنید/)
 for(const p of ['components/Storefront.vue','pages/panel-login.vue','pages/workshop-registration.vue']){
  const {descriptor,errors}=parse(read(p),{filename:p});assert.deepEqual(errors,[])
  const script=compileScript(descriptor,{id:p});const template=compileTemplate({source:descriptor.template.content,filename:p,id:p,compilerOptions:{bindingMetadata:script.bindings}});assert.deepEqual(template.errors,[])
 }
 assert.equal(postCustomerAuth(customerAuthNext(undefined,true)),'/production/register')
 assert.equal(postCustomerAuth(customerAuthNext(undefined,false)),'/account')
})
test('identity-auth errors return to the correct generic panel, ordinary store route stays distinct',()=>{
 const start=read('server/api/customer-google/start.get.js'),finish=read('server/api/customer-google/callback.get.js')
 assert.match(start,/next==='production-register'\?'\/panel-login\?google=unavailable'/)
 assert.match(finish,/record\?\.next==='production-register'\?'\/panel-login\?google=failed'/)
 assert.match(read('pages/login.vue'),/route.query.next==='production-register'\)await navigateTo\('\/panel-login'/)
 assert.match(read('server/middleware/saba-survey.js'),/sendRedirect\(event,'\/panel-login\?production_return='/)
})

test('email password is offered before sending code and the owner role requires verified challenge',()=>{
 const store=read('components/Storefront.vue')
 assert.match(store,/identifierPhone.value='';emailPasswordMode.value=true/)
 assert.match(store,/@click="useEmailCode"/)
 assert.match(store,/await verifiedOwnerPassword\(\$fetch,email.value,password.value\)/)
 assert.doesNotMatch(store,/ownerPanelHref|ورود مدیر اصلی با رمز عبور/)
})
test('generic password only grants owner path after separate verified session; failure retains customer fallback',async()=>{
 const {verifiedOwnerPassword}=await import('../shared/verified-owner-password.mjs')
 const {webcrypto}=await import('node:crypto')
 const calls=[];const challenge={salt:'synthetic-salt',nonce:'a'.repeat(64),iterations:310000}
 const request=async(path,options)=>{calls.push([path,options]);if(path.endsWith('/challenge'))return challenge;if(path.endsWith('/login'))return {role:'admin'};return {role:'admin'}}
 assert.equal(await verifiedOwnerPassword(request,'test@example.invalid','synthetic-password',webcrypto),true)
 assert.equal(calls.length,3);assert.match(calls[1][1].body.proof,/^[a-f0-9]{64}$/);assert.ok(!('password' in calls[1][1].body))
 assert.equal(await verifiedOwnerPassword(async path=>{if(path.endsWith('/challenge'))return challenge;throw Object.assign(Error('rejected'),{statusCode:401})},'test@example.invalid','synthetic-password',webcrypto),false)
 await assert.rejects(verifiedOwnerPassword(async path=>{if(path.endsWith('/challenge'))return challenge;if(path.endsWith('/login'))return {role:'admin'};return {role:'customer'}},'test@example.invalid','synthetic-password',webcrypto),/session not confirmed/)
 await assert.rejects(verifiedOwnerPassword(async()=>{throw Object.assign(Error('limit'),{statusCode:429})},'test@example.invalid','synthetic-password',webcrypto),{statusCode:429})
})
