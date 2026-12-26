import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readPaperHistory} from '../server/utils/saba-paper-history.js'
import {receivedWorkshopReports} from '../server/utils/saba-received-reports.js'
import {readReportOwnerStates} from '../server/utils/saba-report-owner.js'
import {historyOwnerProjection} from '../shared/saba-report-owner.mjs'
import {groupWorkshopReports} from '../shared/saba-report-day-groups.mjs'
import {solar} from '../shared/saba-survey.mjs'
const source=readFileSync(new URL('../server/api/planning/saba-paper-history.get.js',import.meta.url),'utf8')
const handler=new Function('defineEventHandler','requireInternalProduction','getQuery','createError','solar','tehranToday','readPaperHistory',source.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,async e=>{if(!e.scope)throw Object.assign(Error('forbidden'),{statusCode:403});return e.scope},e=>e.query,e=>Object.assign(Error('http'),e),solar,()=> '1405/10/05',readPaperHistory)
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE saba_paper_report_inbox_v1(source_sha TEXT,page INTEGER,source_name TEXT,status TEXT,original_payload TEXT,checked_payload TEXT,received INTEGER);CREATE TABLE saba_paper_date_interpretations_v1(source_sha TEXT,page INTEGER,bucket_date TEXT,precision TEXT);")
 const material={nameRaw:'زیپ',code:null,net:null,netRaw:'۱۰۸',unitRaw:'متر',waste:null,wasteRaw:null}
 const add=(page,shop,date,status='pending',checked=null)=>{const original={date,shop,stage:'work',dateRaw:date??'برج ۷',rawText:'private signature',uncertainty:['unclear'],rows:[{nameRaw:'کیف',quantity:100,code:null,unitRaw:'عدد',materials:[material]}]};sql.prepare('INSERT INTO saba_paper_report_inbox_v1 VALUES(?,?,?,?,?,?,?)').run('a'.repeat(64),page,'private.pdf',status,JSON.stringify(original),checked?JSON.stringify({...original,...checked}):null,1)}
 add(1,'2','1405/09/20');add(2,'2',null);add(3,'1','1405/09/01');add(4,null,null);add(5,'1','1405/09/02','checked',{shop:'2',date:'1405/09/03',uncertainty:[]})
 sql.prepare('INSERT INTO saba_paper_date_interpretations_v1 VALUES(?,?,?,?)').run('a'.repeat(64),2,'1405/07/01','month')
 const db={prepare(q){assert.match(q,/^SELECT /);const stmt=sql.prepare(q);return {bind(...args){return {all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args)??null}},all:async()=>({results:stmt.all()}),first:async()=>stmt.get()??null}}}
 return {sql,event:(scope,query={})=>({scope,query,context:{cloudflare:{env:{DB:db}}}})}
}
test('paper history manager can see all evidence, precise dates and month-only bucket, without operational effect',async()=>{
 const {sql,event}=fixture(),scope={manager:true,allowed:['1','2']}
 const x=await handler(event(scope));assert.equal(x.reports.length,5)
 const m=x.reports.find(r=>r.page===2);assert.equal(m.precision,'month');assert.equal(m.date,'1405/07/01');assert.equal(m.productionEffect,false)
 assert.equal(x.reports.find(r=>r.page===4).precision,'unknown')
 assert.equal(x.reports.find(r=>r.page===1).rows[0].materials[0].net,'۱۰۸')
 assert.equal(x.reports.find(r=>r.page===1).sourceSha256,'a'.repeat(64))
 assert.doesNotMatch(JSON.stringify(x),/private signature/)
 assert.deepEqual((await handler(event(scope,{month:'1405/07'}))).reports.map(r=>r.page),[2])
 sql.close()
})
test('staff sees own workshop only, checked assignment authoritative, no manager source link or other workshop',async()=>{
 const {sql,event}=fixture(),scope={manager:false,allowed:['2']}
 const data=await handler(event(scope));assert.deepEqual(data.reports.map(r=>r.page).sort(),[1,2,5]);assert.ok(data.reports.every(r=>!('sourceSha256'in r)&&!('sourceName'in r)&&!r.productionEffect))
 await assert.rejects(handler(event(scope,{workshop:'1'})),{statusCode:403});await assert.rejects(handler(event(null)),{statusCode:403})
 sql.close()
})
test('actual survey hub renders all sources identically and preserves native permissions',()=>{
 const page=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8')
 assert.match(page,/day.reports/);assert.match(page,/r.canApprove/);assert.match(page,/data.owner&&r.canOwnerModify/);assert.match(page,/همه تاریخ‌ها/);assert.match(page,/فقط ماه مشخص است/)
 assert.doesNotMatch(page,/کاغذی|الکترونیکی|بررسی مستند|saba-paper-reports|sourceSha256/)
 assert.doesNotMatch(page,/SabaPaperHistory|report-tabs|item\.image|item\.photo/)
})

