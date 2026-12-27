import test from 'node:test'
import assert from 'node:assert/strict'
import {internalProductionScope,scopedWorkshop,scopedCalendar} from '../shared/saba-internal-access.mjs'
import {publicCalendarSnapshot} from '../shared/saba-public-calendar-snapshot.mjs'
const active={user:{id:123},status:'active',admin:false}
test('anonymous, ordinary customers, pending and revoked cannot access internal calendar',()=>{
 for(const actor of [null,{user:{id:1},status:'unregistered'},{user:{id:1},status:'pending'},{user:{id:1},status:'revoked'},active]){
  const scope=internalProductionScope(actor,'customer',undefined)
  assert.deepEqual(scope.allowed,[]);assert.equal(scopedWorkshop(scope,'1'),null);assert.equal(scopedCalendar(publicCalendarSnapshot,scope).rows.length,0)
 }
})
test('authorized workshop is isolated, manager can view both',()=>{
 const scope=internalProductionScope(active,'workshop_lead','workshop1')
 assert.deepEqual(scope.allowed,['1']);assert.equal(scopedWorkshop(scope,'2'),null);assert.equal(scopedWorkshop(scope,undefined),'1')
 const snapshot=scopedCalendar(publicCalendarSnapshot,scope)
 assert.ok(snapshot.rows.length>0&&snapshot.rows.every(r=>r.workshop==='1'));assert.ok(snapshot.months.every(r=>r.workshop==='1'))
 assert.deepEqual(internalProductionScope(active,'planning_manager',null).allowed,['1','2'])
 assert.deepEqual(internalProductionScope({admin:true},null,null).allowed,['1','2'])
 assert.equal(scopedWorkshop(scope,['1','2']),null)
})

import {readFileSync} from 'node:fs'
test('actual hub middleware fails closed and leaves public order page alone',async()=>{
 const raw=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 const run=new Function('defineEventHandler','getRequestURL','currentImedAdmin','setHeader','sendRedirect','requireInternalProduction','scopedWorkshop','getQuery','createError',raw.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,e=>e,e=>e.admin,()=>{},()=>{},async e=>{if(!e.scope)throw Object.assign(Error('denied'),{statusCode:403});return e.scope},scopedWorkshop,e=>e.query??{},e=>Object.assign(Error('denied'),e))
 for(const path of ['/production','/dashboard/production']){
  const anon={pathname:path,context:{}};assert.equal(await run(anon),undefined);assert.equal(anon.context.productionPublicView,true);assert.equal(anon.context.internalProductionScope,undefined)
  const scope=internalProductionScope(active,'workshop_lead','workshop1')
  const denied={pathname:path,scope,query:{workshop:'2'},context:{}};assert.equal(await run(denied),undefined);assert.equal(denied.context.productionPublicView,true);assert.equal(denied.context.internalProductionScope,undefined)
  const allowed={pathname:path,scope,query:{workshop:'1'},context:{}};assert.equal(await run(allowed),undefined);assert.equal(allowed.context.productionPublicView,false);assert.equal(allowed.context.internalProductionScope,scope)
 }
 for(const path of ['/surveys','/production/reports','/production/calculator','/production/daily-report']){
  await assert.rejects(run({pathname:path}),{statusCode:403})
  const scope=internalProductionScope(active,'workshop_lead','workshop1')
  await assert.rejects(run({pathname:path,scope,query:{workshop:'2'}}),{statusCode:403})
  assert.equal(await run({pathname:path,scope,context:{},query:{workshop:'1'}}),undefined)
 }
 const manager=internalProductionScope(active,'planning_manager','office'),worker=internalProductionScope(active,'workshop_lead','workshop1')
 await assert.rejects(run({pathname:'/dashboard/saba-product-targets'}),{statusCode:403})
 await assert.rejects(run({pathname:'/dashboard/saba-product-targets',scope:worker}),{statusCode:403})
 assert.equal(await run({pathname:'/dashboard/saba-product-targets',scope:manager}),undefined)
 await assert.rejects(run({pathname:'/dashboard/saba-hourly-capacity'}),{statusCode:403})
 await assert.rejects(run({pathname:'/dashboard/saba-hourly-capacity',scope:worker}),{statusCode:403})
 assert.equal(await run({pathname:'/dashboard/saba-hourly-capacity',scope:manager}),undefined)
 for(const path of ['/production/targets','/production/hourly-capacity','/production/set-capacity','/production/settings','/production/cost','/production/evidence','/production/paper-reports','/production/management','/production/report-review']){
  await assert.rejects(run({pathname:path}),{statusCode:403});await assert.rejects(run({pathname:path,scope:worker}),{statusCode:403});assert.equal(await run({pathname:path,scope:manager}),undefined)
 }
 for(const path of ['/production/review','/production/flow','/production/cut-formulas']){
  await assert.rejects(run({pathname:path}),{statusCode:403});await assert.rejects(run({pathname:path,scope:worker}),{statusCode:403});assert.equal(await run({pathname:path,scope:manager}),undefined);await assert.rejects(run({pathname:path,scope:{admin:true,manager:true,allowed:['1','2']}}),{statusCode:403})
 }
 for(const path of ['/production/orders','/production/capacity-report','/production/team-archive']){await assert.rejects(run({pathname:path}),{statusCode:403});assert.equal(await run({pathname:path,admin:true,context:{}}),undefined)}
 assert.equal(await run({pathname:'/production-order'}),undefined)
})

test('dashboard production aliases the existing page',()=>assert.match(readFileSync(new URL('../pages/production.vue',import.meta.url),'utf8'),/alias:\[\s*'\/dashboard\/production'\s*\]/))
