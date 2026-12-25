import test from 'node:test'
import assert from 'node:assert/strict'
import {proposedWorkshopForecast} from '../shared/saba-workshop-forecast.mjs'
test('Dey has 19 verified working days, integer targets and no omitted-month zero',()=>{
 const r=proposedWorkshopForecast({month:'1405/10',shop:'1',goods:[{code:'4010001',name:'ست آزمایشی',basis:'ست'},{code:'3050001',name:'روبالشی آزمایشی',basis:'عدد'}],history:[{code:'4010001',unit:'ست',month:'1405/07',workdays:20,quantity:200},{code:'4010001',unit:'ست',month:'1405/09',workdays:20,quantity:400},{code:'3050001',unit:'عدد',month:'1405/08',workdays:20,quantity:1.75},{code:'3050001',unit:'عدد',month:'1405/09',workdays:20,quantity:100}]})
 assert.equal(r.ready,true);assert.equal(r.days.length,19);assert.ok(!r.days.includes('1405/10/01'));assert.ok(!r.days.includes('1405/10/16'));assert.equal(r.excludedFractional,1)
 const set=r.rows.find(x=>x.unit==='ست'),single=r.rows.find(x=>x.unit==='عدد');assert.equal(set.target,285);assert.equal(single.target,95);assert.equal(set.months,2);assert.equal(single.months,1)
 for(const x of r.rows){assert.equal(x.byDay.reduce((s,d)=>s+d.qty,0),x.target);assert.equal(x.decades.reduce((s,d)=>s+d.quantity,0),x.target);assert.ok(x.byDay.every(d=>Number.isSafeInteger(d.qty)))}
 assert.equal(r.totals.length,2)
})
