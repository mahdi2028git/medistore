import test from 'node:test'
import assert from 'node:assert/strict'
import {computeCommercialCapacity,capacityToPromise,jointCapacityToPromise,commercialDemandVersion,commercialPlanStatus,contextsIndependent} from '../shared/saba-commercial-capacity.mjs'
const asOf='1405/10/04',month='1405/10',shop='1',dueDate='1405/10/30'
const g='2040001',t='2050001',h='2070003',p='2140001',sets='4010001',pill='3050001',raw='1010001'
const stock=(warehouse,code,unit,free)=>({warehouse,code,unit,free})
const ingredient=(warehouse,code,unit,quantity)=>({warehouse,code,unit,quantity})
const cut=(code,name)=>({warehouse:'cut-warehouse',code,name,unit:'عدد',output:1,formulaKey:'synthetic-'+code,resource:'cut-line',minimum:10,maximum:20,dailyTarget:15,stage:'برش',materials:[ingredient('materials',raw,'متر',1)]})
const final=(code,name,unit,ingredients)=>({warehouse:'finished-warehouse',code,name,unit,output:1,formulaKey:'synthetic-'+code,resource:'sew-pack',minimum:3,maximum:8,dailyTarget:5,stage:unit==='ست'?'ست':'محصول نیمه‌ساخته',materials:ingredients})
const context={shop,asOf,stockAsOf:asOf,actualAsOf:asOf,coverageConfirmed:true,stockConfirmed:true,bomConfirmed:true,capacityConfirmed:true,fulfillmentConfirmed:true,stockSource:'SYNTHETIC test only',bomSource:'SYNTHETIC fixture',capacitySource:'SYNTHETIC rates',fulfillmentSource:'SYNTHETIC allocation',closed:[],fulfilled:[],buffer:[{warehouse:'cut-warehouse',code:g,unit:'عدد',quantity:2}],stock:[stock('cut-warehouse',g,'عدد',2),stock('cut-warehouse',t,'عدد',4),stock('cut-warehouse',h,'عدد',7),stock('cut-warehouse',p,'عدد',0),stock('materials',raw,'متر',100),stock('finished-warehouse',sets,'ست',0),stock('finished-warehouse',pill,'عدد',0)],recipes:[cut(g,'برش گان'),cut(t,'برش شلوار'),cut(h,'برش کلاه'),cut(p,'برش روبالشی'),final(sets,'ست گان کلاه شلوار','ست',[ingredient('cut-warehouse',g,'عدد',1),ingredient('cut-warehouse',t,'عدد',2),ingredient('cut-warehouse',h,'عدد',1)]),final(pill,'روبالشی','عدد',[ingredient('cut-warehouse',p,'عدد',1)])]}
const order=(id,code,quantity,confirmed=true)=>({id,shop,code,name:code===sets?'ست گان کلاه شلوار':'روبالشی',unit:code===sets?'ست':'عدد',quantity,dueDate,confirmed,urgent:false})
const first=order('first:1',sets,5),second=order('second:1',sets,2),third=order('second:2',pill,1)
const run=(orders,extra={})=>computeCommercialCapacity({shop,month,asOf,orders,context,...extra})
const total=(rows,code)=>rows.filter(r=>r.code===code).reduce((n,r)=>n+r.quantity,0)
test('5 approved, 2 sets and 1 pillow pending do not increase; approval yields exactly 7 and 1',()=>{
 const a=run([first]),pending=run([first,{...second,confirmed:false},{...third,confirmed:false}]),b=run([first,second,third])
 assert.equal(a.ready,true);assert.equal(a.finishable,true);assert.equal(total(a.targets,sets),5)
 assert.deepEqual(pending.targets,a.targets);assert.deepEqual(pending.assignments,a.assignments)
 assert.equal(b.finishable,true);assert.equal(total(b.targets,sets),7);assert.equal(total(b.targets,pill),1)
 assert.equal(total(b.assignments,sets),7);assert.equal(total(b.assignments,pill),1)
 assert.equal(total(b.assignments,g),7);assert.equal(total(b.assignments,t),10);assert.equal(total(b.assignments,h),0);assert.equal(total(b.assignments,p),1)
 assert.equal(b.reserves[0].missing,0)
 const slots=b.assignments.map(x=>x.shop+'|'+x.resource+'|'+x.date)
 assert.equal(new Set(slots).size,slots.length)
 for(const code of [sets,pill,g,t,h,p]){
  assert.equal(total(b.periods.month,code),total(b.periods.days.flatMap(x=>x.rows),code))
  assert.equal(total(b.periods.month,code),total(b.periods.decades.flatMap(x=>x.rows),code))
 }
 assert.ok(b.assignments.every(r=>r.date>asOf&&b.calendar.all.includes(r.date)))
})
test('undefined warehouse balance is unknown not zero, exact finished stock avoids unnecessary components',()=>{
 const c={...context,stock:context.stock.filter(r=>r.code!==h)},a=run([first],{context:c});assert.equal(a.finishable,false);assert.equal(a.shortages.some(x=>x.reason==='stock-not-verified'),true)
 const d={...context,stock:context.stock.map(r=>r.code===sets?{...r,free:5}:r)},b=run([first],{context:d});assert.equal(b.finishable,true);assert.equal(total(b.assignments,sets),0);assert.equal(b.lineResults[0].readyStock,5)
})
test('duplicate approved IDs fail closed, past target stays frozen, fulfillment is explicit',()=>{
 assert.equal(run([first,first]).ready,false)
 const old={id:'old',shop,code:sets,name:first.name,stage:'ست',unit:'ست',resource:'sew-pack',date:'1405/10/01',quantity:2}
 const a=run([first],{previousAssignments:[old],context:{...context,fulfilled:[{id:first.id,quantity:2}]}})
 assert.equal(a.finishable,true);assert.deepEqual(a.frozen,[old]);assert.equal(total(a.assignments,sets),3);assert.equal(a.lineResults[0].fulfilled,2);assert.equal(total(a.periods.month,sets),5)
 assert.equal(run([first],{context:{...context,fulfilled:[{id:'unknown',quantity:2}]}}).ready,false)
})
test('ATP respects lower capacity and known inputs; absent/aggregate context never promises',()=>{
 const input={shop,month,asOf,orders:[first],context}
 const proposed={...second,confirmed:false}
 const a=capacityToPromise(input,proposed)
 assert.equal(a.unknown,false);assert.equal(a.maxAcceptable,2);assert.ok(a.remainingCapacity>=2);assert.ok(a.earliestFeasibleDate<=dueDate)
 const b=capacityToPromise({...input,context:{...context,stockConfirmed:false}},proposed)
 assert.equal(b.unknown,true);assert.equal(b.maxAcceptable,null)
 const blocked=capacityToPromise({...input,context:{...context,stock:context.stock.filter(r=>r.code===sets)}},proposed)
 assert.equal(blocked.unknown,true)
})

