import test from 'node:test'
import assert from 'node:assert/strict'
import {assignedCustomerHome,safeCustomerHome,postCustomerAuth} from '../shared/customer-landing.mjs'
test('workshop leads are routed only by their active server-assigned workshop',()=>{
 for(const [affiliation,shop] of [['workshop1',1],['workshop2',2]]){
  const profile=assignedCustomerHome({state:'active',role:'workshop_lead',affiliation})
  assert.equal(profile.path,'/workshop-daily-report?workshop='+shop)
  assert.equal(safeCustomerHome(profile),profile.path)
 }
 for(const state of ['pending','revoked','unregistered']){
  const p=assignedCustomerHome({state,role:'workshop_lead',affiliation:'workshop1'})
  assert.equal(p.role,'customer');assert.equal(p.path,'/account');assert.equal(safeCustomerHome(p),'/account')
 }
 assert.notEqual(assignedCustomerHome({state:'active',role:'workshop_lead',affiliation:'office'}).path,'/workshop-daily-report?workshop=1')
 assert.notEqual(assignedCustomerHome({state:'active',role:'admin',affiliation:'office'}).path,'/dashboard')
})
test('untrusted destinations cannot open privileged paths; explicit cart/order navigation preserved',()=>{
 for(const p of ['https://evil.test','/dashboard','/dashboard/admin','/workshop-daily-report?workshop=5'])assert.equal(safeCustomerHome({state:'active',path:p}),'/account')
 assert.equal(postCustomerAuth('cart'),'/cart');assert.equal(postCustomerAuth('orders'),'/orders')
 assert.equal(postCustomerAuth('account'),'/account');assert.equal(postCustomerAuth('/dashboard'),'/account?home=1')
})
