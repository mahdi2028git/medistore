import test from 'node:test'
import assert from 'node:assert/strict'
import {statusWorkshops,statusSnapshotRows,combinedStatusCapacity,exactStatusDay,statusTargetMetrics,attachStatusGoals} from '../shared/saba-status-filter.mjs'
import {actualOnlyStageMetrics} from '../shared/saba-production-period-summary.mjs'
const day='1405/10/06',today=day
test('status filter is constrained to authorized workshops',()=>{
 assert.deepEqual(statusWorkshops(['1'],'all','1'),['1'])
 assert.deepEqual(statusWorkshops(['1'],'2','1'),['1'])
 assert.deepEqual(statusWorkshops(['1','2'],'all','1'),['1','2'])
 assert.deepEqual(statusWorkshops(['2'],'2','1'),['2'])
 assert.deepEqual(statusWorkshops([],'all','1'),[])
})
test('selected day aggregates separate workshops once, retains units and zero, excludes conflicts',()=>{
 const row=(workshop,quantity,unit='عدد',date=day)=>({workshop,date,actualTotals:[{stage:'cut',unit,quantity}]})
 const a=row('1',100),b=row('2',80),c=row('2',9,'قطعه'),d=row('3',999),zero=row('1',0,'برش')
 const rows=statusSnapshotRows({rows:[a,a,b,c,d,zero,row('1',900,'عدد','1405/10/07')]},['1','2'])
 const m=actualOnlyStageMetrics(rows,'cut',day,day,day)
 assert.equal(m.find(x=>x.unit==='عدد').actual.total,180)
 assert.equal(m.find(x=>x.unit==='قطعه').actual.total,9)
 assert.equal(m.find(x=>x.unit==='برش').actual.total,0)
 assert.equal(m.find(x=>x.unit==='عدد').target.total,null)
 assert.equal(actualOnlyStageMetrics(rows,'set',day,day,day).length,0)
 assert.equal(statusSnapshotRows({rows:[a,row('1',200)]},['1']).length,0)
 assert.equal(exactStatusDay('1405/10/07',today).asOf,null)
 assert.equal(exactStatusDay(day,today).asOf,day)
})
test('no combined capacity claimed without qualifying separate workshop evidence',()=>{
 const mk=(w,d,q)=>({workshop:w,date:d,stage:'cut',unit:'عدد',quantity:q})
 const rows=[mk('1','1405/09/07',100),mk('1','1405/09/08',120),mk('1','1405/09/09',140),mk('1','1405/09/10',160)]
 const capacity=combinedStatusCapacity(rows,['1','2'],'cut',day,today,'1405/10','day')
 assert.ok(capacity.every(x=>x.minimum===null&&x.maximum===null&&x.partial))
})
test('month and day targets use saved exact targets and manual assignment, never invent a cut target',()=>{
 const db=(shop,targets,rows=[])=>({shop,month:'1405/10',closed:[],targetRevision:1,targets,rows,actualEvents:[]})
 const target={code:'3040005',unit:'عدد',quantity:19400}
 const s={'1':db('1',[target,{code:'4010001',unit:'ست',quantity:1000}],[{code:target.code,unit:target.unit,date:day,quantity:2760}]),'2':db('2',[{code:'2001',unit:'ست',quantity:500}])}
 const m={from:'1405/10/01',to:'1405/10/30',asOf:day}
 assert.equal(statusTargetMetrics(s,['1','2'],'set',m,'month',today)[0].target.total,1500)
 assert.equal(statusTargetMetrics(s,['1'],'intermediate',exactStatusDay(day,today),'day',today)[0].target.total,2760)
 assert.equal(statusTargetMetrics(s,['1'],'cut',m,'month',today).length,0)
 assert.equal(statusTargetMetrics({'1':s['1']},['1','2'],'set',m,'month',today)[0].target.complete,false)
 const a=attachStatusGoals([{unit:'عدد',actual:{total:42}}],statusTargetMetrics(s,['1'],'intermediate',m,'month',today))[0]
 assert.equal(a.actual.total,42);assert.equal(a.target.total,19400);assert.equal(a.remaining,null)
})
