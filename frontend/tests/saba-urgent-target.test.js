import test from 'node:test'
import assert from 'node:assert/strict'
import {urgentDaySummary,urgentDayEditable} from '../shared/saba-urgent-target.mjs'
test('daily urgent is priority within the program, not additional confirmed demand',()=>{
 const r={code:'4010001',name:'set',unit:'ست'},day='1405/10/05',o={...r,id:'x',confirmed:true,urgent:true,dueDate:day,quantity:200},a={...r,purpose:'x',date:day,stage:'ست',quantity:100}
 let [s]=urgentDaySummary([{...r,quantity:120}],[o,{...o,id:'y',urgent:false}],[a],day,true)
 assert.equal(s.priority,120);assert.equal(s.acceptedDue,200);assert.equal(s.assigned,100);assert.equal(s.unallocated,20)
 ;[s]=urgentDaySummary([{...r,quantity:20}],[o],[a],day,true);assert.equal(s.priority,100);assert.equal(s.unallocated,0)
 ;[s]=urgentDaySummary([{...r,quantity:120}],[o],[a],day,false);assert.equal(s.assigned,null);assert.equal(s.unallocated,null)
})
test('no historical, holiday or unknown official-calendar editing',()=>{
 assert.equal(urgentDayEditable('1405/10/05','1405/10/06'),false)
 assert.equal(urgentDayEditable('1405/10/01','1405/10/01'),true)
 assert.equal(urgentDayEditable('1405/10/02','1405/10/01'),false)
 assert.equal(urgentDayEditable('1405/10/05','1405/10/05',['1405/10/05']),false)
 assert.equal(urgentDayEditable('1420/01/05','1405/10/05'),false)
})

import {urgentPriorityDate} from '../shared/saba-urgent-target.mjs'
import {allocateProductionBlocks} from '../shared/saba-production-blocks.mjs'
test('daily urgent target advances accepted matching work without changing due date or demand',()=>{
 const day='1405/10/06',asOf='1405/10/05',o={code:'4010001',unit:'ست',dueDate:'1405/10/15',urgent:true,confirmed:true}
 const rows=[{...o,date:day,quantity:200}]
 assert.equal(urgentPriorityDate(o,rows,asOf),day);assert.equal(urgentPriorityDate({...o,confirmed:false},rows,asOf),o.dueDate)
 const base={shop:'1',unit:'ست',stage:'ست',remaining:200,resource:'sew',dailyCapacity:200,dependencies:[],capacityConfirmed:true}
 const result=allocateProductionBlocks({asOf,workingDays:[day,'1405/10/07'],coverageConfirmed:true,tasks:[{...base,id:'normal',code:'4010002',dueDate:'1405/10/10'},{...base,id:'urgent',code:o.code,dueDate:o.dueDate,priorityDate:urgentPriorityDate(o,rows,asOf)}]})
 assert.equal(result.assignments[0].id,'urgent');assert.equal(result.assignments[0].dueDate,o.dueDate);assert.equal(result.assignments.reduce((n,r)=>n+r.quantity,0),400)
})

import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
test('daily urgent manager and calendar entry point render',()=>{
 const source=readFileSync(new URL('../components/SabaDailyUrgentTargets.vue',import.meta.url),'utf8')
 const {descriptor,errors}=parse(source);assert.deepEqual(errors,[])
 const rendered=compileTemplate({source:descriptor.template.content,filename:'SabaDailyUrgentTargets.vue',id:'urgent-test'})
 assert.deepEqual(rendered.errors,[])
 assert.match(source,/state.editable/);assert.match(source,/ذخیره هدف ویژه روز/)
 assert.match(readFileSync(new URL('../pages/saba-product-targets.vue',import.meta.url),'utf8'),/<SabaDailyUrgentTargets/)
 const calendar=readFileSync(new URL('../components/SabaOrderPlan.vue',import.meta.url),'utf8');assert.doesNotMatch(calendar,/<SabaDailyUrgentTargets/);assert.match(calendar,/path:'\/production\/targets'/)
})

import {specialMonthTotals,mergeSpecialProgramTargets,previewSpecialImport} from '../shared/saba-urgent-target.mjs'
import {combineManualProgramTargets} from '../shared/saba-product-targets.mjs'
test('base plus only confirmed net special, existing demand not added twice',()=>{
 const r={code:'4010001',name:'set',unit:'ست'}
 const totals=specialMonthTotals([{...r,quantity:40,covered:30},{...r,quantity:20,covered:null}])
 assert.deepEqual(totals.map(({gross,net,unknown})=>[gross,net,unknown]),[[60,10,20]])
 const [p]=mergeSpecialProgramTargets([{...r,quantity:100}],[{...r,quantity:90}],{known:false},totals,combineManualProgramTargets)
 assert.equal(p.quantity,110);assert.equal(p.base,100);assert.equal(p.specialUnknown,20)
})
test('Excel daily special preview, explicit date category priority and coverage validation',()=>{
 const g={code:'4010001',name:'set',shop:'1',basis:'ست'}
 const ok=previewSpecialImport([['1405/10/05','فوری','فوری','4010001','20','10']],[g],'1','1405/10/05')
 assert.equal(ok.rows[0].covered,10);assert.equal(ok.errors.length,0)
 assert.equal(previewSpecialImport([['1405/10/06','فوری','فوری','4010001','20','30']],[g],'1','1405/10/05').errors.length,1)
})
