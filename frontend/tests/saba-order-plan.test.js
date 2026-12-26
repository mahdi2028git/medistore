import test from 'node:test'
import assert from 'node:assert/strict'
import {officialCalendarKnown,isOfficialHoliday} from '../shared/saba-period.mjs'
import {monthCalendar,orderTarget,computeOrderPlan,progressAsOf,priorMonth,spread,bufferTarget} from '../shared/saba-order-plan.mjs'
const row={code:'4010001',name:'ست نمونه',unit:'ست'}
test('calendar editions and exact Dey: 20 workdays total, 19 remaining, no 2 or 16 Dey',()=>{
 const c=monthCalendar('1405/10/01',[],'1405/10/05')
 assert.equal(c.all.length,20);assert.equal(c.days.length,19);assert.equal(c.elapsed.length,1)
 assert.deepEqual([1,2,3].map(n=>c.days.filter(d=>Math.ceil(Number(d.slice(-2))/10)===n).length),[5,6,8])
 assert.ok(!c.all.includes('1405/10/02')&&!c.all.includes('1405/10/16'))
 assert.equal(monthCalendar('1405/10/01',['1405/10/05'],'1405/10/05').days.length,18)
 assert.ok(officialCalendarKnown('1406-01'));assert.ok(isOfficialHoliday('1406-10',23));assert.equal(monthCalendar('1407/01/01').days.length,0)
 assert.equal(priorMonth('1405/01'),'1404/12')
})
test('history fallback from actual production orders, explicit zero, partial commercial and unknowns',()=>{
 const hist=[{code:row.code,unit:'ست',quantity:1234.5,orderCount:2,asOf:'1405/09/29'}]
 assert.equal(orderTarget(row,hist).target,1234)
 assert.equal(orderTarget(row,[]).target,null)
 assert.equal(orderTarget({...row,regular:'۰'},hist).target,null)
 assert.equal(orderTarget({...row,regular:0,special:0,submitted:true},hist).target,0)
 const c=orderTarget({...row,regular:100,special:20,submitted:true,freeFinished:30},hist);assert.equal(c.demand,120);assert.equal(c.target,90)
 assert.equal(orderTarget({...row,regular:100,submitted:true},hist).target,null)
 assert.equal(orderTarget({...row,regular:100,special:20,submitted:true},hist).netConfirmed,false)
 assert.equal(orderTarget({...row,priorManual:100},[]).target,null)
 assert.equal(orderTarget({...row,priorManual:100,priorSource:'سند'},[]).target,100)
 assert.equal(orderTarget({...row,unit:'عدد'},hist).target,null)
})
test('buffer bounds, explicit zero, shared allocations, shortfalls, daily schedule and no double-count sets',()=>{
 const item={...row,regular:190,special:0,submitted:true,freeFinished:0,openingCut:0,lead:2,safety:1,review:1,cutCap:6,finishCap:9,capacityConfirmed:true}
 const plan={from:'1405/10/05',rows:[item,{...item,code:row.code}],closed:[],allocationsConfirmed:true}
 const r=computeOrderPlan(plan,'1405/10/01').result[0]
 assert.equal(r.demand.target,190);assert.equal(r.buffer.min,30);assert.equal(r.buffer.max,40);assert.equal(r.cut,220)
 assert.equal(r.finishCapacity,171);assert.equal(r.finishShortfall,19);assert.equal(r.cutShortfall,106)
 assert.equal(r.firstCutShortage.date,'1405/10/05')
 assert.equal(r.byDay.reduce((n,x)=>n+x.finish,0),190);assert.equal(r.byDay.reduce((n,x)=>n+x.cut,0),220)
 assert.equal(computeOrderPlan(plan,'1405/10/01').result.length,1)
 assert.equal(computeOrderPlan({...plan,allocationsConfirmed:false},'1405/10/01').result[0].finishCapacity,null)
 assert.equal(bufferTarget({...item,min:50,max:40},190,19).carry,null)
 assert.equal(bufferTarget({...item,min:0,max:0,carry:0},190,19).carry,0)
 assert.deepEqual(spread(4,['a','b','c']).map(x=>x.qty),[1,1,2])
})
test('progress never assumes missing day zero; actual zero is valid, required rate and decade variance',()=>{
 const item={...row,regular:190,special:0,submitted:true,freeFinished:0,actual:{'1405/10/05':{finish:5},'1405/10/06':{finish:0}}}
 const calc=x=>computeOrderPlan({from:'1405/10/05',rows:[x]},'1405/10/01').result[0]
 const p=progressAsOf(calc(item),'1405/10/06')
 assert.equal(p.actual,5);assert.equal(p.target,20);assert.equal(p.variance,-15);assert.equal(p.decadeVariance,-15);assert.equal(p.remainingRate,11);assert.equal(p.requiredIncrease,340)
 const unknown=progressAsOf(calc(item),'1405/10/07')
 assert.equal(unknown.actual,5);assert.equal(unknown.complete,false);assert.equal(unknown.variance,null);assert.equal(unknown.remainingRate,null)
})

test('verified off-plan receipts count toward progress without creating a holiday target',()=>{
 const item={code:'sample',name:'نمونه',unit:'عدد',regular:190,special:0,submitted:true,freeFinished:0,actual:{'1405/10/01':{finish:12},'1405/10/05':{finish:5},'1405/10/06':{finish:0}}}
 const {result}=computeOrderPlan({rows:[item],from:'1405/10/05',closed:['1405/10/01']},'1405/10/01')
 const r=result[0],p=progressAsOf(r,'1405/10/06')
 assert.equal(r.byDay.some(d=>d.date==='1405/10/01'),false)
 assert.equal(r.offPlanActual[0].actualFinish,12)
 assert.equal(p.actual,17)
 assert.equal(p.knownDays,2)
 assert.equal(p.elapsedDays,2)
})
