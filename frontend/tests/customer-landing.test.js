import test from 'node:test'
import assert from 'node:assert/strict'
import {assignedCustomerHome,safeCustomerHome,postCustomerAuth} from '../shared/customer-landing.mjs'
test('workshop leads are routed only by their active server-assigned workshop',()=>{
 for(const [affiliation,shop] of [['workshop1',1],['workshop2',2]]){
  const profile=assignedCustomerHome({state:'active',role:'workshop_lead',affiliation})
  assert.equal(profile.path,'/production/workshop-report?workshop='+shop)
  assert.equal(safeCustomerHome(profile),profile.path)
 }
 for(const state of ['pending','revoked','unregistered']){
  const p=assignedCustomerHome({state,role:'workshop_lead',affiliation:'workshop1'})
  assert.equal(p.role,'customer');assert.equal(p.path,'/account');assert.equal(safeCustomerHome(p),'/account')
 }
 assert.notEqual(assignedCustomerHome({state:'active',role:'workshop_lead',affiliation:'office'}).path,'/production/workshop-report?workshop=1')
 assert.notEqual(assignedCustomerHome({state:'active',role:'admin',affiliation:'office'}).path,'/dashboard')
})
test('untrusted destinations cannot open privileged paths; explicit cart/order navigation preserved',()=>{
 for(const p of ['https://evil.test','/dashboard','/dashboard/admin','/production/workshop-report?workshop=5'])assert.equal(safeCustomerHome({state:'active',path:p}),'/account')
 assert.equal(postCustomerAuth('cart'),'/cart');assert.equal(postCustomerAuth('orders'),'/orders')
 assert.equal(postCustomerAuth('account'),'/account');assert.equal(postCustomerAuth('/dashboard'),'/account?home=1')
})

test('role lookup derives account id from session, and all three auth methods land safely',async()=>{
 const {readFileSync}=await import('node:fs')
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const api=read('../server/api/customer-home.get.js'),store=read('../components/Storefront.vue'),sms=read('../components/SmsCustomerEntry.vue'),google=read('../server/api/customer-google/callback.get.js')
 assert.match(api,/await currentUser\(event\)/);assert.match(api,/bind\(user.id\)/);assert.doesNotMatch(api,/getQuery\(|readBody\(/)
 assert.match(store,/roleProfile.value=await \$fetch\('\/api\/customer-home'\)/)
 assert.match(store,/route.query.home==='1'&&assignedHome.value!=='\/account'/)
 assert.match(store,/\/account\?home=1/);assert.match(sms,/\/account\?home=1/)
 assert.match(google,/postCustomerAuth\(record.auto\?undefined:destination\(record.next\)\)/)
})

test('legacy exact staff homes resolve canonical and arbitrary legacy paths remain denied',()=>{assert.equal(safeCustomerHome({state:'active',path:'/dashboard/planning'}),'/production/register');assert.equal(safeCustomerHome({state:'active',path:'/workshop-daily-report?workshop=1'}),'/production/workshop-report?workshop=1');assert.equal(safeCustomerHome({state:'active',path:'/workshop-daily-report?workshop=5'}),'/account')})
