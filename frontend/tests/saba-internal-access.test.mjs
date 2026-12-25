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