test('all-date normal report API merges scoped paper and actual submitted rows by day without changing production counts',async()=>{
 const {sql,event}=fixture();sql.exec("CREATE TABLE saba_cutting_daily(day TEXT,payload TEXT,created_at INTEGER)")
 for(const [date,workshop] of [['1405/09/20','2'],['1405/10/05','2'],['1405/09/20','1']]){
  const payload=JSON.stringify({workshop,recordType:'handoff',productCode:'4200001',productName:'کیف',station:'13',unit:'عدد',deliveredCount:3})
  sql.prepare('INSERT INTO saba_cutting_daily VALUES(?,?,?)').run(date,payload,1)
 }
 const api=readFileSync(new URL('../server/api/planning/saba-report-history.js',import.meta.url),'utf8')
 const nativeHandler=new Function('defineEventHandler','requireInternalProduction','getMethod','getQuery','createError','solar','tehranToday','receivedWorkshopReports','readPaperHistory','canVoid','readReportOwnerStates','historyOwnerProjection','groupWorkshopReports',api.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,async e=>{if(!e.scope)throw Object.assign(Error('forbidden'),{statusCode:403});return e.scope},()=> 'GET',e=>e.query,e=>Object.assign(Error('http'),e),solar,()=> '1405/10/05',receivedWorkshopReports,readPaperHistory,()=>false,readReportOwnerStates,historyOwnerProjection,groupWorkshopReports)
 const data=await nativeHandler(event({manager:false,allowed:['2']},{month:'all'}));assert.equal(data.reports.length,5)
 const groups=groupWorkshopReports(data.reports),day=groups.find(g=>g.date==='1405/09/20')
 assert.equal(day.reports.length,2);assert.equal(day.registered,1);assert.equal(day.paper,1);assert.equal(day.paperPending,1)
 const bucket=groups.find(g=>g.precision==='month');assert.equal(bucket.date,'1405/07');assert.equal(bucket.registered,0)
 assert.equal(data.reports.filter(r=>r.source==='paper').length,3);assert.ok(data.reports.filter(r=>r.source==='paper').every(r=>!r.canApprove&&!r.canVoid&&!r.canOwnerModify&&!r.productionEffect))
 const monthly=await nativeHandler(event({manager:false,allowed:['2']},{month:'1405/09'}));assert.equal(monthly.reports.length,3)
 await assert.rejects(nativeHandler(event({manager:false,allowed:['2']},{month:'all',workshop:'1'})),{statusCode:403})
 sql.close()
})

