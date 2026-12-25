import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {historicalWorkshopTimeline} from '../server/utils/saba-production-history.js'
import {receivedWorkshopReports} from '../server/utils/saba-received-reports.js'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
import {validPlanScope} from '../shared/saba-production-settings.mjs'
import {readFileSync} from 'node:fs'
const dbWrapper=sql=>({prepare(statement){const prepared=sql.prepare(statement);let args=[];const q={bind(...v){args=v;return q},async all(){return {results:prepared.all(...args)}},async first(){return prepared.get(...args)}};return q}})
test('immutable historical events stay separate by date, workshop, stage, source and exact cutoff',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/saba-sepidar-timeline-schema.sql',import.meta.url),'utf8'))
 const orders=sql.prepare('INSERT INTO saba_sepidar_daily_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'),receipts=sql.prepare('INSERT INTO saba_sepidar_daily_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
 orders.run('o1','1','1405/09/29','2','10','100','4010001','ست','عدد','ست',100,'1005','بسته‌بندی',1,'405_2_product_orders.xls',2,'1405/09/29')
 orders.run('o2','2','1405/09/29','2','11','101','4200001','کیف','عدد','عدد',10,'1008','بسته‌بندی',1,'405_2_product_orders.xls',3,'1405/09/29')
 receipts.run('r1','1','1405/09/29','8','55','88','2','10','100','4010001','ست','عدد','ست',70,'1005','بسته‌بندی','انبار نهایی',1,'anbar.xls',4,'1405/09/29')
 receipts.run('r2','1','1405/09/29','9','56','89','2','12','102','2050010','برش','عدد','عدد',200,'1002','برش','انبار برش',0,'anbar.xls',5,'1405/09/29')
 const names=new Set(['saba_sepidar_daily_orders','saba_sepidar_daily_receipts'])
 const h=await historicalWorkshopTimeline(dbWrapper(sql),names,'1405/09','1')
 assert.deepEqual(h.orderModelCodes,['4010001']);
 assert.equal(h.orders.length,1);assert.equal(h.orders[0].requested_quantity,100)
 assert.equal(h.receipts.length,2);assert.equal(h.receipts.find(r=>r.final_equivalent===1).receipt_quantity,70)
 assert.equal(h.receipts.find(r=>r.final_equivalent===0).receipt_quantity,200)
 assert.equal(h.receiptsAsOf,'1405/09/29')
 const d=await historicalWorkshopTimeline(dbWrapper(sql),names,'1405/10','1');assert.equal(d.orders.length,0);assert.deepEqual(d.orderModelCodes,h.orderModelCodes);assert.equal(d.receipts.length,0);assert.equal(d.receiptsAsOf,'1405/09/29')
 assert.throws(()=>receipts.run('r3','1','1405/09/30','10','57','90','2','10','100','4010001','ست','عدد','ست',1,'1005','بسته‌بندی','انبار نهایی',1,'anbar.xls',6,'1405/09/29'))
 sql.close()
})
test('received reports preserve stages, pending/approved, source and avoid duplicate linked packaging',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec('CREATE TABLE saba_cutting_daily(day TEXT,payload TEXT,created_at TEXT); CREATE TABLE saba_daily_inbox(request_id TEXT PRIMARY KEY,received INTEGER,status TEXT,payload TEXT); CREATE TABLE saba_google_approved(report_date TEXT,shop INTEGER,product_code TEXT,unit TEXT,approved INTEGER,received INTEGER,payload TEXT);')
 const add=(date,workshop,mode,ref,qty,station='13')=>sql.prepare('INSERT INTO saba_cutting_daily VALUES(?,?,?)').run(date,JSON.stringify({workshop,recordType:mode,reportReference:ref,station,productCode:'4010001',unit:'ست',packedQuantity:mode==='packing-report'?qty:null,approvedCount:mode==='packing-approval'?qty:null,deliveredCount:mode==='handoff'?qty:null}),date)
 add('1405/10/01','1','packing-report','a',5);add('1405/10/01','1','packing-approval','a',5);add('1405/10/01','1','packing-report','b',0);add('1405/10/01','1','handoff','c',90,'11');add('1405/10/01','2','packing-approval','x',100)
 sql.prepare('INSERT INTO saba_daily_inbox VALUES(?,?,?,?)').run('legacy-1',1,'pending',JSON.stringify({shop:1,date:'1405/10/01',shift:'صبح',rows:[{code:'3010002',unit:'عدد',good:0,waste:0}]}))
 const g=sql.prepare('INSERT INTO saba_google_approved VALUES(?,?,?,?,?,?,?)');const google=(date,qty)=>g.run(date,1,'4010001','ست',qty,2,JSON.stringify({reportId:'r',shop:1,date,productCode:'4010001',unit:'ست',station:'13',approved:qty}))
 google('1405/10/01',5);google('1405/01/01',999)
 const names=new Set(['saba_cutting_daily','saba_daily_inbox','saba_google_approved'])
 const result=await receivedWorkshopReports(dbWrapper(sql),names,'1405/10','1')
 assert.equal(result.reports.length,5);assert.equal(result.reports.filter(r=>r.source==='website'&&r.status==='approved').length,1)
 assert.equal(result.reports.find(r=>r.source==='website'&&r.status==='pending').rows[0].quantity,0)
 assert.equal(result.reports.find(r=>r.source==='website'&&r.status==='registered').rows[0].quantity,90)
 assert.equal(result.reports.filter(r=>r.source==='google').length,1)
 assert.ok(result.reports.every(r=>r.date==='1405/10/01'))
 sql.close()
})
test('timeline API denies anonymous before any data access',async()=>{
 const raw=readFileSync(new URL('../server/api/admin/saba-production-timeline.get.js',import.meta.url),'utf8')
 const handler=new Function('defineEventHandler','requireCatalogAdmin','getMethod','getQuery','createError','validPlanScope',raw.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,async e=>{if(!e.admin)throw Error('forbidden')},()=> 'GET',e=>e.query,e=>Object.assign(Error('http'),e),validPlanScope)
 await assert.rejects(handler({admin:false,query:{month:'1405/09',workshop:'1'}}),/forbidden/)
 await assert.rejects(handler({admin:true,query:{month:'1405/09',workshop:'3'}}),{statusCode:400})
})

