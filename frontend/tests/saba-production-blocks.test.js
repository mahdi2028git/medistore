import test from 'node:test'
import assert from 'node:assert/strict'
import {allocateProductionBlocks} from '../shared/saba-production-blocks.mjs'
const asOf='1405/10/04',workingDays=['1405/10/04','1405/10/05','1405/10/06','1405/10/07','1405/10/08','1405/10/12','1405/10/13','1405/10/14','1405/10/16','1405/10/19','1405/10/20','1405/10/21']
const task={id:'a',shop:'1',code:'example',stage:'برش',unit:'عدد',remaining:500,dailyCapacity:200,resource:'cut-table',dueDate:'1405/10/07',dependencies:[],capacityConfirmed:true}
test('500-unit job gets exactly three working days, with SKU/day qty, not spread across month',()=>{
 const r=allocateProductionBlocks({asOf,workingDays,tasks:[task],coverageConfirmed:true,previousAssignments:[{date:'1405/10/01',quantity:50}]})
 assert.deepEqual(r.assignments.map(x=>[x.date,x.quantity]),[['1405/10/05',200],['1405/10/06',200],['1405/10/07',100]])
 assert.equal(r.frozen[0].quantity,50);assert.equal(r.decades[0].assignments.length,3);assert.equal(r.unallocated.length,0)
})
test('same shop/resource is not double allocated; independent resources/workshops can run concurrently',()=>{
 const r=allocateProductionBlocks({asOf,workingDays,tasks:[task,{...task,id:'b',code:'another',remaining:100,dueDate:'1405/10/08'},{...task,id:'c',shop:'2',remaining:100},{...task,id:'d',code:'sewn',stage:'محصول نیمه‌ساخته',resource:'sewing',remaining:100,dependencies:['a'],dueDate:'1405/10/12'}],coverageConfirmed:true})
 assert.equal(r.assignments.find(x=>x.id==='b').date,'1405/10/08');assert.equal(r.assignments.find(x=>x.id==='c').date,'1405/10/05');assert.equal(r.assignments.find(x=>x.id==='d').date,'1405/10/08')
})
test('missing capacity and dependencies stay unresolved, no fake holidays or unknown actual',()=>{
 assert.equal(allocateProductionBlocks({asOf,workingDays,tasks:[task]}).reason,'actual-coverage-required')
 const r=allocateProductionBlocks({asOf,workingDays,tasks:[{...task,dailyCapacity:null},{...task,id:'b',dependencies:['a']}],coverageConfirmed:true})
 assert.deepEqual(r.unallocated.map(x=>x.reason),['capacity-or-resource-unknown','dependency-incomplete']);assert.equal(r.assignments.length,0)
})
