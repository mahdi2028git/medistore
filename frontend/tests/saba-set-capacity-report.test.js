import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {setCapacityEvidence,setOrderEstimate,setGoalPeriods} from '../shared/saba-set-capacity-report.mjs'
test('working-date final receipts, odd lower/upper halves, latest snapshot and month-to-date',()=>{
 const rows=[['1405/07/19',100],['1405/07/26',200],['1405/07/27',300],['1405/07/28',400],['1405/08/04',500],['1405/10/01',9999],['1405/10/06',9000]].map(([date,quantity])=>({date,quantity,sourceAsOf:'1405/10/05'}))
 const e=setCapacityEvidence(rows,'1405/10/05','1405/10')
 assert.equal(e.days,5);assert.equal(e.lower,150);assert.equal(e.mean,300);assert.equal(e.upper,450);assert.equal(e.excluded,1);assert.equal(e.sourceAsOf,'1405/10/05')
})
test('conservative order hours and nominal stage comparison are not delivery promise',()=>{
 const e=setOrderEstimate(200,{lower:655.5555556,mean:1163.1579},480,null)
 assert.ok(Math.abs(e.lower.hours-2.44068)<0.001);assert.ok(Math.abs(e.mean.hours-1.37557)<0.001);assert.equal(e.nominal.nominalPerHour,80);assert.equal(e.nominalExample,true)
 assert.equal(setOrderEstimate(200,{lower:655,mean:1163},null,null).lower,null)
 assert.equal(setOrderEstimate(0,{lower:655},480,null),null)
})
test('periods count workdays; baseline never reduced, null real output stays unknown',()=>{
 const goal=setGoalPeriods({month:'1405/10',today:'1405/10/05',base:190,special:[{code:'4010001',unit:'ست',date:'1405/10/05',quantity:40,covered:30},{code:'4010001',unit:'ست',date:'1405/10/05',quantity:20,covered:null}],evidence:{lower:655.555,recorded:[]},confirmed:30,storefront:20})
 assert.equal(goal.periods.at(-1).workdays,19);assert.equal(goal.periods.slice(0,3).reduce((n,r)=>n+r.workdays,0),19);assert.equal(goal.periods.at(-1).base,190);assert.equal(goal.periods.at(-1).specialNet,10);assert.equal(goal.periods.at(-1).specialUnknown,20);assert.equal(goal.monthlyProposed,200);assert.equal(goal.periods.at(-1).actual,null)
 const unknown=setGoalPeriods({month:'1405/10',today:'1405/10/05',evidence:{lower:655.555,recorded:[]}})
 assert.equal(unknown.periods.at(-1).base,null);assert.equal(unknown.monthlyProposed,null);assert.equal(unknown.periods.at(-1).dedicatedLowerCapacity,12455)
})
test('private report route and presentation compile',()=>{
 const source=readFileSync(new URL('../pages/saba-set-capacity-report.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(source);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'report.vue',id:'capacity'}).errors,[])
 assert.match(readFileSync(new URL('../server/api/planning/saba-set-capacity-report.get.js',import.meta.url),'utf8'),/await requireSabaPlanningManager/)
 assert.match(readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8'),/dashboard\/saba-set-capacity-report/)
})
