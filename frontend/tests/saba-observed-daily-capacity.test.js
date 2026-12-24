import test from 'node:test'
import assert from 'node:assert/strict'
import {observedDailyCapacity} from '../server/utils/saba-observed-daily-capacity.js'
import {aggregateObservedCapacity,observedCapacityAt,previousCapacityMonths,capacityBusinessStage} from '../shared/saba-observed-daily-capacity.mjs'
const r=(id,date,code,quantity,unit='عدد',center='1002',final=0,workshop='1')=>({event_id:id,workshop,receipt_date:date,source_as_of:'1405/10/29',product_code:code,center_code:center,final_equivalent:final,source_unit:unit,display_unit:unit,receipt_quantity:quantity})
test('rolling three Jalali months include selected recorded day, exclude later events, preserve observed zero and dedup',()=>{
 const rows=[r('a','1405/07/04','2000001',10),r('b','1405/07/04','2000001',15),r('c','1405/08/02','2000001',40),r('d','1405/09/01','2000001',5),r('e','1405/09/02','2000001',1000),r('f','1405/10/04','2000001',5000),r('a','1405/07/04','2000001',10),r('g','1405/09/01','2000002',0),r('h','1405/09/02','2000002',5)]
 const data=observedDailyCapacity(rows,['1405/07','1405/08','1405/09','1405/10'],'1')
 const a=data.ranges.find(x=>x.code==='2000001')
 assert.ok(!a.days.some(x=>x.date==='1405/10/04'),'Friday excluded')
 const span=observedCapacityAt(a,'1405/09/01','1405/10/04')
 assert.equal(span.start,'1405/06/01');assert.equal(span.end,'1405/09/01')
 assert.equal(span.observations,3);assert.equal(span.minimum,5);assert.equal(span.maximum,40)
 assert.deepEqual(previousCapacityMonths('1405/02'),['1404/11','1404/12','1405/01'])
 const z=observedCapacityAt(data.ranges.find(x=>x.code==='2000002'),'1405/09/02','1405/10/04')
 assert.equal(z.minimum,0);assert.equal(z.maximum,5)
 assert.equal(observedCapacityAt({days:[{date:'1405/09/01',quantity:1}]},'1405/09/01','1405/10/04').minimum,null)
})
test('stage capacity totals are summed per observed day within unit, not summed independent SKU extrema',()=>{
 const rows=[r('a','1405/07/04','2000001',25),r('b','1405/07/04','2000002',5),r('c','1405/08/02','2000001',40),r('d','1405/08/02','2000002',3),r('e','1405/09/01','2000001',5),r('f','1405/09/01','2000002',100),r('g','1405/09/01','2000003',999,'قطعه'),r('h','1405/09/02','2000001',1000),r('i','1405/09/01','3010001',500,'عدد','1005',1)]
 const data=observedDailyCapacity(rows,['1405/07','1405/08','1405/09'],'1')
 const groups=aggregateObservedCapacity(data.ranges,'cut','1405/09/01','1405/10/04')
 const total=groups.find(g=>g.unit==='عدد');assert.equal(total.minimum,30);assert.equal(total.maximum,105);assert.equal(total.observations,3)
 assert.equal(groups.find(g=>g.unit==='قطعه').minimum,null)
 assert.equal(capacityBusinessStage(1,'1005',1,'عدد'),'intermediate')
 assert.equal(capacityBusinessStage(1,'1005',1,'ست'),'set')
 assert.equal(capacityBusinessStage(2,'1012',1,'عدد'),'finished')
})
