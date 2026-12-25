import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {schema} from '../shared/saba-public-daily.mjs'
import {parseOperatorReport,validateBomSnapshot,selectedReportDay,reportCatalog} from '../shared/saba-operator-report.mjs'
import {parseReviewDecision,verifyNativeForApproval,reviewAuditSchema,reviewLookupSql,reviewInsertSql,reviewUpdateSql,nativeReviewStatus,decisionReplay,nativeReportForReview} from '../shared/saba-operator-report-review.mjs'
import {receivedWorkshopReports} from '../server/utils/saba-received-reports.js'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
// Synthetic fixture only: fictitious SKU/name/coefficients, no private BOM, no site/database calls.
const today='1405/10/05',month='1405/10',shop='1'
const c=(code,name,unit='عدد')=>({code,name,unit,group:Number(code.slice(0,3)),active:true})
const catalog=[c('2049999','برش گان فرضی'),c('2059999','برش شلوار فرضی'),c('2079999','برش کلاه فرضی'),c('2149999','برش روبالشتی فرضی'),c('3039999','کلاه آماده فرضی'),c('4019999','ست گان کلاه شلوار فرضی'),c('3059999','روبالشتی فرضی'),c('1019999','پارچه آبی فرضی','متر'),c('1019998','پارچه کلاه فرضی','متر'),c('1019997','پارچه سفید فرضی','متر'),c('1039999','کش فرضی','سانتی متر'),c('1059999','بسته فرضی')]
const m=(code,quantity)=>({code,name:catalog.find(c=>c.code===code).name,unit:catalog.find(c=>c.code===code).unit,quantity,sourceRow:1})
const f=(productCode,id,batch,materials,station=null)=>({key:[productCode,id,id,'1'].join('|'),productCode,formulaId:id,formulaCode:id,version:'1',outputUnit:'عدد',outputQuantity:batch,scope:station?'cut-station':'whole-product',station,workshop:station?'1':null,materials})
const gown=f('2049999','G','1',[m('1019999','1.2')],'11'),trousers=f('2059999','T','2',[m('1019999','0.8')],'11'),cap=f('2079999','C','2',[m('1019998','0.6')],'11'),pillowCut=f('2149999','P','2',[m('1019997','1.4')],'11')
const setA=f('4019999','S1','100',[m('2049999','100'),m('2059999','200'),m('2079999','100'),m('1039999','4000'),m('1059999','1')]),setB=f('4019999','S2','100',[m('2049999','100'),m('2059999','200'),m('3039999','100')]),pillow=f('3059999','P1','100',[m('2149999','100'),m('1059999','1')])
const snapshot={schema:1,sourceFile:'overnight-synthetic.xlsx',sourceSha256:'c'.repeat(64),sourceDate:'1405/10/02',catalog,variants:[gown,trousers,cap,pillowCut,setA,setB,pillow]}
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444']
const row=(f,qty,station)=>({station,stage:'',productCode:f.productCode,quantity:qty,formulaKey:f.key,materials:f.materials.map(m=>({code:m.code,net:null,waste:null})),cutLengthMeters:station==='11'?10.54:null,cutLengths:station==='11'?1:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null})
const make=(id,rows)=>{const x=parseOperatorReport({id,date:today,shop,power:0,rows},{today,allowed:[shop],snapshot,closed:[]});assert(x);const {id:ignored,...report}=x;return {id,payload:JSON.stringify({...report,submittedBy:null,submittedVia:'workshop-link',submitterScope:'workshop-link-1'})}}
const dbWrapper=sql=>({prepare(statement){const prepared=sql.prepare(statement);let args=[];const q={bind(...v){args=v;return q},async all(){return {results:prepared.all(...args)}},async first(){return prepared.get(...args)}};return q}})
const actual=rows=>rows.filter(r=>r.status==='approved'&&r.stage==='finished').map(r=>[r.code,r.quantity,r.unit]).sort((a,b)=>a[0].localeCompare(b[0]))
function decide(sql,d){const raw=sql.prepare(reviewLookupSql).get(d.id);if(decisionReplay(raw,d))return raw;assert.equal(nativeReviewStatus(raw),'pending');if(d.decision==='approved')assert(verifyNativeForApproval(raw,snapshot,today));sql.exec('BEGIN');try{sql.prepare(reviewInsertSql).run(d.decision,1234567,d.reason,d.id,raw.payload,'internal-report-v1');sql.prepare(reviewUpdateSql).run(d.decision,d.id,raw.payload,d.decision,d.reason);sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}const after=sql.prepare(reviewLookupSql).get(d.id);assert(decisionReplay(after,d));return after}
test('isolated 7 sets + 1 pillowcase scenario: prefill, material standard, actual and audited approval',async()=>{
 assert(validateBomSnapshot(snapshot));assert.equal(selectedReportDay(today,today).mode,'today');assert.equal(selectedReportDay('1405/10/06',today).mode,'future');assert.equal(selectedReportDay('1405/10/01',today).mode,'past')
 const scope=reportCatalog(snapshot,['1']);assert.equal(scope.stations.length,3);assert.equal(scope.products.find(x=>x.code==='4019999').choices.find(x=>x.station==='13').variants.length,2)
 const cut=make(ids[0],[row(gown,7,'11'),row(trousers,14,'11'),row(cap,7,'11'),row(pillowCut,1,'11')]),finished=make(ids[1],[row(setA,7,'13'),row(pillow,1,'13')]),reject=make(ids[2],[row(setA,1,'13')]),spoof=make(ids[3],[row(setA,99,'13')])
 const cutRows=JSON.parse(cut.payload).rows,finishedRows=JSON.parse(finished.payload).rows
 assert.deepEqual(cutRows.map(x=>x.good),[7,14,7,1]);assert.deepEqual(finishedRows.map(x=>[x.good,x.unit]),[[7,'ست'],[1,'عدد']])
 assert.deepEqual(finishedRows[0].materials.slice(0,3).map(x=>x.expected),[7,14,7]);assert.equal(finishedRows[1].materials[0].expected,1);assert.equal(finishedRows[0].materials.find(x=>x.code==='1059999').expected,.07);assert.equal(finishedRows[0].materials.find(x=>x.code==='1059999').net,null)
 assert(cutRows.every(x=>x.netFabricMeters===null&&x.wasteMeters===null));assert.equal(cutRows[0].materials[0].expected+cutRows[1].materials[0].expected,14);assert.equal(cutRows[2].materials[0].expected,2.1);assert.equal(cutRows[3].materials[0].expected,.7)
 const sql=new DatabaseSync(':memory:');sql.exec(schema+';'+reviewAuditSchema);const insert=sql.prepare('INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,?,?)')
 for(const r of [cut,finished,reject])insert.run(r.id,1,'pending',r.payload);insert.run(spoof.id,1,'approved',spoof.payload)
 const names=new Set(['saba_daily_inbox','saba_operator_report_review_audit'])
 const read=async()=>unifiedProductionReports({},await receivedWorkshopReports(dbWrapper(sql),names,month,shop,today),month,shop)
 let viewed=await read();assert.equal(viewed.rows.filter(r=>r.status==='pending').length,7);assert.equal(viewed.rows.filter(r=>r.status==='unknown').length,1);assert.deepEqual(actual(viewed.rows),[])
 const d=(id,decision,reason='')=>parseReviewDecision({id,date:today,shop,decision,reason,confirmed:true},today)
 assert.equal(parseReviewDecision({id:finished.id,date:today,shop,decision:'approved',reason:'',confirmed:false},today),null)
 const approved=decide(sql,d(finished.id,'approved'));assert.equal(nativeReviewStatus(approved),'approved');assert.equal(nativeReportForReview(approved,today).rows[0].quantity,7)
 assert.deepEqual(decide(sql,d(finished.id,'approved')),approved);assert.equal(sql.prepare('SELECT count(*) n FROM saba_operator_report_review_audit').get().n,1)
 // Different decision after final status is not a replay and cannot update via the pending-only SQL.
 assert.equal(decisionReplay(approved,d(finished.id,'rejected','رد آزمایشی')),false);assert.equal(sql.prepare(reviewUpdateSql).run('rejected',finished.id,approved.payload,'rejected','رد آزمایشی').changes,0)
 decide(sql,d(reject.id,'rejected','رد آزمایشی'));viewed=await read();assert.deepEqual(actual(viewed.rows),[['3059999',1,'عدد'],['4019999',7,'ست']]);assert.equal(viewed.rows.find(r=>r.code==='3059999'&&r.status==='approved').businessStage,'intermediate')
 decide(sql,d(cut.id,'approved'));viewed=await read();assert.equal(viewed.rows.filter(r=>r.status==='approved'&&r.stage==='cut').length,4);assert.deepEqual(actual(viewed.rows),[['3059999',1,'عدد'],['4019999',7,'ست']])
 const native=await receivedWorkshopReports(dbWrapper(sql),names,month,shop,today);native.reports.push({recordId:'google-duplicate',date:today,source:'google',kind:'packing',status:'approved',rows:[{recordId:'google-duplicate:0',code:'4019999',name:'ست فرضی',station:'13',unit:'ست',quantity:7}]});const overlap=unifiedProductionReports({},native,month,shop);const matching=overlap.rows.filter(r=>r.code==='4019999'&&r.status==='approved'&&r.stage==='finished');assert.equal(overlap.aggregation,'source-separated');assert.equal(matching.length,2);assert(matching.every(r=>r.requiresReconciliation===true));
 // Altered stored payload cannot inherit the original audit approval and must never count.
 sql.prepare('UPDATE saba_daily_inbox SET payload=? WHERE request_id=?').run(JSON.stringify({...JSON.parse(finished.payload),power:1}),finished.id)
 viewed=await read();assert.deepEqual(actual(viewed.rows),[]);assert.equal(viewed.rows.find(r=>r.code==='3059999').status,'unknown')
 assert(!verifyNativeForApproval({...approved,payload:JSON.stringify({...JSON.parse(approved.payload),formulaSource:'b'.repeat(64)})},snapshot,today))
 sql.close()
})
test('manager review source is private, origin checked, audit exact, no order demand or stock mutations',()=>{
 const api=readFileSync(new URL('../server/api/admin/saba-operator-report-review.js',import.meta.url),'utf8'),page=readFileSync(new URL('../pages/saba-operator-report-review.vue',import.meta.url),'utf8')
 assert.match(api,/await requireCatalogAdmin\(event,method==='POST'\)/);assert.match(api,/verifyNativeForApproval/);assert.match(api,/await db.batch/);assert.match(api,/decisionReplay/);assert.doesNotMatch(api,/INSERT INTO (orders|goods_master|saba_cutting_daily)|UPDATE (orders|goods_master)/)
 assert.match(reviewInsertSql,/status='pending'/);assert.match(reviewUpdateSql,/original_payload=saba_daily_inbox.payload/);assert.match(page,/confirmed.value/);assert.match(page,/تأیید نهایی گزارش/);assert.match(page,/نه سفارش مشتری یا تغییر موجودی انبار/)
})
