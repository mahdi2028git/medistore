import test from 'node:test'
import assert from 'node:assert/strict'
import {observedDailyCapacity} from '../server/utils/saba-observed-daily-capacity.js'
import {aggregateObservedCapacity,observedHalfMeans,observedCapacityAt,previousCapacityMonths,capacityBusinessStage,observedPeriodCapacityAt,aggregateObservedPeriodCapacity} from '../shared/saba-observed-daily-capacity.mjs'
const r=(id,date,code,quantity,unit='عدد',center='1002',final=0,workshop='1')=>({event_id:id,workshop,receipt_date:date,source_as_of:'1405/10/29',product_code:code,center_code:center,final_equivalent:final,source_unit:unit,display_unit:unit,receipt_quantity:quantity})
test('all prior recorded days exclude selected and later events, preserve observed zero and dedup',()=>{
 const rows=[r('a','1405/07/04','2000001',10),r('b','1405/07/04','2000001',15),r('c','1405/08/02','2000001',40),r('d','1405/09/01','2000001',5),r('e','1405/09/02','2000001',1000),r('f','1405/10/04','2000001',5000),r('a','1405/07/04','2000001',10),r('g','1405/09/01','2000002',0),r('h','1405/09/02','2000002',5)]
 const data=observedDailyCapacity(rows,['1405/07','1405/08','1405/09','1405/10'],'1')
 const a=data.ranges.find(x=>x.code==='2000001')
 assert.ok(!a.days.some(x=>x.date==='1405/10/04'),'Friday excluded')
 const span=observedCapacityAt(a,'1405/09/01','1405/10/04')
 assert.equal(span.start,'1405/07/04');assert.equal(span.end,'1405/08/30')
 assert.equal(span.observations,2);assert.equal(span.minimum,25);assert.equal(span.maximum,40)
 assert.deepEqual(previousCapacityMonths('1405/02'),['1404/11','1404/12','1405/01'])
 const z=observedCapacityAt(data.ranges.find(x=>x.code==='2000002'),'1405/09/03','1405/10/04')
 assert.equal(z.minimum,0);assert.equal(z.maximum,5)
 assert.equal(observedCapacityAt({days:[{date:'1405/09/01',quantity:1}]},'1405/09/01','1405/10/04').minimum,null)
})
test('stage capacity totals are summed per observed day within unit, not summed independent SKU extrema',()=>{
 const rows=[r('a','1405/07/04','2000001',25),r('b','1405/07/04','2000002',5),r('c','1405/08/02','2000001',40),r('d','1405/08/02','2000002',3),r('e','1405/09/01','2000001',5),r('f','1405/09/01','2000002',100),r('g','1405/09/01','2000003',999,'قطعه'),r('h','1405/09/02','2000001',1000),r('i','1405/09/01','3010001',500,'عدد','1005',1)]
 const data=observedDailyCapacity(rows,['1405/07','1405/08','1405/09'],'1')
 const groups=aggregateObservedCapacity(data.ranges,'cut','1405/09/02','1405/10/04')
 const total=groups.find(g=>g.unit==='عدد');assert.equal(total.minimum,30);assert.equal(total.maximum,105);assert.equal(total.observations,3)
 assert.equal(groups.find(g=>g.unit==='قطعه').minimum,null)
 assert.equal(capacityBusinessStage(1,'1005',1,'عدد'),'intermediate')
 assert.equal(capacityBusinessStage(1,'1005',1,'ست'),'set')
 assert.equal(capacityBusinessStage(2,'1012',1,'عدد'),'finished')
})

test('monthly and matching decade capacity uses prior period totals, not daily extrema or selected month',()=>{
 const ranges=[{code:'a',stage:'cut',unit:'عدد',days:[{date:'1405/07/04',quantity:10},{date:'1405/07/08',quantity:20},{date:'1405/07/12',quantity:50},{date:'1405/08/02',quantity:25},{date:'1405/08/12',quantity:100},{date:'1405/09/01',quantity:999}]},{code:'b',stage:'cut',unit:'عدد',days:[{date:'1405/07/04',quantity:5},{date:'1405/08/02',quantity:10}]}]
 const monthly=aggregateObservedPeriodCapacity(ranges,'cut','1405/09/01','1405/10/04','1405/09','month')[0]
 assert.equal(monthly.minimum,85);assert.equal(monthly.maximum,135);assert.equal(monthly.limited,true)
 const decade=aggregateObservedPeriodCapacity(ranges,'cut','1405/09/01','1405/10/04','1405/09','1')[0]
 assert.equal(decade.minimum,35);assert.equal(decade.maximum,35)
 const per=observedPeriodCapacityAt(ranges[0],'1405/09/01','1405/10/04','1405/09','month')
 assert.equal(per.minimum,80);assert.equal(per.maximum,125)
})

test('capacity uses equal lower and upper observed halves, no median duplication or missing zero',()=>{
 assert.deepEqual(observedHalfMeans([100,10,20,40]),{minimum:15,maximum:70})
 assert.deepEqual(observedHalfMeans([100,10,20,30,40]),{minimum:15,maximum:70})
 assert.deepEqual(observedHalfMeans([null,7]),{minimum:null,maximum:null})
 assert.deepEqual(observedHalfMeans([0,5,10,15]),{minimum:2.5,maximum:12.5})
 const prev={days:[{date:'1405/07/01',quantity:10},{date:'1405/08/01',quantity:20},{date:'1405/09/01',quantity:40},{date:'1405/10/01',quantity:100},{date:'1405/11/01',quantity:1000}]}
 assert.equal(observedPeriodCapacityAt(prev,'1405/11/01','1405/11/02','1405/11').minimum,15)
 assert.equal(observedPeriodCapacityAt(prev,'1405/11/01','1405/11/02','1405/11').maximum,70)
 assert.equal(observedPeriodCapacityAt(prev,'1405/11/01','1405/11/02','1405/11','1').maximum,70)
})
