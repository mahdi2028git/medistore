import test from 'node:test'
import assert from 'node:assert/strict'
import {sabaWeekday} from '../shared/saba-period.mjs'
import {computeOrderPlan} from '../shared/saba-order-plan.mjs'
import {planningCalendarGrid,calendarDayMetrics} from '../shared/saba-planning-calendar.mjs'
import {readFileSync} from 'node:fs'
test('Persian month grid starts Saturday, preserves holidays and unknowns',()=>{
 const start='1405/10/01',date='1405/10/05'
 const rows=[{code:'a',unit:'عدد',name:'A',regular:19,special:0,submitted:true,freeFinished:0,openingCut:0,min:0,max:0,carry:0,actual:{[date]:{finish:0,cut:0}}},{code:'b',unit:'ست',name:'B',regular:19,special:0,submitted:true,freeFinished:0,openingCut:0,min:0,max:0,carry:0,actual:{}}]
 const r=computeOrderPlan({rows,from:date,closed:[]},start)
 assert.equal(r.calendar.days.length,19)
 assert.equal(sabaWeekday('1405-10',1),2)
 const grid=planningCalendarGrid(start,r.calendar,[],rows,r.result,[],date)
 assert.equal(grid.length%7,0);assert.equal(grid.findIndex(c=>c.date===start),3)
 const find=n=>grid.find(c=>c.n===n)
 assert.equal(find(2).official,true);assert.equal(find(3).weekly,true);assert.equal(find(16).official,true)
 assert.equal(find(5).status,'partial');assert.equal(find(5).knownExpected,1);assert.equal(find(5).expected,2)
 assert.equal(find(1).status,'unknown');assert.equal(find(6).status,'future')
 const metrics=calendarDayMetrics(date,r.result,rows)
 assert.equal(metrics.find(x=>x.unit==='عدد').finalActual.total,0)
 assert.equal(metrics.find(x=>x.unit==='ست').finalActual.total,null)
 assert.equal(metrics.find(x=>x.unit==='ست').finalTarget.total,1)
})
test('actual on closure remains a report, never a new target',()=>{
 const date='1405/10/16',start='1405/10/01',rows=[]
 const r=computeOrderPlan({rows,from:start,closed:[]},start)
 const grid=planningCalendarGrid(start,r.calendar,[],rows,[],[{date,recordType:'handoff'}],date)
 const found=grid.find(x=>x.date===date)
 assert.ok(found.official);assert.equal(found.scheduled,false);assert.equal(found.status,'partial')
})
test('standalone dashboard opens calendar without wizard and provides accessible calendar day buttons',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 const monthly=read('components/SabaMonthly.vue'),plan=read('components/SabaOrderPlan.vue')
 assert.ok(monthly.includes('if(props.standalone&&!allMode.value&&scope.value&&!editing.value)await begin()'))
 assert.ok(monthly.includes('const sessionDrafts=new Map()'))
 assert.ok(plan.includes('v-for="c in calendarGrid"'))
 assert.ok(plan.includes(':aria-pressed="c.date===day"'))
 assert.ok(plan.includes('@keydown.left="moveDay($event,1)"'))
 assert.ok(plan.includes('grid-template-columns:repeat(7,minmax(0,1fr))'))
 assert.ok(!plan.includes('/dashboard/saba-daily-report'))
})

test('two calendar tabs remain visible for both single and all-workshop scope before data resolves',()=>{const source=readFileSync(new URL('../components/SabaMonthly.vue',import.meta.url),'utf8');const controls=source.indexOf('aria-label="نوع تقویم"'),all=source.indexOf('<SabaAllWorkshopsCalendar');assert.ok(controls>0&&controls<all);assert.match(source,/تقویم برنامه‌ریزی/);assert.match(source,/تقویم تولید/);assert.match(source,/:view="planView==='assign'\?'plan':'actual'"/)})
