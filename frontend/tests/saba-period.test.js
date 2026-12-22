import test from 'node:test'
import assert from 'node:assert/strict'
import {periodPlan, monthDays} from '../shared/saba-period.mjs'
import {completeSetCount} from '../shared/saba-capacity.mjs'
const month='1405-09'
const job=(workshop='1')=>({
 row:{month,workshop,product:'گان',unit:'single',confirmed:true,steps:[
 {name:'برش',plan:null,logs:[{day:2,shift:1,minutes:110,stop:10,good:80,waste:20}]}]},
 mix:[[{day:1,shift:1,person:'P1',machine:'M',time:50}]],target:90,demand:100
})
const plan=()=>({month,start:1,end:7,confirmed:true,jobs:[job()],slots:['person','machine'].map((type,i)=>({
 type,id:i?'M':'p۱',day:1,shift:1,minutes:120,loss:20
}))})
test('actual vs target and bottleneck use net time',()=>{
 const p=plan()
 const r=periodPlan(p).results[0]
 assert.deepEqual([r.ceiling,r.actual,r.covered,r.variance],[40,80,40,-10])
 p.start=8;p.end=14
 assert.ok(periodPlan(p).reason)
 assert.equal(monthDays('1403-12'),30)
 assert.equal(monthDays('1404-12'),29)
})
test('one budget across workshops for both workers and machines',()=>{
 const p=plan()
 p.jobs.push(job('2'))
 assert.deepEqual(periodPlan(p).remaining.map(s=>s.left),[0,0])
 for(const s of p.slots){
  s.loss++
  assert.match(periodPlan(p).reason,/بیش از ظرفیت/)
  s.loss--
 }
 p.slots.push({...p.slots[0],id:'P1'})
 assert.match(periodPlan(p).reason,/تکراری/)
})
test('unknowns, explicit zeros and complete sets',()=>{
 const p=plan(),j=p.jobs[0],s=j.row.steps[0]
 j.demand=''
 assert.equal(periodPlan(p).results[0].covered,null)
 j.row.unit='set'
 const goodSets=completeSetCount([1000,600,400].map(good=>({good,perSet:1})))
 Object.assign(s.logs[0],{goodSets,wasteSets:0})
 assert.equal(periodPlan(p).results[0].actual,400)
 s.logs[0].goodSets=0
 assert.equal(periodPlan(p).results[0].ceiling,0)
 s.logs=[]
 assert.equal(periodPlan(p).results[0].ceiling,null)
 j.mix[0][0].time=0
 assert.equal(periodPlan(p).results[0].ceiling,0)
 assert.equal(periodPlan(p).results[0].actual,null)
})

test('holiday resource shifts cannot be allocated but actual logs remain separate',()=>{
 const p=plan()
 p.month='1405-10';p.jobs[0].row.month=p.month
 for(const s of p.slots)s.day=3
 p.jobs[0].mix[0][0].day=3
 assert.match(periodPlan(p).reason,/تعطیل/)
})