test('unified table separates confirmed, pending and cross-source overlaps; never turns orders into output',()=>{
 const h={orders:[{product_code:'9000',requested_quantity:999}],receipts:[{event_id:'r1',receipt_date:'1405/09/01',workshop:'1',product_code:'4010001',product_name:'ست',receipt_quantity:10,display_unit:'ست',source_unit:'ست',final_equivalent:1,center_code:'1005'},{event_id:'r2',receipt_date:'1405/09/01',workshop:'1',product_code:'2040001',product_name:'برش',receipt_quantity:44,display_unit:'عدد',source_unit:'عدد',final_equivalent:0,center_code:'1002'}]}
 const r={reports:[{recordId:'g1',date:'1405/09/01',source:'google',kind:'packing',status:'approved',rows:[{recordId:'g1:1',code:'4010001',station:'13',unit:'ست',quantity:10}]},{recordId:'i1',date:'1405/09/01',source:'inbox',kind:'survey',status:'pending',rows:[{code:'4010001',unit:'ست',quantity:12}]},{recordId:'w1',date:'1405/09/02',source:'website',kind:'stage',status:'registered',rows:[{code:'2040001',station:'11',unit:'عدد',quantity:0}]}]}
 const p=unifiedProductionReports(h,r,'1405/09','1')
 assert.equal(p.rows.length,5);assert.equal(p.aggregation,'source-separated')
 assert.equal(p.rows.filter(x=>x.requiresReconciliation).length,2)
 assert.equal(p.rows.find(x=>x.status==='pending').quantity,12)
 assert.equal(p.rows.find(x=>x.date==='1405/09/02').quantity,0)
 assert.equal(p.rows.find(x=>x.id==='history:r2').stage,'cut')
 assert.ok(!p.rows.some(x=>x.code==='9000'))
 assert.equal(unifiedProductionReports(h,r,'1405/10','1').rows.length,0)
 assert.deepEqual(unifiedProductionReports(h,r,'1405/09','1'),p)
})

test('W1 business semi-made label is distinct from verified technical final single stage, W2 stays final',()=>{const r={event_id:'single',receipt_date:'1405/09/01',workshop:'1',product_code:'3010002',product_name:'single',receipt_quantity:5,display_unit:'عدد',source_unit:'عدد',final_equivalent:1,center_code:'1005'};const a=unifiedProductionReports({receipts:[r]},null,'1405/09','1').rows[0];assert.equal(a.stage,'finished');assert.equal(a.businessStage,'intermediate');const b=unifiedProductionReports({receipts:[{...r,workshop:'2',center_code:'1012'}]},null,'1405/09','2').rows[0];assert.equal(b.stage,'finished');assert.equal(b.businessStage,'finished')})