test('joint cart preview reserves shared stock and capacity together, not independently',()=>{
 const input={shop,month,asOf,orders:[first],context}
 const proposed=[{...second,confirmed:false},{...third,confirmed:false}]
 const a=jointCapacityToPromise(input,proposed)
 assert.equal(a.unknown,false);assert.equal(a.fullCartFeasible,true);assert.deepEqual(a.lines.map(x=>x.maxAcceptable),[2,1]);assert.ok(a.earliestFeasibleDate<=dueDate)
 const limited={...context,buffer:[],stock:[stock('materials',raw,'متر',1),stock('finished-warehouse',sets,'ست',0),stock('finished-warehouse',pill,'عدد',0)],recipes:[final(sets,'ست','ست',[ingredient('materials',raw,'متر',1)]),final(pill,'روبالشی','عدد',[ingredient('materials',raw,'متر',1)])]}
 const x=order('x',sets,1,false),y=order('y',pill,1,false),low={shop,month,asOf,orders:[],context:limited}
 assert.equal(jointCapacityToPromise(low,[x]).lines[0].maxAcceptable,1)
 assert.equal(jointCapacityToPromise(low,[y]).lines[0].maxAcceptable,1)
 const joint=jointCapacityToPromise(low,[x,y]);assert.equal(joint.unknown,false);assert.equal(joint.fullCartFeasible,false)
 assert.deepEqual(joint.lines.map(x=>x.maxAcceptable),[1,0]);assert.equal(joint.earliestFeasibleDate,null);assert.equal(joint.lines[1].acceptedSubsetCompletionDate,null)
 assert.equal(jointCapacityToPromise({...input,context:null},proposed).unknown,true)
 assert.equal(contextsIndependent([context,{...context,shop:'2'}]),false)
})
test('new approved quantities immediately refresh gross target and stale stored version, pending does neither',()=>{
 const v=commercialDemandVersion([first]),saved={revision:1,context:{...context,demandVersion:v}}
 const pending=[first,{...second,confirmed:false},{...third,confirmed:false}]
 assert.equal(commercialPlanStatus(saved,pending,asOf),'current')
 assert.equal(total(run(pending).targets,sets),5)
 const approved=[first,second,third]
 assert.equal(commercialPlanStatus(saved,approved,asOf),'stale')
 const actual=run(approved);assert.equal(total(actual.targets,sets),7);assert.equal(total(actual.targets,pill),1)
 assert.equal(commercialPlanStatus({revision:2,context:{...context,demandVersion:commercialDemandVersion(approved)}},approved,asOf),'current')
 assert.equal(commercialPlanStatus(saved,[first],'1405/10/05'),'stale')
})

