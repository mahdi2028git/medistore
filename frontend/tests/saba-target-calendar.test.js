import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate,compileStyle,compileScript} from 'vue/compiler-sfc'
import {targetGrid,targetBalance,changeTargetAssignment,validateTargetAssignments,receiptActuals,assignmentAwareSchedule,totalsByUnit,selectedTargetDay,distributeTargetTotal} from '../shared/saba-target-calendar.mjs'
import {advisoryTargetSchedule} from '../shared/saba-drape-priority.mjs'
import {saveTargetCalendar} from '../server/utils/saba-target-calendar.js'
const month='1405/10',shop='1',today=month+'/06',closed=[]
const drape={code:'3040005',name:'شان دولایه',unit:'عدد',quantity:19400,actual:2800}
const held={code:'3040021',name:'شان ویژه',unit:'عدد',quantity:500,actual:null,planningOnly:true}
const set={code:'4010001',name:'ست بیمار',unit:'ست',quantity:1000,actual:null}
const target=[drape,held,set]
const to=(x,date)=>({code:x.code,unit:x.unit,date})
test('real drape upper bound, saved assignment, move, remove, no duplicates or overscheduling',()=>{
 const day=month+'/06'
 assert.equal(targetBalance(drape,[],today).ceiling,16600)
 let rows=changeTargetAssignment([],{to:to(drape,day),quantity:2760},target,month,closed,today)
 assert.equal(targetBalance(drape,rows,today).unallocated,13840)
 assert.deepEqual(totalsByUnit(rows),[{unit:'عدد',quantity:2760}])
 assert.throws(()=>changeTargetAssignment(rows,{to:to(drape,day),quantity:1},target,month,closed,today),/همین روز/)
 assert.throws(()=>changeTargetAssignment(rows,{to:to(drape,month+'/07'),quantity:13841},target,month,closed,today),/مانده هدف/)
 const old=rows[0];rows=changeTargetAssignment(rows,{from:old,to:to(drape,month+'/07'),quantity:2760},target,month,closed,today)
 assert.equal(rows[0].date,month+'/07');assert.equal(targetBalance(drape,rows,today).unallocated,13840)
 rows=changeTargetAssignment(rows,{from:rows[0],to:to(drape,month+'/07'),quantity:1500},target,month,closed,today)
 assert.equal(targetBalance(drape,rows,today).unallocated,15100)
 rows=changeTargetAssignment(rows,{from:rows[0]},target,month,closed,today)
 assert.equal(rows.length,0);assert.equal(targetBalance(drape,rows,today).unallocated,16600)
})
test('reject Thursday/Friday, closure, past, other workshop/unknown code, quantity decimals and duplicate SKU/day',()=>{
 const grid=targetGrid(month,[month+'/07'],today)
 assert.equal(grid.find(x=>x.date===month+'/06').open,true)
 assert.equal(grid.find(x=>x.date===month+'/10').open,false)
 assert.equal(grid.find(x=>x.date===month+'/11').open,false)
 for(const date of [month+'/01',month+'/05',month+'/07',month+'/10',month+'/11','1405/11/01','1405/10/99'])assert.throws(()=>validateTargetAssignments([{...to(drape,date),quantity:1}],[],target,month,[month+'/07'],today))
 for(const quantity of [0,1.5,-1,16601,'1'])assert.throws(()=>validateTargetAssignments([{...to(drape,today),quantity}],[],target,month,closed,today))
 assert.throws(()=>validateTargetAssignments([{code:'4100014',unit:'عدد',date:today,quantity:1}],[],target,month,closed,today))
 assert.throws(()=>validateTargetAssignments([{...to(drape,today),quantity:1},{...to(drape,today),quantity:1}],[],target,month,closed,today))
 const past={...to(drape,month+'/05'),quantity:1}
 assert.deepEqual(validateTargetAssignments([past],[past],target,month,closed,today),[past])
 assert.throws(()=>validateTargetAssignments([],[past],target,month,closed,today),/گذشته/)
})
test('exact receipt only, duplicate event deduped, unknown actual not zero, planning-only preserved',()=>{
 const row={event_id:'receipt-1',workshop:shop,receipt_date:month+'/01',source_as_of:month+'/02',product_code:drape.code,final_equivalent:1,display_unit:'عدد',receipt_quantity:2800}
 const progress=receiptActuals([row,row,{...row,product_code:'other'}],target,shop,month,today,false,new Set(['3040021|عدد']))
 assert.equal(progress.targets[0].actual,2800)
 assert.equal(progress.targets[1].actual,null);assert.equal(progress.targets[1].planningOnly,true)
 assert.equal(progress.targets[2].actual,null)
 assert.equal(receiptActuals([row],target,shop,month,today,true).targets[0].actual,null)
 assert.equal(targetBalance(progress.targets[2],[],today).actualKnown,false)
 const scheduled=validateTargetAssignments([{...to(held,today),quantity:100},{...to(set,today),quantity:10}],[],target,month,closed,today)
 assert.deepEqual(totalsByUnit(scheduled),[{unit:'عدد',quantity:100},{unit:'ست',quantity:10}])
})
test('assignment overrides suggestion and distributes only leftover quantity; old rows not counted twice',()=>{
 const dates=targetGrid(month,closed,today).filter(x=>x.working).map(x=>x.date)
 const rows=[{...to(drape,month+'/05'),quantity:1000},{...to(drape,today),quantity:2760}]
 const plan=assignmentAwareSchedule(drape,dates,today,rows)
 assert.equal(plan.byDay.find(d=>d.date===today).qty,2760)
 assert.equal(plan.byDay.find(d=>d.date===today).assigned,true)
 assert.equal(plan.byDay.reduce((n,r)=>n+r.qty,0),16600)
 assert.equal(plan.unallocated,13840)
 assert.equal(plan.pastAssigned,1000)
})
test('stale future assignments can be removed independently, full save requires coherent target revisions and totals',async()=>{
 const rows=[{...to(drape,today),quantity:17000},{...to(held,month+'/07'),quantity:600}]
 const fixed=changeTargetAssignment(rows,{from:rows[0]},target,month,closed,today)
 assert.equal(fixed.length,1);assert.throws(()=>validateTargetAssignments(fixed,rows,target,month,closed,today))
 const current={revision:3,targetRevision:5,closureRevision:1,rows:[],targets:target,closed}
 assert.deepEqual(await saveTargetCalendar(null,shop,month,today,{revision:2,targetRevision:5,closureRevision:1,rows:[]},current),{conflict:true})
 assert.deepEqual(await saveTargetCalendar(null,shop,month,today,{revision:3,targetRevision:4,closureRevision:1,rows:[]},current),{conflict:true})
 const calls=[];const db={prepare:sql=>({bind(...args){calls.push([sql,args]);return this},first:async()=>({name:'exists'}),run:async()=>({meta:{changes:0}})})}
 assert.deepEqual(await saveTargetCalendar(db,shop,month,today,{revision:3,targetRevision:5,closureRevision:1,rows:[{...to(drape,today),quantity:2760}]},current),{conflict:true})
 assert.ok(calls.some(([sql])=>sql.includes('saba_manual_production_targets_v1')&&sql.includes('saba_production_plan_settings')&&sql.includes('WHERE saba_target_calendar_assignments_v1.revision=?')))
})
test('board Vue template/script/style compile; same controls support drag/drop and mobile keyboard entry',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const src=read('../components/SabaTargetCalendarBoard.vue'),{descriptor,errors}=parse(src)
 assert.deepEqual(errors,[]);assert.ok(compileScript(descriptor,{id:'board'}))
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaTargetCalendarBoard.vue',id:'board'}).errors,[])
 assert.deepEqual(compileStyle({source:descriptor.styles[0].content,filename:'SabaTargetCalendarBoard.vue',id:'board',scoped:true}).errors,[])
 assert.match(src,/@dragstart="dragStart/);assert.match(src,/@drop="drop/);assert.match(src,/v-model.number="quantity"/);assert.match(src,/v-model="date"/);assert.match(src,/قرار دادن در تقویم/);assert.match(src,/v-if="canManage/);assert.match(src,/revision:state.value.revision/)
 const api=read('../server/api/planning/saba-target-calendar.js');assert.match(api,/requireInternalProduction/);assert.match(api,/scopedWorkshop/);assert.match(api,/scope.manager===true/);assert.match(api,/getRequestHeader\(event,'origin'\)/)
 const monthly=read('../components/SabaMonthly.vue');assert.match(monthly,/SabaTargetCalendarBoard/);assert.match(monthly,/target-assignments="targetAssignments"/);assert.match(monthly,/برنامه‌ریزی/);assert.doesNotMatch(src,/<h2>چیدن/);assert.match(monthly,/تقویم تولید/)
})

