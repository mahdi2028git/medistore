import test from 'node:test'
import assert from 'node:assert/strict'
import {proposedWorkshopForecast} from '../shared/saba-workshop-forecast.mjs'
test('Dey has 20 verified working days, integer targets and no omitted-month zero',()=>{
 const r=proposedWorkshopForecast({month:'1405/10',shop:'1',goods:[{code:'4010001',name:'ست آزمایشی',basis:'ست'},{code:'3050001',name:'روبالشی آزمایشی',basis:'عدد'}],history:[{code:'4010001',unit:'ست',month:'1405/07',workdays:20,quantity:200},{code:'4010001',unit:'ست',month:'1405/09',workdays:20,quantity:400},{code:'3050001',unit:'عدد',month:'1405/08',workdays:20,quantity:1.75},{code:'3050001',unit:'عدد',month:'1405/09',workdays:20,quantity:100}]})
 assert.equal(r.ready,true);assert.equal(r.days.length,20);assert.ok(r.days.includes('1405/10/01'));assert.ok(!r.days.includes('1405/10/02'));assert.ok(!r.days.includes('1405/10/16'));assert.equal(r.excludedFractional,1)
 const set=r.rows.find(x=>x.unit==='ست'),single=r.rows.find(x=>x.unit==='عدد');assert.equal(set.target,300);assert.equal(single.target,100);assert.equal(set.months,2);assert.equal(single.months,1)
 for(const x of r.rows){assert.equal(x.byDay.reduce((s,d)=>s+d.qty,0),x.target);assert.equal(x.decades.reduce((s,d)=>s+d.quantity,0),x.target);assert.ok(x.byDay.every(d=>Number.isSafeInteger(d.qty)))}
 assert.equal(r.totals.length,2)
})

test('each selected month uses its own previous three months, known working days and no stale dates',()=>{
 const goods=[{code:'4010001',name:'ست آزمایشی',basis:'ست'}],history=[
  {code:'4010001',unit:'ست',month:'1405/07',workdays:20,quantity:9900},
  {code:'4010001',unit:'ست',month:'1405/08',workdays:20,quantity:200},
  {code:'4010001',unit:'ست',month:'1405/09',workdays:20,quantity:400},
  {code:'4010001',unit:'ست',month:'1405/10',workdays:20,quantity:600},
  {code:'4010001',unit:'ست',month:'1405/11',workdays:20,quantity:800},
  {code:'4010001',unit:'ست',month:'1405/12',workdays:20,quantity:1000},
 ]
 const args={shop:'1',goods,history},bahman=proposedWorkshopForecast({...args,month:'1405/11'}),esfand=proposedWorkshopForecast({...args,month:'1405/12'})
 assert.equal(bahman.days.length,19);assert.equal(esfand.days.length,18)
 assert.deepEqual(bahman.sourceMonths,['1405/10','1405/09','1405/08']);assert.deepEqual(esfand.sourceMonths,['1405/11','1405/10','1405/09'])
 assert.equal(bahman.rows[0].target,380);assert.equal(esfand.rows[0].target,540)
 for(const [month,plan] of [['1405/11',bahman],['1405/12',esfand]]){assert.ok(plan.days.every(d=>d.startsWith(month+'/')));assert.equal(plan.rows[0].byDay.reduce((n,r)=>n+r.qty,0),plan.rows[0].target)}
 const nowruz=proposedWorkshopForecast({...args,month:'1406/01'});assert.equal(nowruz.ready,true);assert.deepEqual(nowruz.sourceMonths,['1405/12','1405/11','1405/10'])
 const noData=proposedWorkshopForecast({...args,month:'1406/06'});assert.equal(noData.ready,false);assert.equal(noData.reason,'history-missing');assert.deepEqual(noData.totals,[])
 const unknown=proposedWorkshopForecast({...args,month:'1407/01'});assert.equal(unknown.ready,false);assert.equal(unknown.reason,'calendar-unknown');assert.deepEqual(unknown.days,[])
 const closed=proposedWorkshopForecast({...args,month:'1405/11',closed:[bahman.days[0]]});assert.equal(closed.days.length,18);assert.ok(!closed.days.includes(bahman.days[0]))
})
