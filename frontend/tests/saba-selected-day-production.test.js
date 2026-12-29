import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from '@vue/compiler-sfc'
import {selectedDayProduction,paperPendingRows} from '../shared/saba-selected-day-production.mjs'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
import {solar} from '../shared/saba-survey.mjs'
import {receivedWorkshopReports} from '../server/utils/saba-received-reports.js'
const date='1405/10/01',shop='1',base={date,workshop:shop,code:'3040005',name:'شان نمونه',unit:'عدد',stage:'finished',businessStage:'finished'}
test('selected day lists all verified products and stages with receipts preferred, pending separate, no re-count',()=>{
 const rows=[{...base,id:'a',source:'history',status:'recorded',quantity:200},{...base,id:'b',source:'inbox',status:'approved',quantity:200},{...base,id:'c',source:'inbox',status:'pending',quantity:150},{...base,id:'d',source:'history',status:'recorded',stage:'cut',quantity:400},{...base,id:'e',source:'inbox',status:'approved',code:'4010003',unit:'ست',quantity:100},{...base,id:'f',source:'google',status:'approved',code:'4010003',unit:'ست',quantity:100},{...base,id:'g',source:'history',status:'recorded',workshop:'2',quantity:900},{...base,id:'h',source:'history',status:'recorded',date:'1405/10/02',quantity:900}]
 const v=selectedDayProduction(rows,date,shop);assert.equal(v.actual.length,3);assert.equal(v.actual.find(r=>r.code==='3040005'&&r.stage==='finished').quantity,200);assert.equal(v.actual.find(r=>r.stage==='cut').quantity,400);assert.equal(v.actual.find(r=>r.code==='4010003').quantity,null);assert.equal(v.pending.length,1);assert.equal(v.pending[0].quantity,150);assert.ok(v.partial)
 assert.deepEqual(selectedDayProduction([],date,shop),{actual:[],pending:[],partial:false})
})
test('receipt/inbox projection preserves exact date and stage, no unsupported product assumptions',()=>{
 const receipts=[{event_id:'1',workshop:shop,receipt_date:date,product_code:'2070001',product_name:'برش نمونه',center_code:'1002',final_equivalent:0,display_unit:'عدد',receipt_quantity:100}]
 const received={reports:[{recordId:'2',date,source:'inbox',native:true,status:'pending',rows:[{code:'4010001',name:'ست نمونه',stage:'pack',unit:'ست',quantity:40}]}]}
 const a=selectedDayProduction(unifiedProductionReports({receipts},received,'1405/10',shop).rows,date,shop)
 assert.equal(a.actual[0].stage,'cut');assert.equal(a.pending[0].stage,'finished');assert.equal(a.pending[0].quantity,40)
})
test('exact-day received query uses bounded date filters without month history',async()=>{
 const sql=[],db={prepare(q){sql.push(q);return{bind(...b){assert.deepEqual(b,[shop,date]);return{all:async()=>({results:[]})}}}}}
 await receivedWorkshopReports(db,new Set(['saba_cutting_daily','saba_daily_inbox']),'1405/10',shop,'1405/10/06',date)
 assert.equal(sql.length,2);assert.ok(sql.every(s=>s.includes('LIMIT 1001')&&!s.includes('substr(')))
 await assert.rejects(receivedWorkshopReports(db,new Set(),'1405/10',shop,'1405/10/06','1405/10/07'))
})
test('one scoped selected-date component on both private calendar modes, all-workshop scope gated',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8'),s=read('../components/SabaSelectedDayProduction.vue'),{descriptor,errors}=parse(s);assert.deepEqual(errors,[]);const script=compileScript(descriptor,{id:'day'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaSelectedDayProduction.vue',id:'day',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(read('../components/SabaTargetCalendarBoard.vue'),/<SabaSelectedDayProduction v-if="activeDay"/)
 assert.match(read('../components/SabaOrderPlan.vue'),/<SabaSelectedDayProduction v-if="!settingsMode&&day&&allowedShops\?\.length"/)
 const api=read('../server/api/planning/saba-selected-day-production.get.js');assert.match(api,/await requireInternalProduction\(event\)/);assert.match(api,/shop==='all'&&shops.length!==2/);assert.match(api,/readProductionReceipts\(db,names,w,date,date,1000,today\)/);assert.doesNotMatch(read('../components/SabaPublicReportCalendars.vue'),/SabaSelectedDayProduction/)
})

test('paper effective checked transcription stays advisory, normalizes exact date, no raw text/materials leakage',()=>{
 const rows=paperPendingRows([{id:'a',status:'pending',date:'1405-10-01',shop:'1',stage:'pack',rows:JSON.stringify([{nameRaw:'ست فرضی',code:'4010001',quantity:50,unit:'ست',materials:[{nameRaw:'خصوصی'}],rawText:'متن'}])},{id:'b',status:'checked',date,shop:'1',stage:'cut',rows:[{name:'نام اصلاح‌شده',quantity:null,quantityRaw:'ناخوانا',unit:'عدد'}]},{id:'c',status:'pending',date,shop:'2',stage:'cut',rows:[{quantity:99}]}],date,shop,solar)
 assert.equal(rows.pending.length,2);assert.equal(rows.pending[0].status,'paperPending');assert.equal(rows.pending[0].quantity,50);assert.equal(rows.pending[1].status,'paperChecked');assert.equal(rows.pending[1].quantity,null);assert.ok(!JSON.stringify(rows).includes('خصوصی'))
 const api=readFileSync(new URL('../server/api/planning/saba-selected-day-production.get.js',import.meta.url),'utf8');assert.match(api,/COALESCE\(o.display_payload,i.checked_payload,i.original_payload\)/);assert.match(api,/COALESCE\(o.state,'active'\)='active'/);assert.match(api,/replace\(json_extract\(p,'\$\.date'\),'-','\/'\)=\?/);assert.match(api,/saba_paper_report_inbox_v1/)
})

