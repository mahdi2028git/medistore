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

test('main owner can choose the existing password challenge before either customer identifier form',()=>{
 const store=read('components/Storefront.vue'),dashboard=read('pages/dashboard.vue')
 assert.ok(store.indexOf('class="owner-direct-login"')<store.indexOf('class="identifier-form"'))
 assert.match(store,/:href="ownerPanelHref">ورود مدیر اصلی با رمز عبور/)
 assert.match(store,/بدون ارسال کد تأیید ایمیل یا پیامک/)
 assert.ok(dashboard.indexOf('class="owner-password-heading"')<dashboard.indexOf('class="manager-customer-login"'))
 const flow=dashboard.slice(dashboard.indexOf('async function adminLogin()'),dashboard.indexOf('const mobileNav='))
 assert.match(flow,/\/dashboard\/imed-manager\/api\/login\/challenge/)
 assert.match(flow,/PBKDF2/);assert.match(flow,/HMAC/)
 assert.match(flow,/verified\?\.role!=='admin'/)
 assert.doesNotMatch(flow,/otp|email-access/i)
})
