import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {storefrontMonthDemand,storefrontReadiness,tehranMonthWindow,mergeReviewTargets,historicalWorkdayEstimate} from '../server/utils/saba-storefront-demand.mjs'
import {tehranToday} from '../shared/saba-survey.mjs'
const order='00000000-0000-5000-8000-000000000001',today='1405/10/04'
const goods=[['4020001','ست ملحفه ساده و روبالشتی','ست ملحفه ها','عدد'],['3010027','گان اسلیو (تک)','گان ها','عدد']]
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.exec(readFileSync(new URL('../../backend/saba-customer-production-orders.sql',import.meta.url),'utf8'))
 sql.exec("CREATE TABLE goods_master(code TEXT PRIMARY KEY,name TEXT,group_name TEXT,unit TEXT,active INTEGER,saleable INTEGER); CREATE TABLE saba_commercial_plan_state_v1(shop TEXT,month TEXT,context TEXT,assignments TEXT); CREATE TABLE saba_operator_bom_snapshot(id INTEGER PRIMARY KEY,payload TEXT);")
 for(const g of goods)sql.prepare("INSERT INTO goods_master VALUES(?,?,?,?,1,1)").run(...g)
 sql.exec("INSERT INTO users VALUES(1,'owner','owner@example.test','!','!','customer'),(2,'other','other@example.test','!','!','customer'); INSERT INTO products VALUES(2078923,'ست ملحفه ساده و روبالشتی',NULL),(2078046,'گان بیمار اسلیو',NULL);")
 sql.prepare("INSERT INTO orders(id,user_id,status,created_at) VALUES(?,1,'pending','2026-12-25 20:19:04')").run(order)
 sql.prepare("INSERT INTO order_items VALUES(?,?,?)").run(order,2078923,1);sql.prepare("INSERT INTO order_items VALUES(?,?,?)").run(order,2078046,5)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)})});return wrap()}}
 return {sql,db}
}
test('exact storefront month intake raises proposed target 1 set + 5 count once, not confirmed; cancellation and exact approved link excluded',async()=>{
 const x=fixture(),[from,to]=tehranMonthWindow('1405/10')
 assert.equal(tehranToday(new Date(from.replace(' ','T')+'Z')),'1405/10/01')
 assert.equal(tehranToday(new Date(to.replace(' ','T')+'Z')),'1405/11/01')
 const confirmed=[{code:'3010027',name:'گان اسلیو (تک)',unit:'عدد',quantity:7}]
 const a=await storefrontMonthDemand(x.db,'1','1405/10',confirmed)
 assert.equal(a.known,true);assert.equal(a.unmatched,0)
 assert.deepEqual(a.targets.map(r=>[r.code,r.unit,r.quantity]),[['3010027','عدد',5],['4020001','ست',1]])
 assert.deepEqual(a.combined.map(r=>[r.code,r.confirmed,r.storefront,r.quantity]),[['3010027',7,5,12],['4020001',0,1,1]])
 assert.deepEqual(await storefrontMonthDemand(x.db,'1','1405/10',confirmed),a)
 assert.equal((await storefrontMonthDemand(x.db,'2','1405/10',[])).targets.length,0)
 assert.equal((await storefrontMonthDemand(x.db,'1','1405/11',[])).targets.length,0)
 assert.equal(x.sql.prepare("SELECT count(*) n FROM saba_commercial_demand_v1").get().n,0)
 x.sql.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(order)
 assert.equal((await storefrontMonthDemand(x.db,'1','1405/10',[])).targets.length,0)
 x.sql.prepare("UPDATE orders SET status='approved' WHERE id=?").run(order)
 assert.equal((await storefrontMonthDemand(x.db,'1','1405/10',[])).targets.length,2)
 x.sql.prepare("INSERT INTO saba_commercial_demand_v1 VALUES(?,1,'1','4020001','set','ست',1,'1405/10/20',0,'storefront',1)").run(order)
 assert.equal((await storefrontMonthDemand(x.db,'1','1405/10',[])).targets.length,0)
})
test('customer estimate is owner only and unknown without current verified context',async()=>{
 const {db,sql}=fixture()
 assert.equal(await storefrontReadiness(db,2,order,today),null)
 const pending=await storefrontReadiness(db,1,order,today);assert.equal(pending.status,'assessment-pending');assert.equal(pending.earliestDate,null);assert.equal(pending.calendarDays,null);assert.equal(pending.historicalLines.length,2);assert(pending.historicalLines.every(x=>x.estimate===null));assert.equal(pending.sequentialHours,null)
 // Isolated fixture only, no genuine availability assumed. Two independent
 // products, each with a verified selected recipe and ready finished stock.
 const recipes=goods.map(([code,name],i)=>({code,name,warehouse:'W1',unit:i===0?'ست':'عدد',stage:i===0?'ست':'محصول نیمه‌ساخته',formulaKey:'f'+i,output:1,resource:'r'+i,minimum:4,maximum:10,dailyTarget:6,materials:[{warehouse:'W1',code:'1010001',unit:'متر',quantity:1}]}))
 const context={shop:'1',asOf:today,stockAsOf:today,actualAsOf:today,coverageConfirmed:true,stockConfirmed:true,bomConfirmed:true,capacityConfirmed:true,fulfillmentConfirmed:true,stockSource:'test',bomSource:'test',capacitySource:'test',fulfillmentSource:'test',stock:recipes.map((r,i)=>({warehouse:r.warehouse,code:r.code,unit:r.unit,free:i===0?1:5})),recipes,buffer:[],fulfilled:[],closed:[]}
 const snapshot={schema:1,sourceSha256:'test',catalog:recipes.map(r=>({code:r.code,name:r.name,active:true})),variants:recipes.map(r=>({key:r.formulaKey,productCode:r.code,outputQuantity:1,outputUnit:r.unit,scope:'whole-product',materials:r.materials.map(m=>({code:m.code,quantity:m.quantity,unit:m.unit}))}))}
 sql.prepare("INSERT INTO saba_commercial_plan_state_v1 VALUES('1','1405/10',?,'[]')").run(JSON.stringify(context))
 sql.prepare("INSERT INTO saba_operator_bom_snapshot VALUES(1,?)").run(JSON.stringify(snapshot))
 const eta=await storefrontReadiness(db,1,order,today)
 assert.deepEqual(eta,{status:'estimated',earliestDate:'1405/10/05',calendarDays:1})
 assert.equal(await storefrontReadiness(db,2,order,today),null)
 assert.equal((await storefrontReadiness(db,1,order,'1405/10/05')).status,'assessment-pending')
 assert.equal(sql.prepare("SELECT status FROM orders").get().status,'pending')
})
test('private workshop target and owner estimate components compile; no customer detail exposed',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 for(const p of ['../components/SabaCommercialPlan.vue','../components/CustomerOrderReadiness.vue']){const {descriptor,errors}=parse(read(p));assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:p,id:'test'}).errors,[])}
 const view=read('../components/SabaCommercialPlan.vue'),store=read('../components/Storefront.vue'),api=read('../server/api/order-readiness.get.js')
 assert.match(view,/هدف پیشنهادی از درخواست‌های خرید سایت/);assert.match(view,/r.confirmed/);assert.match(view,/r.storefront/)
 assert.match(store,/CustomerOrderReadiness v-if="user\?\.role==='customer'&&visibleOrderDetails\[o.id\]"/)
 assert.match(api,/user_id=\?/);assert.match(api,/private, no-store/);assert.match(api,/user\?\.role!=='customer'/)
})