test('joint same-day cart cannot sell the same shared work-centre slot twice',()=>{
 const shared={...context,buffer:[],stock:[stock('materials',raw,'متر',100),stock('finished-warehouse',sets,'ست',0),stock('finished-warehouse',pill,'عدد',0)],recipes:[final(sets,'ست','ست',[ingredient('materials',raw,'متر',1)]),final(pill,'روبالشی','عدد',[ingredient('materials',raw,'متر',1)])]}
 const x={...order('same:1',sets,1,false),dueDate:'1405/10/05'},y={...order('same:2',pill,1,false),dueDate:'1405/10/05'}
 const input={shop,month,asOf,orders:[],context:shared}
 assert.equal(jointCapacityToPromise(input,[x]).fullCartFeasible,true);assert.equal(jointCapacityToPromise(input,[y]).fullCartFeasible,true)
 const joint=jointCapacityToPromise(input,[x,y]);assert.equal(joint.fullCartFeasible,false);assert.deepEqual(joint.lines.map(x=>x.maxAcceptable),[1,0])
 assert.ok(joint.earliestFeasibleDate>'1405/10/05')
 const historyOnly=jointCapacityToPromise({...input,context:{...shared,stockConfirmed:false,reference:{source:'SYNTHETIC old reference',through:'1405/09/01',asOf:null,rows:[{warehouse:'finished-warehouse',code:sets,unit:'ست',balance:999}]}}},[x,y])
 assert.equal(historyOnly.unknown,true);assert.deepEqual(historyOnly.lines.map(x=>x.maxAcceptable),[null,null])
})

test('decision trace deducts protected cut stock and verified raw stock exactly; crew unknown unless measured',()=>{
 const c={...context,recipes:context.recipes.map(r=>({...r,workerDailyRate:r.stage==='برش'?4:2}))}
 const p=run([first],{context:c,traceRequirements:true}),d=p.decision
 assert.equal(d.known,true);assert.equal(d.finishable,true)
 const gown=d.stages.find(r=>r.code===g),trouser=d.stages.find(r=>r.code===t),hat=d.stages.find(r=>r.code===h),material=d.materials.find(r=>r.code===raw)
 assert.deepEqual([gown.gross,gown.stockUsed,gown.net],[5,0,5])
 assert.deepEqual([trouser.gross,trouser.stockUsed,trouser.net],[10,4,6])
 assert.deepEqual([hat.gross,hat.stockUsed,hat.net],[5,5,0])
 assert.deepEqual([material.gross,material.stockUsed,material.net],[11,11,0])
 assert.equal(d.resources.find(r=>r.resource==='sew-pack').crewRequired,3)
 assert.equal(d.resources.find(r=>r.resource==='cut-line').crewRequired,2)
 assert.ok(d.workdays>=d.scheduledDays)
 assert.deepEqual(p.bufferDecision.materials,[])
 const unknown=run([first],{traceRequirements:true}).decision
 assert.equal(unknown.resources.find(r=>r.resource==='sew-pack').crewRequired,null)
})
test('new candidate decision shows shortfall and feasible subset without consuming the confirmed base twice',()=>{
 const limited={...context,buffer:[],stock:[stock('materials',raw,'متر',1),stock('finished-warehouse',sets,'ست',0),stock('finished-warehouse',pill,'عدد',0)],recipes:[final(sets,'ست','ست',[ingredient('materials',raw,'متر',1)]),final(pill,'روبالشی','عدد',[ingredient('materials',raw,'متر',1)])]}
 const x=order('x',sets,1,false),y=order('y',pill,1,false),input={shop,month,asOf,orders:[],context:limited}
 const d=jointCapacityToPromise(input,[x,y])
 assert.equal(d.fullCartFeasible,false)
 assert.deepEqual([d.requestedDecision.materials[0].gross,d.requestedDecision.materials[0].stockUsed,d.requestedDecision.materials[0].net],[2,1,1])
 assert.deepEqual([d.acceptedDecision.materials[0].gross,d.acceptedDecision.materials[0].stockUsed,d.acceptedDecision.materials[0].net],[1,1,0])
 const unknown=capacityToPromise({...input,context:{...limited,stock:limited.stock.filter(s=>s.code!==raw)}},x)
 assert.equal(unknown.unknown,true);assert.equal(unknown.remainingCapacity,null)
})
