import test from 'node:test'
import assert from 'node:assert/strict'
import {reviseConfirmedProductPlan} from '../shared/saba-commercial-replan.mjs'
const asOf='1405/10/10',code='example',unit='ست'
const opts={code,unit,asOf,workingDays:['1405/10/08','1405/10/12','1405/10/13','1405/10/14'],previousTargets:[{date:'1405/10/08',quantity:50},{date:'1405/10/12',quantity:50}],fulfilledBefore:70,fulfilledComplete:true,capacity:{minimum:50,maximum:80},orders:[{id:'a',code,unit,confirmed:true,quantity:170,orderDate:'1405/10/01',dueDate:'1405/10/13'},{id:'b',code,unit,confirmed:true,quantity:100,orderDate:asOf,dueDate:'1405/10/14'}]}
test('new commercial demand replans only future days and retains prior plan/actual credit',()=>{
 const r=reviseConfirmedProductPlan(opts)
 assert.equal(r.ready,true);assert.equal(r.remaining,200);assert.deepEqual(r.frozen,[{date:'1405/10/08',quantity:50}])
 assert.equal(r.futureTargets.reduce((s,d)=>s+d.quantity,0),200);assert.equal(r.requiredDailyPace,67)
 assert.equal(r.scenario.extraWorkingDays,0);assert.equal(r.scenario.extraMinutesPerDay,null)
 assert.equal(r.requireManagerReview,true)
})
test('unverified or mixed product orders and incomplete actual cannot be treated as confirmed',()=>{
 assert.equal(reviseConfirmedProductPlan({...opts,fulfilledComplete:false}).reason,'actual-coverage-required')
 assert.equal(reviseConfirmedProductPlan({...opts,orders:[{...opts.orders[0],confirmed:false}]}).reason,'confirmed-orders-required')
 assert.equal(reviseConfirmedProductPlan({...opts,orders:[{...opts.orders[0],unit:'عدد'}]}).ready,false)
})
test('deadline no workday stays explicit, no fake holiday scheduling or automatic overtime',()=>{
 const r=reviseConfirmedProductPlan({...opts,orders:[{...opts.orders[0],dueDate:asOf}]})
 assert.equal(r.overdue,100);assert.equal(r.unscheduled,100);assert.equal(r.requiredDailyPace,null)
 assert.equal(r.scenario.extraWorkingDays,null)
})
test('overtime scenario requires actual standard shift duration, uses no automatic changes',()=>{
 const r=reviseConfirmedProductPlan({...opts,fulfilledBefore:0,capacity:{minimum:40,maximum:50},standardShiftMinutes:480})
 assert.equal(r.requiredDailyPace,90);assert.equal(r.scenario.extraWorkingDays,3);assert.equal(r.scenario.extraMinutesPerDay,384)
 assert.equal(r.futureTargets.every(d=>opts.workingDays.includes(d.date)),true)
})
