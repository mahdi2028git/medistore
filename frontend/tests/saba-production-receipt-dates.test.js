import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readProductionReceipts,receiptProductionDate} from '../server/utils/saba-production-receipt-dates.js'
import {historicalWorkshopTimeline} from '../server/utils/saba-production-history.js'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
import {selectedDayProduction} from '../shared/saba-selected-day-production.mjs'

const names=new Set(['saba_sepidar_daily_receipts','saba_sepidar_daily_orders'])
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/saba-sepidar-timeline-schema.sql',import.meta.url),'utf8'))
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)})});return wrap()}}
 function row(id,shop,orderDate,receiptDate,quantity,options={}){
  const code='2040027', source='1405/10/09'
  if(orderDate)sql.prepare("INSERT INTO saba_sepidar_daily_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('order:'+id,shop,orderDate,'2',String(id),String(id),options.orderCode||code,'گان MRI','عدد','عدد',quantity,'1002','برش',0,'orders',1,source)
  sql.prepare("INSERT INTO saba_sepidar_daily_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('receipt:'+id,shop,receiptDate,String(id),String(id),String(id),'2',String(id),String(id),code,'گان MRI','عدد','عدد',quantity,'1002','برش','11',0,'warehouse',1,source)
 }
 return {db,sql,row}
}
test('exact next-day receipt moves to production day for workshop 1 only',async()=>{
 const {db,sql,row}=fixture()
 row(1,'1','1405/10/01','1405/10/02',1533)
 row(2,'1','1405/10/05','1405/10/06',1758)
 row(3,'1','1405/10/06','1405/10/07',2475)
 row(4,'1','1405/10/05','1405/10/05',123)
 row(5,'1','1405/10/03','1405/10/07',100)
 row(6,'1',null,'1405/10/06',50)
 row(7,'1','1405/10/05','1405/10/06',60,{orderCode:'other'})
 row(8,'2','1405/10/05','1405/10/06',200)
 const one=await readProductionReceipts(db,names,'1','1405/10/01','1405/10/01',1000,'1405/10/09')
 assert.equal(one.receipts.length,1);assert.equal(one.receipts[0].production_date,'1405/10/01');assert.equal(one.receipts[0].receipt_date,'1405/10/02')
 for(const [date,expected] of [['1405/10/02',[]],['1405/10/05',[123,1758]],['1405/10/06',[50,60,2475]],['1405/10/07',[100]]]){
  const {receipts,invalid}=await readProductionReceipts(db,names,'1',date,date,1000,'1405/10/09')
  assert.equal(invalid,false);assert.deepEqual(receipts.map(r=>r.receipt_quantity).sort((a,b)=>a-b),expected)
 }
 assert.equal((await readProductionReceipts(db,names,'2','1405/10/05','1405/10/05')).receipts.length,0)
 assert.equal((await readProductionReceipts(db,names,'2','1405/10/06','1405/10/06')).receipts[0].production_date,'1405/10/06')
 assert.equal((await readProductionReceipts(db,new Set(['saba_sepidar_daily_receipts']),'1','1405/10/02','1405/10/02')).receipts[0].production_date,'1405/10/02')
 const history=await historicalWorkshopTimeline(db,names,'1405/10','1')
 assert.equal(history.receipts.find(r=>r.event_id==='receipt:1').receipt_date,'1405/10/02')
 const chart=unifiedProductionReports(history,{reports:[]},'1405/10','1')
 assert.equal(chart.rows.find(r=>r.id==='history:receipt:1').date,'1405/10/01')
 assert.equal(chart.rows.find(r=>r.id==='history:receipt:1').receiptDate,'1405/10/02')
 assert.equal(selectedDayProduction(chart.rows,'1405/10/01','1').actual[0].quantity,1533)
 assert.equal(selectedDayProduction(chart.rows,'1405/10/02','1').actual.length,0)
 assert.equal(sql.prepare("SELECT receipt_date FROM saba_sepidar_daily_receipts WHERE event_id='receipt:1'").get().receipt_date,'1405/10/02')
 sql.close()
})
test('Persian month crossover and missing matching order are handled without duplication',async()=>{
 const {db,sql,row}=fixture()
 row(1,'1','1405/09/30','1405/10/01',7916)
 row(2,'1','1405/10/01','1405/10/02',8386)
 const a=await historicalWorkshopTimeline(db,names,'1405/09','1'),b=await historicalWorkshopTimeline(db,names,'1405/10','1')
 assert.equal(a.productionReceipts.length,1);assert.equal(a.productionReceipts[0].production_date,'1405/09/30')
 assert.equal(b.productionReceipts.length,1);assert.equal(b.productionReceipts[0].production_date,'1405/10/01')
 assert.equal(b.receipts.length,2)
 assert.equal(receiptProductionDate({workshop:'1',linked_order_date:'1405/06/31',receipt_date:'1405/07/01'}),'1405/06/31')
 assert.equal(receiptProductionDate({workshop:'1',linked_order_date:'1405/09/29',receipt_date:'1405/10/01'}),'1405/10/01')
 sql.close()
})
