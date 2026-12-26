import test from 'node:test'
import assert from 'node:assert/strict'
import {augmentScopedCalendar} from '../shared/saba-scoped-calendar-delta.mjs'
test('scope-only historical receipt delta adds once after source cutoff and preserves unknown order counts',()=>{
 const base={asOf:'1405/09/29',rows:[{date:'1405/09/29',workshop:'1',orderedModels:2,actualTotals:[{stage:'cut',unit:'عدد',quantity:100}]}],months:[]}
 const delta=[{date:'1405/09/29',sourceAsOf:'1405/10/05',workshop:'1',stage:'cut',unit:'عدد',quantity:200},{date:'1405/10/01',sourceAsOf:'1405/10/05',workshop:'1',stage:'set',unit:'ست',quantity:50},{date:'1405/10/01',sourceAsOf:'1405/10/05',workshop:'2',stage:'cut',unit:'عدد',quantity:999},{date:'1405/09/29',sourceAsOf:'1405/09/29',workshop:'1',stage:'cut',unit:'عدد',quantity:100}]
 const result=augmentScopedCalendar(base,{allowed:['1']},delta,[{workshop:'1',month:'1405/10',producedModels:1},{workshop:'2',month:'1405/10',producedModels:99}])
 assert.equal(result.asOf,'1405/10/05');assert.equal(result.rows[0].actualTotals[0].quantity,300);assert.equal(result.rows[1].orderedModels,null);assert.equal(result.rows[1].actualTotals[0].quantity,50);assert.equal(result.months.length,1);assert.equal(base.rows[0].actualTotals[0].quantity,100)
})
