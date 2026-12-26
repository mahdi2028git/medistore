import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {safeProductionReturn,productionOwnerLoginHref} from '../shared/saba-production-login.mjs'
import {internalProductionScope} from '../shared/saba-internal-access.mjs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('safe owner login return preserves production filters, old bookmark aliases, rejects redirects',()=>{
 assert.equal(safeProductionReturn('/production?workshop=1&month=1405%2F10'),'/production?workshop=1&month=1405%2F10')
 assert.equal(safeProductionReturn('/dashboard/saba-product-targets?workshop=2&month=1405%2F10'),'/production/targets?workshop=2&month=1405%2F10')
 assert.equal(safeProductionReturn('/production/calculator/#estimate'),'/production/calculator#estimate')
 assert.equal(safeProductionReturn('/production?next=https://evil.invalid&key=secret&workshop=1'),'/production?workshop=1')
 for(const x of ['//evil.invalid/production','https://evil.invalid/production','/production-order','/production-catalog','/dashboard','/production/../orders','/production\\evil','/production%2Ftargets',null,['/production']])assert.equal(safeProductionReturn(x),null)
 assert.equal(productionOwnerLoginHref('/production?workshop=1'),'/dashboard?mode=owner&production_return=%2Fproduction%3Fworkshop%3D1')
})
test('actual verified legacy admin identity shape keeps full manager access, customer email alone denied',async()=>{
 const src=read('server/utils/saba-internal-access.js').split('export async function requireSabaPlanningManager')[0].replace(/^import .*$/gm,'').replace('export async function requireInternalProduction','return async function requireInternalProduction')
 const make=actor=>new Function('identity','internalProductionScope','setHeader','createError',src)(async()=>actor,internalProductionScope,()=>{},e=>Object.assign(Error(e.statusMessage),e))
 const admin=await make({admin:true,status:'admin',user:null,db:{prepare(){throw Error('must not inspect customer role')}}})({context:{}})
 assert.deepEqual(admin,{admin:true,manager:true,allowed:['1','2']})
 const customer={admin:false,status:'unregistered',user:{id:123},db:{prepare:()=>({bind:()=>({first:async()=>null})})}}
 await assert.rejects(make(customer)({context:{}}),{statusCode:403})
})
test('production 401/403 page has proper owner sign-in and dashboard only returns after verified admin session',()=>{
 const err=read('error.vue'),{descriptor,errors}=parse(err);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'error.vue',id:'saba-owner-return'}).errors,[])
 assert.match(err,/ورود مدیر اصلی صبا/);assert.match(err,/productionOwnerLoginHref\(productionReturn\)/)
 const dashboard=read('pages/dashboard.vue');assert.match(dashboard,/account.value\?\.role==='admin'\)await navigateTo\(productionReturn/);assert.match(dashboard,/if\(verified\?\.role!=='admin'\)throw Error/);assert.match(dashboard,/window.location.replace\(productionReturn\?\?/);assert.doesNotMatch(dashboard,/role\s*=\s*['"]admin['"]/)
})
