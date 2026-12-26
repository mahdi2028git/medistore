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
 assert(cutRows.every(x=>x.netFabricMeters===null&&x.wasteMeters===0));assert.equal(cutRows[0].materials[0].expected+cutRows[1].materials[0].expected,14);assert.equal(cutRows[2].materials[0].expected,2.1);assert.equal(cutRows[3].materials[0].expected,.7)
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
 assert.match(api,/await requireSabaPlanningManager\(event,method==='POST'\)/);assert.match(api,/verifyNativeForApproval/);assert.match(api,/await db.batch/);assert.match(api,/decisionReplay/);assert.doesNotMatch(api,/INSERT INTO (orders|goods_master|saba_cutting_daily)|UPDATE (orders|goods_master)/)
 assert.match(reviewInsertSql,/status='pending'/);assert.match(reviewUpdateSql,/original_payload=saba_daily_inbox.payload/);assert.match(page,/confirmed.value/);assert.match(page,/تأیید نهایی گزارش/);assert.match(page,/نه سفارش مشتری یا تغییر موجودی انبار/)
})

test('integrated order approval to material plan to actual report, with no automatic fulfillment',async()=>{
 const {computeCommercialCapacity,commercialDemandVersion,commercialPlanStatus}=await import('../shared/saba-commercial-capacity.mjs')
 const {commercialDemandLines}=await import('../shared/saba-customer-production-order.mjs')
 const {insertCommercialDemandSql,approveCustomerOrderSql,commercialDemandArgs,insertReviewAuditSql,reviewAuditArgs}=await import('../server/utils/saba-customer-commercial-review.mjs')
 const sql=new DatabaseSync(':memory:')
 sql.exec(schema+';'+reviewAuditSchema+';'+readFileSync(new URL('../../backend/saba-customer-production-orders.sql',import.meta.url),'utf8'))
 const asOf='1405/10/04',due='1405/10/30',setCode=setA.productCode,pillCode=pillow.productCode
 const stock=(warehouse,code,unit,free)=>({warehouse,code,unit,free})
 const location=code=>[gown.productCode,trousers.productCode,cap.productCode,pillowCut.productCode].includes(code)?'cut':code===setCode||code===pillCode?'finished':'raw'
 const recipe=(f,unit,stage)=>({warehouse:location(f.productCode),code:f.productCode,name:catalog.find(c=>c.code===f.productCode).name,unit,output:Number(f.outputQuantity),formulaKey:f.key,resource:stage==='برش'?'cut-line':'pack-line',minimum:1,maximum:20,dailyTarget:10,workerDailyRate:5,stage,materials:f.materials.map(m=>({warehouse:location(m.code),code:m.code,unit:m.unit,quantity:Number(m.quantity)}))})
 const context={shop,asOf,stockAsOf:asOf,actualAsOf:asOf,coverageConfirmed:true,stockConfirmed:true,bomConfirmed:true,capacityConfirmed:true,fulfillmentConfirmed:true,stockSource:'SYNTHETIC',bomSource:'SYNTHETIC',capacitySource:'SYNTHETIC',fulfillmentSource:'SYNTHETIC',closed:[],fulfilled:[],buffer:[{warehouse:'cut',code:gown.productCode,unit:'عدد',quantity:2}],stock:[stock('cut',gown.productCode,'عدد',2),stock('cut',trousers.productCode,'عدد',4),stock('cut',cap.productCode,'عدد',7),stock('cut',pillowCut.productCode,'عدد',0),stock('finished',setCode,'ست',0),stock('finished',pillCode,'عدد',0),...catalog.filter(c=>location(c.code)==='raw').map(c=>stock('raw',c.code,c.unit,1000))],recipes:[...([gown,trousers,cap,pillowCut].map(f=>recipe(f,'عدد','برش'))),recipe(setA,'ست','ست'),recipe(pillow,'عدد','محصول تکی')]}
 const mapping=new Map([[1234567,{shop,code:setCode,name:'ست گان کلاه شلوار فرضی',basis:'ست',publicUnit:'ست'}],[1234568,{shop,code:pillCode,name:'روبالشتی فرضی',basis:'عدد',publicUnit:'عدد'}]])
 const request=(id,lines)=>{const payload={lines};sql.prepare("INSERT INTO saba_customer_order_requests_v1(request_id,request_hash,received,received_date,status,revision,payload) VALUES(?,?,1,?,'pending',1,?)").run(id,id,asOf,JSON.stringify(payload));return payload}
 const approve=(id,payload)=>{const mapped=commercialDemandLines(payload,mapping,due,asOf);assert(mapped);sql.exec('BEGIN');try{for(const l of mapped)assert.equal(sql.prepare(insertCommercialDemandSql).run(...commercialDemandArgs(id,l,1,1)).changes,1);assert.equal(sql.prepare(insertReviewAuditSql).run(...reviewAuditArgs(id,1,1,'approved',{type:'synthetic-test'})).changes,1);assert.equal(sql.prepare(approveCustomerOrderSql).run(id,1).changes,1);sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}
 const readDemand=()=>sql.prepare('SELECT * FROM saba_commercial_demand_v1 ORDER BY request_id,line_number').all().map(r=>({id:r.request_id+':'+r.line_number,shop:r.shop,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date,urgent:r.urgent===1,confirmed:true}))
 const plan=()=>computeCommercialCapacity({shop,month,asOf,orders:readDemand(),context,traceRequirements:true})
 const a=request('synthetic-first',[{productId:1234567,quantity:5,unit:'ست'}]);approve('synthetic-first',a)
 const before=plan();assert(before.ready&&before.finishable);assert.equal(before.targets[0].quantity,5)
 const prior={revision:1,context:{...context,demandVersion:commercialDemandVersion(readDemand())}}
 const b=request('synthetic-next',[{productId:1234568,quantity:1,unit:'عدد'},{productId:1234567,quantity:2,unit:'ست'}])
 assert.equal(commercialPlanStatus(prior,readDemand(),asOf),'current');assert.deepEqual(plan().targets,before.targets)
 approve('synthetic-next',b);assert.equal(commercialPlanStatus(prior,readDemand(),asOf),'stale')
 const after=plan();assert(after.ready&&after.finishable);assert.equal(after.targets.find(x=>x.code===setCode).quantity,7);assert.equal(after.targets.find(x=>x.code===pillCode).quantity,1)
 const total=code=>after.assignments.filter(r=>r.code===code).reduce((n,r)=>n+r.quantity,0)
 assert.deepEqual([total(gown.productCode),total(trousers.productCode),total(cap.productCode),total(pillowCut.productCode)],[7,10,0,1])
 const blue=after.decision.materials.find(x=>x.code==='1019999');assert(Math.abs(blue.gross-12.4)<1e-8);assert.equal(blue.net,0)
 assert(after.assignments.every(r=>after.calendar.all.includes(r.date)&&r.date>asOf));assert(after.decision.workdays>=after.decision.scheduledDays)
 const packed=make(ids[1],[row(setA,7,'13'),row(pillow,1,'13')])
 sql.prepare('INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,?,?)').run(packed.id,1,'pending',packed.payload)
 const names=new Set(['saba_daily_inbox','saba_operator_report_review_audit'])
 const view=async()=>unifiedProductionReports({},await receivedWorkshopReports(dbWrapper(sql),names,month,shop,today),month,shop)
 assert.deepEqual(actual((await view()).rows),[])
 decide(sql,parseReviewDecision({id:packed.id,date:today,shop,decision:'approved',reason:'',confirmed:true},today))
 assert.deepEqual(actual((await view()).rows),[['3059999',1,'عدد'],['4019999',7,'ست']])
 // The report is real production evidence, not proof of allocation or customer delivery.
 assert.deepEqual(plan().targets,after.targets);assert.deepEqual(context.fulfilled,[]);assert.equal(readDemand().length,3)
 sql.close()
})

test('additional actual consumables survive immutable review replay and are visible without stock mutation',()=>{
 const r={...row(gown,2,'11'),consumables:[{code:'1059999',net:3,waste:0}]},x=make(ids[0],[r]),raw={request_id:x.id,status:'pending',payload:x.payload}
 assert(verifyNativeForApproval(raw,snapshot,today));const view=nativeReportForReview(raw,today);assert.equal(view.rows[0].consumables[0].net,3)
 const tampered=JSON.parse(x.payload);tampered.rows[0].consumables[0].unit='متر';assert.equal(verifyNativeForApproval({...raw,payload:JSON.stringify(tampered)},snapshot,today),false)
})

test('native report void is owner-only, audited, atomic and never changes approved production',async()=>{
 const {parseVoid,canVoid,validVoid,voidReplay,voidAuditSchema,voidInsertSql,voidUpdateSql,voidLookupSql}=await import('../shared/saba-report-history.mjs')
 const sql=new DatabaseSync(':memory:');sql.exec(schema+';'+reviewAuditSchema+';'+voidAuditSchema)
 const rows=make(ids[0],[row(setA,7,'13')]),approved=make(ids[1],[row(setA,2,'13')]),insert=sql.prepare('INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,?,?)')
 for(const r of [rows,approved])insert.run(r.id,1,'pending',r.payload)
 decide(sql,{id:approved.id,decision:'approved',reason:''})
 const decision=parseVoid({id:rows.id,date:today,shop,reason:'آزمایش ابطال',confirmed:true},today);assert(decision)
 assert.equal(parseVoid({...decision,confirmed:false},today),null);assert.equal(parseVoid({...decision,reason:''},today),null)
 assert(canVoid({admin:true},{native:true,status:'pending'}));assert(!canVoid({manager:true,admin:false},{native:true,status:'pending'}));assert(!canVoid({admin:true},{native:true,status:'approved'}));assert(!canVoid({admin:true},{native:false,status:'pending'}))
 const raw=sql.prepare(voidLookupSql).get(rows.id);assert(validVoid(raw,decision,today));assert(!validVoid(raw,{...decision,shop:'2'},today))
 sql.exec('BEGIN');assert.equal(sql.prepare(voidInsertSql).run(decision.reason,1234567,'account-10',rows.id,raw.status,raw.payload).changes,1);assert.equal(sql.prepare(voidUpdateSql).run(rows.id,raw.status,raw.payload,decision.reason).changes,1);sql.exec('COMMIT')
 const final=sql.prepare(voidLookupSql).get(rows.id);assert(voidReplay(final,decision));assert.equal(final.payload,raw.payload)
 assert.equal(sql.prepare(voidInsertSql).run(decision.reason,1234567,'account-10',approved.id,'approved',approved.payload).changes,0)
 assert.equal(sql.prepare(voidUpdateSql).run(approved.id,'approved',approved.payload,decision.reason).changes,0)
 assert.equal(sql.prepare(reviewInsertSql).run('approved',1234567,'',rows.id,rows.payload,'internal-report-v1').changes,0)
 const data=await receivedWorkshopReports(dbWrapper(sql),new Set(['saba_daily_inbox','saba_operator_report_review_audit','saba_operator_report_void_audit_v1']),month,shop,today)
 assert.equal(data.reports.length,1);assert.equal(data.reports[0].recordId,approved.id);assert.equal(data.reports[0].status,'approved')
 assert.equal(sql.prepare('SELECT count(*) n FROM saba_daily_inbox').get().n,2);assert.equal(sql.prepare('SELECT count(*) n FROM saba_operator_report_void_audit_v1').get().n,1)
 sql.close()
 const api=readFileSync(new URL('../server/api/planning/saba-report-history.js',import.meta.url),'utf8')
 assert.match(api,/method==='POST'\?await requireSabaPlanningManager\(event,true\):await requireInternalProduction\(event\)/);assert.match(api,/scope.allowed.includes\(q.workshop\)/);assert.match(api,/await db.batch/);assert.doesNotMatch(api,/DELETE FROM|UPDATE (orders|goods_master)/)
})

test('planning manager approval is audited and flows to registered actual without including pending or voided reports',async()=>{
 const {reviewInsertWithActorSql}=await import('../shared/saba-operator-report-review.mjs')
 const sql=new DatabaseSync(':memory:');sql.exec(schema+';'+reviewAuditSchema)
 const produced=make(ids[0],[row(setA,7,'13')]),waiting=make(ids[1],[row(setA,2,'13')])
 const insert=sql.prepare('INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,?,?)');insert.run(produced.id,1,'pending',produced.payload);insert.run(waiting.id,1,'pending',waiting.payload)
 const names=new Set(['saba_daily_inbox','saba_operator_report_review_audit'])
 const read=async()=>unifiedProductionReports({},await receivedWorkshopReports(dbWrapper(sql),names,month,shop,today),month,shop)
 assert.deepEqual(actual((await read()).rows),[])
 assert(verifyNativeForApproval(sql.prepare(reviewLookupSql).get(produced.id),snapshot,today))
 sql.exec('BEGIN');assert.equal(sql.prepare(reviewInsertWithActorSql).run('approved',1234567,'planning-manager-10','',produced.id,produced.payload,'internal-report-v1').changes,1);assert.equal(sql.prepare(reviewUpdateSql).run('approved',produced.id,produced.payload,'approved','').changes,1);sql.exec('COMMIT')
 assert.equal(nativeReviewStatus(sql.prepare(reviewLookupSql).get(produced.id)),'approved');assert.deepEqual(actual((await read()).rows),[['4019999',7,'ست']])
 assert.equal(sql.prepare(reviewInsertWithActorSql).run('approved',1234567,'planning-manager-10','',produced.id,produced.payload,'internal-report-v1').changes,0)
 assert.equal(sql.prepare(reviewUpdateSql).run('approved',produced.id,produced.payload,'approved','').changes,0)
 assert.equal(nativeReviewStatus({...sql.prepare(reviewLookupSql).get(produced.id),reviewer_kind:'workshop-user'}),'unknown')
 sql.close()
 const hub=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8'),history=readFileSync(new URL('../server/api/planning/saba-report-history.js',import.meta.url),'utf8')
 assert.match(history,/canApprove:scope.manager===true&&r.native===true&&r.status==='pending'/)
 assert.match(hub,/r.canApprove/);assert.match(hub,/approveConfirm.value/);assert.match(hub,/decision:'approved',reason:'',confirmed:true/)
})

test('native approval preserves new roll measurements and legacy table measurements without inferring consumption',()=>{
 const input={...row(gown,2,'11'),cutLengthMeters:null,cutLengths:null,rollLengthMeters:10.54,rollCount:3}
 const report=make(ids[0],[input]);const p=JSON.parse(report.payload).rows[0];assert.equal(p.rollTotalMeters,31.62);assert.equal(p.layMeters,null);assert.equal(p.netFabricMeters,null)
 const raw={request_id:report.id,payload:report.payload,status:'pending',received:1};assert(verifyNativeForApproval(raw,snapshot,today));assert.equal(nativeReportForReview(raw,today).rows[0].rollCount,3)
})

test('review preserves previously submitted workshop 2 roll measurement records but rejects new operator roll entries',()=>{
 const input={station:'21',stage:'',productCode:'2509999',quantity:1,formulaKey:'',materials:[],cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:2,cutUnknownWasteMeters:0,rollLengthMeters:10,rollCount:3}
 const source={...snapshot,catalog:[...snapshot.catalog,c('2509999','برش کیف فرضی')]}
 const body={id:ids[0],date:today,shop:'2',power:0,rows:[input]}
 assert.equal(parseOperatorReport(body,{today,allowed:['2'],snapshot:source}),null)
 const x=parseOperatorReport(body,{today,allowed:['2'],snapshot:source,reviewStored:true});assert(x);const {id,...report}=x
 const raw={request_id:id,payload:JSON.stringify({...report,submittedBy:null,submittedVia:'workshop-link',submitterScope:'workshop-link-2'}),status:'pending',received:1}
 assert(verifyNativeForApproval(raw,source,today));assert.equal(nativeReportForReview(raw,today).rows[0].rollCount,3)
})

import {ownerReportDetail,ownerDetailResponse,mutateOwnerReport,readReportOwnerStates} from '../server/utils/saba-report-owner.js'
import {historyOwnerProjection,parseOwnerAction,ownerStateTable,ownerAuditTable} from '../shared/saba-report-owner.mjs'
function ownerDb(sql){return {prepare(statement){let args=[];const q={bind(...v){args=v;return q},async all(){return {results:sql.prepare(statement).all(...args)}},async first(){return sql.prepare(statement).get(...args)??null},execute(){return {meta:{changes:Number(sql.prepare(statement).run(...args).changes)}}}};return q},async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>s.execute());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}}}
const owner={admin:true,manager:true,allowed:['1','2']}
const ownerInput=(detail,action,changes=null)=>parseOwnerAction({source:detail.report.source,id:detail.report.id,shop:detail.report.shop,date:detail.report.date,action,revision:detail.state?.revision??0,fingerprint:detail.fingerprint,reason:'اصلاح آزمایشی',confirmed:true,changes},today)
test('owner can edit exact pending native quantities then void; audit preserves original, approved report only proposal',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(schema+';'+reviewAuditSchema+';CREATE TABLE saba_operator_bom_snapshot(id INTEGER PRIMARY KEY,payload TEXT)');sql.prepare('INSERT INTO saba_operator_bom_snapshot VALUES(1,?)').run(JSON.stringify(snapshot))
 const native=make(ids[0],[row(setA,7,'13')]),approved=make(ids[1],[row(setA,3,'13')]),ins=sql.prepare('INSERT INTO saba_daily_inbox(request_id,received,status,payload) VALUES(?,?,?,?)');for(const r of [native,approved])ins.run(r.id,1,'pending',r.payload)
 decide(sql,{id:approved.id,date:today,shop,decision:'approved',reason:''})
 const db=ownerDb(sql),ref={source:'inbox',id:native.id,shop,date:today}
 let d=await ownerReportDetail(db,ref,owner,today);assert.equal(ownerDetailResponse(d).actions.edit,'direct')
 const edit={date:today,rows:d.report.rows.map(r=>({name:r.name,quantity:8,materials:r.materials.map(m=>({net:m.net,waste:m.waste}))}))}
 const input=ownerInput(d,'edit',edit);assert(input);const result=await mutateOwnerReport(db,d,input,'legacy-admin',today);assert.equal(result.mode,'direct');assert.equal(result.revision,1)
 assert.equal(JSON.parse(sql.prepare('SELECT payload FROM saba_daily_inbox WHERE request_id=?').get(native.id).payload).rows[0].good,8)
 assert.equal(await mutateOwnerReport(db,d,input,'legacy-admin',today),null)
 d=await ownerReportDetail(db,ref,owner,today);assert.equal(d.report.rows[0].quantity,8)
 const voided=await mutateOwnerReport(db,d,ownerInput(d,'void'),'legacy-admin',today);assert.equal(voided.status,'voided');assert.equal(sql.prepare('SELECT status FROM saba_daily_inbox WHERE request_id=?').get(native.id).status,'voided')
 const prior=sql.prepare('SELECT before_source FROM '+ownerAuditTable+' WHERE record_key=? AND revision=1').get('inbox:'+native.id);assert.equal(JSON.parse(prior.before_source).payload,native.payload)
 const approvedRef={source:'inbox',id:approved.id,shop,date:today},a=await ownerReportDetail(db,approvedRef,owner,today);assert.equal(ownerDetailResponse(a).actions.void,'proposal')
 const proposed=await mutateOwnerReport(db,a,ownerInput(a,'void'),'legacy-admin',today);assert.equal(proposed.mode,'proposal');assert.equal(sql.prepare('SELECT status FROM saba_daily_inbox WHERE request_id=?').get(approved.id).status,'approved')
 const list=await receivedWorkshopReports(db,new Set(['saba_daily_inbox','saba_operator_report_review_audit']),month,shop,today);assert.equal(list.reports.length,1);assert.equal(list.reports[0].recordId,approved.id)
 const states=await readReportOwnerStates(db,owner);assert.equal(states.length,2);assert.equal(sql.prepare('SELECT count(*) n FROM '+ownerAuditTable).get().n,3)
 const shown=historyOwnerProjection([],states,owner,'voided');assert.equal(shown[0].status,'voided');assert.equal(shown[0].id,native.id);assert.equal(historyOwnerProjection([],states,{admin:false,allowed:['1']},'visible').length,0)
 sql.close()
})