test('historical single-model 200 sets fit within one lower-rate observed day, without an invented hours figure',()=>{
 const rows=[{date:'1405/09/01',quantity:1400},{date:'1405/09/02',quantity:1200},{date:'1405/09/03',quantity:900},{date:'1405/09/04',quantity:600},{date:'1405/09/08',quantity:1200},{date:'1405/09/09',quantity:400},{date:'1405/09/10',quantity:800},{date:'1405/09/14',quantity:500},{date:'1405/09/15',quantity:1000}]
 const estimate=historicalWorkdayEstimate(rows,{quantity:200},'1405/10');assert.equal(estimate.workdays,1);assert.equal(estimate.hours,null);assert.ok(estimate.sampleDays>=2)
 const one=historicalWorkdayEstimate(rows.slice(0,1),{quantity:200},'1405/10');assert.equal(one.confidence,'single-observation');assert.equal(one.sampleDays,1);assert.equal(one.hours,null);assert.equal(historicalWorkdayEstimate([],{quantity:200},'1405/10'),null)
})

test('single-model 200-set customer historical time uses normal-day setting as an estimate, never a promise or measured historical minutes',async()=>{
 const {db,sql}=fixture()
 sql.exec("INSERT INTO goods_master VALUES('4010001','ست گان بیمار','ست گان ها','عدد',1,1);INSERT INTO products VALUES(2078834,'ست گان کلاه شلوار بیمار',NULL);CREATE TABLE saba_sepidar_daily_receipts(workshop TEXT,receipt_date TEXT,product_code TEXT,display_unit TEXT,final_equivalent INTEGER,center_code TEXT,receipt_quantity REAL);")
 sql.prepare("DELETE FROM order_items WHERE order_id=?").run(order)
 sql.prepare("INSERT INTO order_items VALUES(?,?,200)").run(order,2078834)
 sql.exec("INSERT INTO saba_sepidar_daily_receipts VALUES('1','1405/09/01','4010001','ست',1,'1005',1120),('1','1405/09/02','4010001','ست',1,'1005',1200);")
 let eta=await storefrontReadiness(db,1,order,today)
 assert.equal(eta.status,'assessment-pending');assert.equal(eta.historical.hours,null)
 sql.exec("INSERT INTO saba_hourly_normal_day_v1 VALUES('1',480,'synthetic example',1)")
 eta=await storefrontReadiness(db,1,order,today)
 assert.equal(eta.status,'assessment-pending');assert.equal(eta.earliestDate,null)
 assert.equal(eta.historical.hourMethod,'usual-day-estimate')
 assert.equal(Math.round(eta.historical.hours*60),83)
 assert.equal(await storefrontReadiness(db,2,order,today),null)
 assert.equal(sql.prepare("SELECT count(*) n FROM saba_hourly_observation_v1").get().n,0)
})

