import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {productionExport,productionWorkbook,printableProduction} from '../shared/saba-production-export.mjs'
import {computeOrderPlan} from '../shared/saba-order-plan.mjs'
const start='1405/10/01',date='1405/10/05',rows=[{code:'a',name:'<test> =1+1',unit:'عدد',regular:19,special:0,submitted:true,freeFinished:0,actual:{[date]:{finish:0,cut:0}}}]
const plan=computeOrderPlan({rows,from:date,closed:[]},start)
const sheets=productionExport({shop:'1',month:'1405/10',start,calendar:plan.calendar,rows,result:plan.result,asOf:date})
test('actual zero remains numeric, missing remains unknown, date and source preserved',()=>{
 const daily=sheets.find(x=>x.name==='روزانه').rows
 assert.equal(daily.length,plan.calendar.all.length+1)
 const actual=daily.find(x=>x[0]===date),unknown=daily.find(x=>x[0]==='1405/10/06'),holiday=daily.find(x=>x[0]==='1405/10/16')
 assert.equal(actual[5],1);assert.equal(actual[6],'ثبت نشده');assert.equal(actual[7],0);assert.equal(actual[8],1)
 assert.equal(unknown[7],'ثبت نشده');assert.equal(unknown[8],'ثبت نشده')
 assert.equal(holiday,undefined);assert.ok(!daily.some(x=>x[0]==='1405/10/04'))
 const month=sheets.find(x=>x.name==='ماهانه').rows[1]
 assert.equal(month[5],19);assert.equal(month[7],0);assert.equal(month[8],'ثبت نشده')
})
test('xlsx is real OOXML ZIP with RTL sheets and safe text',()=>{
 const x=productionWorkbook(sheets),files=unzipSync(x)
 assert.deepEqual(Array.from(x.slice(0,2)),[80,75])
 assert.ok(files['[Content_Types].xml']);assert.ok(files['xl/styles.xml'])
 const workbook=strFromU8(files['xl/workbook.xml']),daily=strFromU8(files['xl/worksheets/sheet4.xml'])
 assert.match(workbook,/روزانه/);assert.match(daily,/rightToLeft="1"/);assert.match(daily,/<v>0<\/v>/);assert.match(daily,/ثبت نشده/)
 assert.match(daily,/&lt;test&gt; =1\+1/);assert.doesNotMatch(daily,/<f>/)
})
test('printable PDF route uses complete printable month content without HTML injection',()=>{
 const html=printableProduction(sheets,'1','1405/10')
 assert.match(html,/dir="rtl"/);assert.doesNotMatch(html,/1405\/10\/16/);assert.match(html,/&lt;test&gt;/);assert.doesNotMatch(html,/<test>/)
})

test('plan export keeps order quantities, known actual and exact prior capacity separate and excludes company closure',()=>{
 const closed=['1405/10/07'],p=computeOrderPlan({rows,from:date,closed},start)
 const timeline={historical:{orders:[{event_id:'o1',order_date:date,product_code:'a',product_name:'single',center_code:'1005',final_equivalent:1,source_unit:'عدد',display_unit:'عدد',order_number:'8',requested_quantity:7}]},productionReports:{rows:[{code:'a',name:'single',date,businessStage:'intermediate',unit:'عدد',quantity:0,source:'history',status:'recorded'}]},observedCapacity:{ranges:[{code:'a',stage:'intermediate',unit:'عدد',days:[{date:'1405/08/02',quantity:20},{date:'1405/09/01',quantity:30},{date:'1405/10/05',quantity:999},{date:'1405/10/06',quantity:9999}]}]}}
 const sh=productionExport({shop:'1',month:'1405/10',start,calendar:p.calendar,closed,rows,result:p.result,asOf:date,today:date,timeline})
 const daily=sh.find(x=>x.name==='روزانه').rows,day=daily.find(x=>x[0]===date),future=daily.find(x=>x[0]==='1405/10/06')
 assert.equal(day[6],7);assert.equal(day[7],0);assert.equal(day[9],20);assert.equal(day[10],30)
 assert.equal(future[7],'ثبت نشده');assert.equal(future[10],999)
 assert.ok(!daily.some(x=>x[0]==='1405/10/07'))
 const historical=productionExport({shop:'1',month:'1405/10',start,calendar:p.calendar,closed,rows,result:p.result,asOf:date,today:date,timeline,historyMonth:true}).find(x=>x.name==='روزانه').rows[1]
 assert.equal(historical[5],'ثبت نشده');assert.equal(historical[6],7);assert.equal(historical[7],0)
})

test('actual production on company closure remains in export but has no scheduled target',()=>{
 const closed=['1405/10/01'],p=computeOrderPlan({rows,from:date,closed},start)
 const timeline={historical:{orders:[]},productionReports:{rows:[{code:'sample',name:'نمونه',date:'1405/10/01',businessStage:'intermediate',unit:'عدد',quantity:12,source:'history',status:'recorded'}]}}
 const sh=productionExport({shop:'1',month:'1405/10',start,calendar:p.calendar,closed,rows,result:p.result,asOf:date,timeline})
 const off=sh.find(x=>x.name==='روزانه').rows.find(x=>x[0]==='1405/10/01')
 assert.equal(off[5],'ثبت نشده');assert.equal(off[7],12)
})
