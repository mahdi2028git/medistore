import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {classifyCustomerIdentifier} from '../utils/customer-identifier.mjs'

test('customer identifier routes conventional emails including Gmail without OAuth',()=>{
 assert.deepEqual(classifyCustomerIdentifier(' user@gmail.com '),{kind:'email',value:'user@gmail.com'})
 assert.deepEqual(classifyCustomerIdentifier('name+tag@example.org'),{kind:'email',value:'name+tag@example.org'})
 assert.equal(classifyCustomerIdentifier('user@@example.org'),null)
})

test('normalizes Iranian mobile formats and Persian/Arabic digits',()=>{
 for (const phone of ['09123456789','۰۹۱۲۳۴۵۶۷۸۹','٠٩١٢٣٤٥٦٧٨٩','+98 912-345-6789','00989123456789','989123456789','9123456789'])
  assert.deepEqual(classifyCustomerIdentifier(phone),{kind:'phone',value:'09123456789'},phone)
 for(const bad of ['','02191015246','123','0912345678','+19123456789','abc','091234567891'])
  assert.equal(classifyCustomerIdentifier(bad),null,bad)
})
function component(path){
 const source=readFileSync(new URL('../components/'+path,import.meta.url),'utf8')
 const {descriptor,errors}=parse(source)
 assert.deepEqual(errors,[])
 const compiled=compileTemplate({source:descriptor.template.content,filename:path,id:'auth-test'})
 assert.deepEqual(compiled.errors,[])
 return descriptor
}
test('identifier-first screen still uses original email and Google routes, and embeds SMS',()=>{
 const {template,scriptSetup}=component('Storefront.vue')
 assert.match(template.content,/ایمیل یا شماره تلفن<input v-model.trim="identifier"/)
 assert.match(template.content,/v-if="!identifierKind" class="identifier-form"/)
 assert.match(template.content,/v-if="identifierKind==='email'" @submit.prevent="authenticate"/)
 assert.match(template.content,/embedded :embedded-phone="identifierPhone" :embedded-registration="register"/)
 assert.match(template.content,/@click="toggleRegistration"/)
 assert.match(template.content,/v-if="googleEnabled" class="page-link" :href="'\/api\/customer-google\/start\?next='\+googleNext">ادامه با گوگل/)
 assert.match(template.content,/type="button" disabled class="secondary">ادامه با گوگل/)
 assert.match(scriptSetup.content,/register\.value \? '\/api\/register' : '\/api\/login'/)
 assert.match(scriptSetup.content,/classifyCustomerIdentifier\(identifier\.value\)/)
 assert.match(template.content,/smsEntry\?\.recover\(\)/)
})
test('embedded SMS uses existing start/verify with automatic initial send, name and OTP',()=>{
 const {template,scriptSetup}=component('SmsCustomerEntry.vue')
 assert.match(scriptSetup.content,/watch\(\[\(\)=>props\.embeddedPhone,enabled\],.*void send\(\)/)
 assert.match(scriptSetup.content,/\/api\/customer-sms\/start/)
 assert.match(scriptSetup.content,/\/api\/customer-sms\/verify/)
 assert.match(scriptSetup.content,/register:registration\.value,name:name\.value/)
 assert.match(scriptSetup.content,/me\?\.id!==r\.user\.id/)
 assert.match(template.content,/v-if="!embedded\|\|recovery">شماره همراه/)
 assert.match(template.content,/v-if="registration&&!linkMode">نام و نام خانوادگی/)
 assert.match(template.content,/autocomplete="one-time-code"/)
 assert.match(template.content,/v-if="!embedded" type="button" class="secondary" :aria-expanded="expanded"/)
})

test('provider unavailability retains identifier, applies cooldown and offers explicit existing email or Google fallback',()=>{
 const {template,scriptSetup}=component('SmsCustomerEntry.vue'),parent=component('Storefront.vue')
 const send=scriptSetup.content.slice(scriptSetup.content.indexOf('async function send()'),scriptSetup.content.indexOf('async function verify()'))
 assert.match(send,/status===429\|\|!status\|\|status>=500/)
 assert.match(send,/retryAt\.value=Math\.max\(retryAt\.value,now\.value\+60000\)/)
 assert.match(send,/providerUnavailable\.value=true/)
 assert.doesNotMatch(send,/phone\.value\s*=|setTimeout\(|void send\(/)
 assert.match(template.content,/شماره واردشده حفظ شده است|providerUnavailable/)
 assert.match(template.content,/emit\('use-email'\)/)
 assert.match(parent.template.content,/@use-email="restartIdentifier"/)
 assert.match(parent.template.content,/ادامه با گوگل/)
})