test('selected day lists product quantities once: manual wins, drape proposal and known actual separate',()=>{
 const dates=targetGrid(month,closed,today).filter(x=>x.working).map(x=>x.date)
 const rows=[{...to(drape,today),quantity:2760}],actual=[{...to(drape,month+'/01'),quantity:2800}]
 const plan=advisoryTargetSchedule({rows:target,days:dates,today,month,shop,evidence:{daily:2760,days:7,month:'1405/09'},assignedRows:rows})
 const proposals=d=>plan.rows.flatMap(r=>{const x=r.byDay.find(v=>v.date===d);return x?.qty>0&&!x.assigned?[{...r,quantity:x.qty}]:[]})
 const current=selectedTargetDay(today,today,rows,proposals(today),actual,target,rows)
 assert.equal(current.filter(x=>x.code===drape.code).length,1)
 assert.equal(current.find(x=>x.code===drape.code).plan,2760);assert.equal(current.find(x=>x.code===drape.code).kind,'saved')
 assert.ok(current.some(x=>x.code===set.code&&x.kind==='suggested'))
 const next=selectedTargetDay(month+'/07',today,rows,proposals(month+'/07'),actual,target,rows)
 assert.ok(next.some(x=>x.code===drape.code&&x.kind==='suggested'&&x.plan>0))
 const historic=selectedTargetDay(month+'/01',today,rows,proposals(today),actual,target,rows)
 assert.equal(historic.length,1);assert.equal(historic[0].actual,2800);assert.equal(historic[0].plan,null)
 assert.deepEqual(selectedTargetDay(month+'/10',today,rows,proposals(month+'/10'),actual,target,rows),[])
 const draft=selectedTargetDay(today,today,rows,[{...drape,quantity:1}],[],target,[])
 assert.equal(draft.length,1);assert.equal(draft[0].kind,'draft');assert.equal(draft[0].plan,2760)
})
test('date selection has precedence over previous assignment date and mobile day list remains responsive',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const src=read('../components/SabaTargetCalendarBoard.vue')
 assert.match(src,/const activeDay=computed\(\(\)=>expanded.value\|\|date.value\)/)
 assert.match(src,/expanded.value=d.date;if\(canManage.value\)date.value=d.open\?d.date:''/)
 const selectSource=src.match(/function selectDay\(d\)\{[^}]+\}/)[0],expanded={value:''},date={value:today},canManage={value:true}
 const select=Function('expanded','date','canManage','specialBusy','activeDay','specialEditing','resetSpecial',selectSource+';return selectDay')(expanded,date,canManage,{value:false},{value:today},{value:null},()=>{})
 select({date:month+'/01',open:false});assert.equal(expanded.value,month+'/01');assert.equal(date.value,'')
 select({date:month+'/07',open:true});assert.equal(expanded.value,month+'/07');assert.equal(date.value,month+'/07')
 assert.match(src,/selectedDayProducts/);assert.match(src,/برنامه و اهداف روز/);assert.match(read('../components/SabaSelectedDayProduction.vue'),/محصولات تولیدشده/);assert.ok(src.indexOf('<SabaSelectedDayProduction')<src.indexOf('برنامه و اهداف روز'));assert.match(src,/actualRecorded\?'تولید ثبت‌شده'/);assert.match(src,/day-product-row/)
 assert.match(src,/@media\(max-width:700px\)/);assert.match(src,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
 assert.match(read('../pages/production.vue'),/\.prod.wide\{width:100%;max-width:1680px/)
})