test('mixed cart shows per-line unknowns or historical estimate rather than treating independent throughput as delivery',async()=>{
 const {db,sql}=fixture()
 sql.exec("CREATE TABLE saba_sepidar_daily_receipts(workshop TEXT,receipt_date TEXT,product_code TEXT,display_unit TEXT,final_equivalent INTEGER,center_code TEXT,receipt_quantity REAL);INSERT INTO saba_sepidar_daily_receipts VALUES('1','1405/09/01','4020001','ست',1,'1005',60),('1','1405/09/02','4020001','ست',1,'1005',100);INSERT INTO saba_hourly_normal_day_v1 VALUES('1',480,'synthetic example',1)")
 const r=await storefrontReadiness(db,1,order,today)
 assert.equal(r.status,'assessment-pending');assert.equal(r.earliestDate,null)
 assert.equal(r.historicalLines.length,2)
 assert.equal(r.historicalLines.find(l=>l.unit==='ست').estimate.hourMethod,'usual-day-estimate')
 assert.equal(r.historicalLines.find(l=>l.unit==='عدد').estimate,null)
 assert.equal(r.sequentialHours,null)
})

test('one valid exact receipt day gives low-confidence workload; two exact registered components are only a partial workload, never a set ETA',async()=>{
 const {db,sql}=fixture()
 // The fixture uses synthetic counts and the approved public component
 // dimensions, not current live inventory or production data.
 sql.exec("UPDATE goods_master SET name='ست ملحفه 220*120 ساده و روبالشتی 70*50 سفید 25 گرم' WHERE code='4020001';INSERT INTO goods_master VALUES('3060005','ملحفه بدون کش 120*220 سفید 25 گرم','ملحفه','عدد',1,1),('3050001','روبالشتی 50*70 سفید 25گرم','روبالشتی ها','عدد',1,1);CREATE TABLE saba_sepidar_daily_receipts(workshop TEXT,receipt_date TEXT,product_code TEXT,display_unit TEXT,final_equivalent INTEGER,center_code TEXT,receipt_quantity REAL);")
 sql.exec("INSERT INTO saba_sepidar_daily_receipts VALUES('1','1405/09/17','3010027','عدد',1,'1005',240),('1','1405/09/17','3060005','عدد',1,'1005',650),('1','1405/09/17','3050001','عدد',1,'1005',1300);INSERT INTO saba_hourly_normal_day_v1 VALUES('1',480,'synthetic example',1)")
 const r=await storefrontReadiness(db,1,order,today)
 assert.equal(r.status,'assessment-pending');assert.equal(r.earliestDate,null)
 const gown=r.historicalLines.find(l=>l.unit==='عدد').estimate,set=r.historicalLines.find(l=>l.unit==='ست').estimate
 assert.equal(gown.confidence,'single-observation');assert.equal(Math.round(gown.hours*60),10)
 assert.equal(set.kind,'component-only');assert.equal(set.confidence,'single-observation');assert.equal(Math.round(set.hours*60),2)
 assert.equal(r.sequentialHours,null);assert.equal(Math.round(r.partialWorkHours*60),12)
 // Nominal final packing can be added to the verified two-component proxy
 // only after a manager declares a duration for that single finished SKU.
 sql.prepare("INSERT INTO saba_product_final_pack_hint_v1 VALUES('1','4020001','ست',45,'synthetic manager hint',1)").run()
 const packed=await storefrontReadiness(db,1,order,today),packedSet=packed.historicalLines.find(l=>l.unit==='ست').estimate
 assert.equal(packed.status,'assessment-pending');assert.equal(packed.earliestDate,null)
 assert.equal(packedSet.kind,'component-only');assert.equal(packedSet.packingSecondsPerUnit,45);assert.equal(packedSet.packingMethod,'manager-reported-provisional')
 assert.equal(Math.round(packedSet.componentHours*60),2);assert.equal(Math.round(packedSet.packingHours*3600),45)
 assert.equal(Math.round(packedSet.hours*60),3);assert.equal(Math.round(packed.partialWorkHours*60),13);assert.equal(packed.sequentialHours,null)
 // When exact finished-product receipt evidence exists, no packaging hint is
 // added to the finished rate, avoiding double counting.
 sql.exec("INSERT INTO saba_sepidar_daily_receipts VALUES('1','1405/09/17','4020001','ست',1,'1005',400)")
 const completed=await storefrontReadiness(db,1,order,today),finished=completed.historicalLines.find(l=>l.unit==='ست').estimate
 assert.equal(finished.packingSecondsPerUnit,undefined);assert.equal(finished.kind,undefined)
 sql.exec("DELETE FROM saba_sepidar_daily_receipts WHERE product_code='4020001'")
 sql.prepare("UPDATE goods_master SET active=0 WHERE code='3060005'").run()
 const mismatch=await storefrontReadiness(db,1,order,today)
 assert.equal(mismatch.historicalLines.find(l=>l.unit==='ست').estimate,null)
 assert.equal(mismatch.sequentialHours,null);assert.equal(Math.round(mismatch.partialWorkHours*60),10)
 assert.equal(await storefrontReadiness(db,2,order,today),null)
 assert.equal(sql.prepare("SELECT status FROM orders").get().status,'pending')
})
test('same-workshop mixed exact models with one-day evidence produce workload subtotal only, no readiness date',async()=>{
 const {db,sql}=fixture()
 sql.exec("INSERT INTO goods_master VALUES('3010002','گان بیمار ساده','گان ها','عدد',1,1);INSERT INTO products VALUES(2078033,'گان بیمار ساده',NULL);CREATE TABLE saba_sepidar_daily_receipts(workshop TEXT,receipt_date TEXT,product_code TEXT,display_unit TEXT,final_equivalent INTEGER,center_code TEXT,receipt_quantity REAL);INSERT INTO saba_sepidar_daily_receipts VALUES('1','1405/09/17','3010027','عدد',1,'1005',240),('1','1405/09/17','3010002','عدد',1,'1005',1800);INSERT INTO saba_hourly_normal_day_v1 VALUES('1',480,'synthetic example',1)")
 sql.prepare("DELETE FROM order_items WHERE order_id=?").run(order)
 sql.prepare("INSERT INTO order_items VALUES(?,?,1)").run(order,2078033);sql.prepare("INSERT INTO order_items VALUES(?,?,2)").run(order,2078046)
 sql.prepare("UPDATE orders SET status='approved' WHERE id=?").run(order)
 const r=await storefrontReadiness(db,1,order,today)
 assert.equal(r.status,'assessment-pending');assert.equal(r.earliestDate,null)
 assert.equal(Math.round(r.sequentialHours*60),5);assert(r.historicalLines.every(l=>l.estimate.confidence==='single-observation'))
 assert.equal(r.partialWorkHours,undefined);assert.equal(sql.prepare('SELECT status FROM orders').get().status,'approved')
})
