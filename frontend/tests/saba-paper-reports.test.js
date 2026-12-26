import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {parsePaperImport,mappedPaperReview,paperSchema,paperInsertSql,paperCheckSql} from '../shared/saba-paper-reports.mjs'
const material={nameRaw:'پارچه فرضی',codeRaw:null,netRaw:'۲',wasteRaw:null,unitRaw:'متر',code:'1019999',net:2,waste:null,unit:'متر'}
const output={nameRaw:'برش نمونه فرضی',codeRaw:null,quantityRaw:'۱',unitRaw:'عدد',code:'2049999',quantity:1,unit:'عدد',materials:[material]}
const page={page:1,dateRaw:'1405/09/20',date:'1405/09/20',shop:'1',stage:'cut',rawText:'متن فرضی',rows:[output],uncertainty:[]}
const source={sourceSha256:'a'.repeat(64),sourceName:'synthetic.pdf',pages:[page]}
const snapshot={catalog:[{code:'2049999',name:'برش نمونه فرضی',unit:'عدد',group:204,active:true},{code:'1019999',name:'پارچه فرضی',unit:'متر',group:101,active:true}],variants:[]}
test('paper evidence is idempotent and staged only, complete exact mapping checked without rewriting raw evidence',()=>{
 assert(parsePaperImport(source,'1405/10/05'));assert.equal(parsePaperImport({...source,pages:[page,page]},'1405/10/05'),null)
 assert(mappedPaperReview(page,page,snapshot,'1405/10/05'));assert(!mappedPaperReview(page,{...page,rawText:'changed'},snapshot,'1405/10/05'));assert(!mappedPaperReview(page,{...page,shop:'2'},snapshot,'1405/10/05'));assert(!mappedPaperReview(page,{...page,uncertainty:['unknown']},snapshot,'1405/10/05'))
 const db=new DatabaseSync(':memory:');db.exec(paperSchema);const p=JSON.stringify(page);assert.equal(db.prepare(paperInsertSql).run(source.sourceSha256,1,source.sourceName,1,'account-1',p).changes,1);assert.equal(db.prepare(paperInsertSql).run(source.sourceSha256,1,source.sourceName,1,'account-1',p).changes,0)
 assert.equal(db.prepare(paperCheckSql).run(p,2,'account-1','checked',source.sourceSha256,1,p).changes,1);assert.equal(db.prepare(paperCheckSql).run(p,2,'account-1','checked',source.sourceSha256,1,p).changes,0);assert.equal(db.prepare('SELECT original_payload FROM saba_paper_report_inbox_v1').get().original_payload,p);db.close()
})

test('paper history is private manager-only and never mutates operational reports or stock',()=>{
 const api=readFileSync(new URL('../server/api/planning/saba-paper-reports.js',import.meta.url),'utf8'),middleware=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 assert.match(api,/await requireSabaPlanningManager\(event,method==='POST'\)/);assert.match(api,/productionEffect:false/);assert.doesNotMatch(api,/INSERT INTO (saba_daily_inbox|goods_master|orders)|UPDATE (saba_daily_inbox|goods_master|orders)/);assert.match(middleware,/\/dashboard\/saba-paper-reports/)
})

test('paper archive stays separate from operational actuals and is not mounted in calendar',()=>{
 const api=readFileSync(new URL('../server/api/planning/saba-paper-reports.js',import.meta.url),'utf8'),calendar=readFileSync(new URL('../components/SabaOrderPlan.vue',import.meta.url),'utf8'),component=readFileSync(new URL('../components/SabaPaperEvidence.vue',import.meta.url),'utf8')
 assert.match(api,/q.summary==='1'/);assert.match(api,/json_extract\(COALESCE\(checked_payload,original_payload\)/);assert.doesNotMatch(calendar,/<SabaPaperEvidence/);assert.match(component,/workshop:props.shop,date:props.date/);assert.match(component,/هنوز به تولید ثبت‌شده اضافه نشده‌اند/)
})

test('manager review revisions preserve originals and reject stale edit',async()=>{
 const {paperReviewAuditSchema,paperReviewInsertSql,paperReviewUpdateSql}=await import('../shared/saba-paper-reports.mjs')
 const db=new DatabaseSync(':memory:');db.exec(paperSchema+';'+paperReviewAuditSchema);const original=JSON.stringify(page),next=JSON.stringify({...page,rows:[{...output,quantity:2}]})
 db.prepare(paperInsertSql).run(source.sourceSha256,1,source.sourceName,1,'account-1',original)
 const apply=(id,prev,value)=>{db.exec('BEGIN');const a=db.prepare(paperReviewInsertSql).run(id,value,2,'account-1','checked',source.sourceSha256,1,original,prev);const b=db.prepare(paperReviewUpdateSql).run(value,2,'account-1','checked',source.sourceSha256,1,original,prev,id,value);db.exec('COMMIT');return [a.changes,b.changes]}
 assert.deepEqual(apply('r1',null,original),[1,1]);assert.deepEqual(apply('r2',original,next),[1,1]);assert.deepEqual(apply('stale',original,original),[0,0]);assert.equal(db.prepare('SELECT original_payload FROM saba_paper_report_inbox_v1').get().original_payload,original);assert.equal(db.prepare('SELECT count(*) n FROM saba_paper_review_audit_v1').get().n,2);db.close()
})

test('month-only buckets displayed independently from measured daily evidence',()=>{const api=readFileSync(new URL('../server/api/planning/saba-paper-reports.js',import.meta.url),'utf8'),component=readFileSync(new URL('../components/SabaPaperEvidence.vue',import.meta.url),'utf8');assert.match(api,/monthOnly/);assert.match(api,/json_extract\(COALESCE\(i.checked_payload,i.original_payload\),'\$.date'\) IS NULL/);assert.match(component,/روز نامشخص/);assert.match(component,/precision=month/)})

test('legacy paper review route redirects in both server and client after existing role guard',()=>{
 const page=readFileSync(new URL('../pages/saba-paper-reports.vue',import.meta.url),'utf8'),middleware=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 assert.match(page,/middleware:\(\)=>navigateTo\('\/production\/reports'/)
 assert.match(middleware,/if\(!scope.manager\)throw createError[\s\S]*?if\(\['\/production\/paper-reports','\/dashboard\/saba-paper-reports'\]\.includes\(path\)\)return sendRedirect\(event,'\/production\/reports',302\)/)
})