test('drag events carry explicit payload, reject a closed day, then place on a working day',()=>{
 const src=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8')
 const block=src.slice(src.indexOf('function dragStart('),src.indexOf('async function save()'))
 const drag={value:null},hover={value:''},expanded={value:''},date={value:''},calls=[]
 const targetKey=r=>r.code+'|'+r.unit
 const {dragStart,dragOver,drop}=Function('canManage','saving','drag','hover','selected','validQuantity','editing','quantity','targetKey','error','change','expanded','date',block+';return {dragStart,dragOver,drop}')({value:true},{value:false},drag,hover,{value:targetKey(drape)},{value:true},{value:null},{value:2760},targetKey,{value:''},(from,to,n)=>{calls.push({from,to,n});return true},expanded,date)
 const transfers=[],event={preventDefault(){},dataTransfer:{setData:(k,v)=>transfers.push([k,v])}}
 dragStart(event,drape);assert.deepEqual(transfers,[['text/plain','saba-target-assignment']])
 drop(event,{date:month+'/10',open:false});assert.equal(calls.length,0)
 dragOver(event,{date:today,open:true});assert.equal(hover.value,today)
 drop(event,{date:today,open:true});assert.deepEqual(calls,[{from:null,to:to(drape,today),n:2760}]);assert.equal(date.value,today);assert.equal(drag.value,null)
 assert.match(src,/حذف تخصیص روز/);assert.match(src,/هدف ماه تغییر نکرد/);assert.match(src,/لغو انتخاب/)
})

