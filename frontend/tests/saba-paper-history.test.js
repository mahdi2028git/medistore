import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readPaperHistory} from '../server/utils/saba-paper-history.js'
import {receivedWorkshopReports} from '../server/utils/saba-received-reports.js'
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
 const db={prepare(q){assert.match(q,/^SELECT /);const stmt=sql.prepare(q);return {bind(...args){return {all:async()=>({results:stmt.all(...args)})}},all:async()=>({results:stmt.all()})}}}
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
test('actual survey hub includes paper in normal report list; native approvals stay separate',()=>{
 const page=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8'),paper=readFileSync(new URL('../components/SabaPaperHistory.vue',import.meta.url),'utf8')
 assert.match(page,/r.source==='paper'/);assert.match(page,/r.canApprove/);assert.match(page,/initial.manager&&r.source==='paper'&&r.sourceSha256/);assert.match(page,/همه تاریخ‌ها/)
 assert.doesNotMatch(page,/SabaPaperHistory|report-tabs|item\.image|item\.photo/)
})

test('all-date normal report API merges scoped paper and actual submitted rows by day without changing production counts',async()=>{
 const {sql,event}=fixture();sql.exec("CREATE TABLE saba_cutting_daily(day TEXT,payload TEXT,created_at INTEGER)")
 for(const [date,workshop] of [['1405/09/20','2'],['1405/10/05','2'],['1405/09/20','1']]){
  const payload=JSON.stringify({workshop,recordType:'handoff',productCode:'4200001',productName:'کیف',station:'13',unit:'عدد',deliveredCount:3})
  sql.prepare('INSERT INTO saba_cutting_daily VALUES(?,?,?)').run(date,payload,1)
 }
 const api=readFileSync(new URL('../server/api/planning/saba-report-history.js',import.meta.url),'utf8')
 const nativeHandler=new Function('defineEventHandler','requireInternalProduction','getMethod','getQuery','createError','solar','tehranToday','receivedWorkshopReports','readPaperHistory','canVoid',api.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,async e=>{if(!e.scope)throw Object.assign(Error('forbidden'),{statusCode:403});return e.scope},()=> 'GET',e=>e.query,e=>Object.assign(Error('http'),e),solar,()=> '1405/10/05',receivedWorkshopReports,readPaperHistory,()=>false)
 const data=await nativeHandler(event({manager:false,allowed:['2']},{month:'all'}));assert.equal(data.reports.length,5)
 const groups=groupWorkshopReports(data.reports),day=groups.find(g=>g.date==='1405/09/20')
 assert.equal(day.reports.length,2);assert.equal(day.registered,1);assert.equal(day.paper,1);assert.equal(day.paperPending,1)
 const bucket=groups.find(g=>g.precision==='month');assert.equal(bucket.date,'1405/07');assert.equal(bucket.registered,0)
 assert.equal(data.reports.filter(r=>r.source==='paper').length,3);assert.ok(data.reports.filter(r=>r.source==='paper').every(r=>!r.canApprove&&!r.canVoid&&!r.productionEffect))
 const monthly=await nativeHandler(event({manager:false,allowed:['2']},{month:'1405/09'}));assert.equal(monthly.reports.length,3)
 await assert.rejects(nativeHandler(event({manager:false,allowed:['2']},{month:'all',workshop:'1'})),{statusCode:403})
 sql.close()
})
