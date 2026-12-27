import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {postCustomerAuth,customerAuthNext} from '../shared/customer-landing.mjs'
import {classifyCustomerIdentifier} from '../utils/customer-identifier.mjs'
const code=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
const handler=code.slice(code.indexOf('const identifier=ref'),code.indexOf('function profileSessionEnded'))
const ref=value=>({value})
function run({enabled=true,checked=true,next='cart',panel=false,workshopTarget=null,owner=false,fail=false}={}){
 const vars={ref,watch:()=>{},classifyCustomerIdentifier,verifiedOwnerPassword:async()=>owner,safeProductionReturn:()=>null,postCustomerAuth,authNext:ref(customerAuthNext(next,panel)),smsEntry:ref(null),emailOtpEnabled:ref(enabled),emailOtpChecked:ref(checked),authBusy:ref(false),authMessage:ref(''),online:ref(true),email:ref(''),password:ref(''),showPassword:ref(false),user:ref(null),route:{query:{next}},workshopLogin:ref(workshopTarget)}
 const req=[],paths=[]
 vars.$fetch=async(path,options)=>{req.push([path,options?.body]);if(fail)throw Object.assign(Error('rejected'),{statusCode:401});return path==='/api/me'?{id:123,role:'customer'}:{user:{id:123}}}
 vars.window={location:{assign:path=>paths.push(path),replace:path=>paths.push(path)}}
 const x=Function(...Object.keys(vars),handler+';return {identifier,identifierKind,identifierPhone,emailPasswordMode,fallbackEmail,deliveryFallback,chooseIdentifier,restartIdentifier,phonePassword,smsUnavailable,fallbackToEmail,emailUnavailable,useEmailCode,authenticate}')(...Object.values(vars))
 return {...x,vars,req,paths}
}
test('SMS outage moves to email field then email failure moves to existing password without new account',async()=>{
 const x=run({panel:true,next:undefined})
 x.identifier.value='09123456789';x.chooseIdentifier();x.smsUnavailable()
 assert.equal(x.identifierKind.value,'phone-fallback');assert.equal(x.identifierPhone.value,'09123456789')
 x.fallbackEmail.value='synthetic@example.test';x.fallbackToEmail()
 assert.equal(x.identifierKind.value,'email');assert.equal(x.emailPasswordMode.value,false)
 x.emailUnavailable();assert.equal(x.emailPasswordMode.value,true)
 x.vars.password.value='existing-secret';await x.authenticate()
 assert.deepEqual(x.req.map(r=>r[0]),['/api/login','/api/me'])
 assert.equal(x.paths[0],'/production/register')
 assert.doesNotMatch(code,/\/api\/register/)
})
test('both channels unavailable permits only existing linked phone password; wrong password never navigates',async()=>{
 const x=run({enabled:false,fail:true})
 x.identifier.value='09123456789';x.chooseIdentifier();x.smsUnavailable()
 assert.equal(x.identifierKind.value,'phone-password')
 x.vars.password.value='existing-secret';await x.authenticate()
 assert.deepEqual(x.req,[['/api/customer-sms/password',{phone:'09123456789',password:'existing-secret'}]])
 assert.deepEqual(x.paths,[]);assert.match(x.vars.authMessage.value,/رمز تعیین نکرده/)
})
test('owner password and workshop return stay on previously verified routes',async()=>{
 const a=run({owner:true});a.identifier.value='synthetic@example.test';a.chooseIdentifier();a.vars.password.value='existing-secret';await a.authenticate()
 assert.deepEqual(a.paths,['/dashboard?mode=owner']);assert.equal(a.req.length,0)
 const target='/production/workshop-report?mode=calculator&workshop=1',b=run({workshopTarget:target});b.identifier.value='synthetic@example.test';b.chooseIdentifier();b.vars.password.value='existing-secret';await b.authenticate()
 assert.deepEqual(b.paths,[target]);assert.deepEqual(b.req.map(r=>r[0]),['/api/login','/api/me'])
})
test('delivery components emit fallback only for sending errors or disabled status',()=>{
 const sms=readFileSync(new URL('../components/SmsCustomerEntry.vue',import.meta.url),'utf8'),email=readFileSync(new URL('../components/EmailOtpEntry.vue',import.meta.url),'utf8')
 assert.match(sms,/loaded&&!ready&&!recovery.value&&!props.linkMode\)emit\('unavailable'\)/)
 assert.match(sms,/status>=500\|\|status===403\|\|status===429/)
 assert.match(email,/status>=500\|\|status===403\|\|status===429\)emit\('unavailable'\)/)
})