test('monthly goals stay in readable two-column metric rows, with mobile sidebar stacking',()=>{
 const src=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8')
 assert.match(src,/class="goal-identity"/);assert.match(src,/class="goal-metrics"/)
 assert.match(src,/primary-figure remaining-figure/);assert.match(src,/secondary-figure/)
 assert.match(src,/\.goal-metrics\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
 assert.match(src,/\.board-layout\{grid-template-columns:minmax\(275px,340px\) minmax\(0,1fr\)/)
 assert.match(src,/:draggable="allocationType===\'manual\'&&targetKey\(t\)===selected&&validQuantity&&!saving"/);assert.match(src,/board-layout:not\(\.has-picker\)/)
})

test('planning overview separates the four production categories and preserves units',()=>{const src=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8');for(const label of ['برش','محصول تکی','محصول نیمه‌ساخته','ست'])assert.ok(src.includes("label:'"+label+"'"));assert.match(src,/byUnit\.set\(r.unit/);assert.match(src,/goal:ts.length\?/);assert.match(src,/statusSnapshotRows/);assert.match(src,/!\(r.date in local\)/)})

test('automatic total distribution preserves existing assignments and skips closed and past days',()=>{const old=[{...to(drape,month+'/07'),quantity:100}],next=distributeTargetTotal(old,drape,200,month,[month+'/08'],today,{from:month+'/06',to:month+'/13',dailyLimit:100});assert.equal(next.reduce((n,r)=>n+r.quantity,0),300);assert.ok(next.some(r=>r.date===month+'/07'&&r.quantity===100));assert.ok(next.every(r=>r.date>=today&&r.date!==month+'/08'));assert.throws(()=>distributeTargetTotal(old,drape,200,month,[month+'/08'],today,{from:month+'/07',to:month+'/08'}))})