import {ownerReportDetail,ownerDetailResponse,mutateOwnerReport} from '../server/utils/saba-report-owner.js'
import {ownerAuditTable,parseOwnerAction,reportOwnerKey} from '../shared/saba-report-owner.mjs'
function mutationDb(sql){return {prepare(statement){let args=[];const q={bind(...v){args=v;return q},async all(){return {results:sql.prepare(statement).all(...args)}},async first(){return sql.prepare(statement).get(...args)??null},execute(){return {meta:{changes:Number(sql.prepare(statement).run(...args).changes)}}}};return q},async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>s.execute());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}}}
test('owner edits historical report date and quantity with original intact, void/delete hidden from staff and auditable',async()=>{
 const {sql}=fixture(),db=mutationDb(sql),owner={admin:true,manager:true,allowed:['1','2']},ref={source:'paper',id:'a'.repeat(64)+':2',shop:'2',date:'1405/07/01'},today='1405/10/05'
 let d=await ownerReportDetail(db,ref,owner,today);assert.equal(d.report.precision,'month');assert.equal(ownerDetailResponse(d).actions.edit,'direct')
 const original=sql.prepare('SELECT original_payload,status FROM saba_paper_report_inbox_v1 WHERE page=2').get()
 const changes={date:'1405/07/03',rows:d.report.rows.map(r=>({name:'کیف اصلاح‌شده',quantity:105,materials:r.materials.map(m=>({net:m.net,waste:m.waste}))}))}
 const body=(d,action,changes)=>parseOwnerAction({source:d.report.source,id:d.report.id,shop:d.report.shop,date:d.report.date,action,revision:d.state?.revision??0,fingerprint:d.fingerprint,reason:'اصلاح سند',confirmed:true,changes},today)
 assert.equal((await mutateOwnerReport(db,d,body(d,'edit',changes),'legacy-admin',today)).revision,1)
 assert.deepEqual(sql.prepare('SELECT original_payload,status FROM saba_paper_report_inbox_v1 WHERE page=2').get(),original)
 const ref2={...ref,date:'1405/07/03'};d=await ownerReportDetail(db,ref2,owner,today);assert.equal(d.report.rows[0].quantity,105);assert.equal(d.report.precision,'day')
 const all=(await readPaperHistory(db,owner)).reports,states=await readReportOwnerStates(db,owner)
 const projection=historyOwnerProjection(all,states,{admin:false,allowed:['2']},'visible').find(r=>r.id===ref.id);assert.equal(projection.date,'1405/07/03');assert.equal(projection.rows[0].quantity,105);assert.equal(projection.canOwnerModify,false);assert.equal(projection.productionEffect,false)
 assert.equal((await mutateOwnerReport(db,d,body(d,'delete',null),'legacy-admin',today)).status,'deleted')
 const final=await readReportOwnerStates(db,owner);assert.ok(!historyOwnerProjection(all,final,owner,'visible').some(r=>r.id===ref.id));assert.equal(historyOwnerProjection(all,final,owner,'deleted')[0].status,'deleted');assert.ok(!historyOwnerProjection(all,final,{admin:false,allowed:['2']},'visible').some(r=>r.id===ref.id));assert.equal(sql.prepare('SELECT count(*) n FROM '+ownerAuditTable).get().n,2)
 sql.close()
})
test('owner mutation endpoint blocks manager/workshop/customer before any DB access and requires confirmation',async()=>{
 const source=readFileSync(new URL('../server/api/planning/saba-report-owner.js',import.meta.url),'utf8')
 const handler=new Function('defineEventHandler','requireSabaPlanningManager','getMethod','createError',source.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,async(e,write)=>{assert.equal(write,true);if(!e.scope)throw Object.assign(Error('unauthorized'),{statusCode:401});return e.scope},()=> 'POST',e=>Object.assign(Error('http'),e))
 for(const scope of [{admin:false,manager:true,allowed:['1','2']},{admin:false,manager:false,allowed:['2']}])await assert.rejects(handler({scope,context:{}}),{statusCode:403})
 await assert.rejects(handler({scope:null,context:{}}),{statusCode:401})
 const editor=readFileSync(new URL('../components/SabaOwnerReportEditor.vue',import.meta.url),'utf8'),page=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8')
 assert.match(editor,/aria-modal="true"/);assert.match(editor,/confirmed:true/);assert.match(editor,/method:'POST'/);assert.match(editor,/saba-report-owner/);assert.match(page,/openOwner\(r,'void'\)/);assert.match(page,/data.owner&&r.canOwnerModify/)
 assert.equal(parseOwnerAction({confirmed:false}),null)
})

test('exact owner endpoint GET and POST void integrates request confirmation and audit; wrong origin or scope rejected',async()=>{
 const {sql}=fixture(),db=mutationDb(sql),owner={admin:true,manager:true,allowed:['1','2']},today='1405/10/05',api=readFileSync(new URL('../server/api/planning/saba-report-owner.js',import.meta.url),'utf8')
 const handler=new Function('defineEventHandler','requireSabaPlanningManager','getMethod','getQuery','getRequestHeader','readRawBody','createError','tehranToday','reportOwnerKey','parseOwnerAction','ownerReportDetail','ownerDetailResponse','mutateOwnerReport',api.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,async(e,write)=>{if(!e.scope)throw Object.assign(Error('no access'),{statusCode:401});if(write&&e.origin!=='https://meditoos.ir')throw Object.assign(Error('origin'),{statusCode:403});return e.scope},e=>e.method,e=>e.query,(e,name)=>name==='content-type'?'application/json':null,e=>new TextEncoder().encode(JSON.stringify(e.body)),e=>Object.assign(Error('http'),e),()=>today,reportOwnerKey,parseOwnerAction,ownerReportDetail,ownerDetailResponse,mutateOwnerReport)
 const ref={source:'paper',id:'a'.repeat(64)+':1',shop:'2',date:'1405/09/20'},context={cloudflare:{env:{DB:db}}}
 const detail=await handler({method:'GET',scope:owner,query:ref,context});assert.equal(detail.actions.void,'direct')
 const body={...ref,action:'void',changes:null,reason:'ابطال آزمایشی',revision:detail.revision,fingerprint:detail.fingerprint,confirmed:true}
 await assert.rejects(handler({method:'POST',scope:owner,origin:'https://other.invalid',body,context}),{statusCode:403})
 await assert.rejects(handler({method:'POST',scope:owner,origin:'https://meditoos.ir',body:{...body,confirmed:false},context}),{statusCode:400})
 const result=await handler({method:'POST',scope:owner,origin:'https://meditoos.ir',body,context});assert.equal(result.ok,true);assert.equal(result.status,'voided');assert.equal(result.productionEffect,false)
 assert.equal(sql.prepare('SELECT status FROM saba_paper_report_inbox_v1 WHERE page=1').get().status,'pending');assert.equal(sql.prepare('SELECT count(*) n FROM '+ownerAuditTable).get().n,1)
 await assert.rejects(handler({method:'POST',scope:owner,origin:'https://meditoos.ir',body,context}),{statusCode:409});sql.close()
})
